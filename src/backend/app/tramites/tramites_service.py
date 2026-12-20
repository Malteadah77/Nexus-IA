"""Servicio de gestión de trámites estudiantiles (TUPA 2022 UNS) y expedientes FUT v3.0.

Implementa ADR-04 (persistencia atómica con threading.Lock), ADR-06 (SSOT TUPA JSON),
SC-002 (bloqueo duro >= 140 créditos y RUC 11 dígitos para Proc. 18 PPP),
HU34 (gestión administrativa de expedientes) y HU40 (aislamiento de datos por usuario + sincronización Supabase).
"""
import json
import logging
import os
import re
import threading
import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field

from app.paths import TRAMITES_STORE_JSON, TUPA_JSON
from app.tramites.pdf_fut_generator import generate_fut_pdf

logger = logging.getLogger("nexus.tramites")
if not logger.handlers:
    _handler = logging.StreamHandler()
    _handler.setFormatter(logging.Formatter("[%(levelname)s] [%(name)s] %(message)s"))
    logger.addHandler(_handler)
    logger.setLevel(logging.INFO)

VALID_STATUSES = {"BORRADOR", "ENVIADO_MESA_PARTES", "EN_EVALUACION", "APROBADO", "OBSERVADO"}
PPP_MIN_CREDITOS = 140
RUC_REGEX = re.compile(r"^\d{11}$")

# Enriquecimiento UI/Wizard indexado por numero_procedimiento oficial del TUPA 2022 (Res. 766-2022-CU-R-UNS)
WIZARD_ENRICHMENT: Dict[int, Dict[str, Any]] = {
    11: {
        "nombre": "Matrícula Regular por Semestre Académico",
        "categoria": "Matrícula y Estudios",
        "autoridad_destinatario": "Señor Decano de la Facultad de Ingeniería",
        "requiere_empresa": False,
        "fundamentacion_plantilla": (
            "Habiendo cumplido con los prerrequisitos curriculares del semestre académico y no "
            "registrando adeudo alguno, solicito se sirva ordenar la confirmación y consolidación "
            "de mi matrícula regular en las asignaturas correspondientes."
        ),
    },
    12: {
        "nombre": "Matrícula Extemporánea",
        "categoria": "Matrícula y Estudios",
        "autoridad_destinatario": "Señor Decano de la Facultad de Ingeniería",
        "requiere_empresa": False,
        "fundamentacion_plantilla": (
            "Por motivos debidamente fundamentados de fuerza mayor que me impidieron realizar la "
            "matrícula en las fechas regulares del calendario académico, solicito a su digno "
            "despacho autorizar mi matrícula extemporánea."
        ),
    },
    13: {
        "nombre": "Reserva de Matrícula",
        "categoria": "Matrícula y Estudios",
        "autoridad_destinatario": "Señor Decano de la Facultad de Ingeniería",
        "requiere_empresa": False,
        "fundamentacion_plantilla": (
            "Por razones de orden personal y laboral debidamente acreditadas mediante los documentos "
            "que acompaño, recurro a su despacho para solicitar la reserva de mi matrícula para el "
            "presente semestre académico conforme al Procedimiento N.° 13 del TUPA 2022."
        ),
    },
    14: {
        "nombre": "Reanudación de Estudios",
        "categoria": "Matrícula y Estudios",
        "autoridad_destinatario": "Señor Decano de la Facultad de Ingeniería",
        "requiere_empresa": False,
        "fundamentacion_plantilla": (
            "Habiendo culminado el periodo de reserva formalmente concedido mediante Resolución "
            "Decanal, solicito se sirva disponer mi reanudación de estudios y la reactivación "
            "correspondiente de mi matrícula académica."
        ),
    },
    15: {
        "nombre": "Rectificación de Matrícula (Inclusión o Retiro de Asignaturas)",
        "categoria": "Matrícula y Estudios",
        "autoridad_destinatario": "Señor Director de Escuela Profesional de Ingeniería Agroindustrial",
        "requiere_empresa": False,
        "fundamentacion_plantilla": (
            "Dentro del plazo fijado en el calendario académico y contando con la anuencia de mi "
            "tutor académico, solicito la rectificación de matrícula para regularizar las asignaturas "
            "indicadas en el formulario."
        ),
    },
    16: {
        "nombre": "Certificado Oficial de Estudios y Récord Académico",
        "categoria": "Certificados y Constancias",
        "autoridad_destinatario": "Señor Decano de la Facultad de Ingeniería",
        "requiere_empresa": False,
        "fundamentacion_plantilla": (
            "Requiriendo la acreditación oficial de mis notas y asignaturas cursadas para trámites "
            "académicos y profesionales, solicito se sirva ordenar la expedición del Certificado "
            "Oficial de Estudios y Récord Académico."
        ),
    },
    17: {
        "nombre": "Constancias Académicas (Orden de Mérito, Tercio Superior, Egresado)",
        "categoria": "Certificados y Constancias",
        "autoridad_destinatario": "Señor Decano de la Facultad de Ingeniería",
        "requiere_empresa": False,
        "fundamentacion_plantilla": (
            "Para efectos de postular a convocatorias académicas, becas o prácticas agroindustriales "
            "que exigen acreditación oficial, solicito la expedición de la Constancia Académica "
            "correspondiente conforme al Procedimiento N.° 17 del TUPA 2022."
        ),
    },
    18: {
        "nombre": "Carta de Presentación para Prácticas Preprofesionales (PPP)",
        "categoria": "Prácticas Preprofesionales",
        "autoridad_destinatario": "Señor Presidente de la Comisión Permanente de PPP - Agroindustrial",
        "requiere_empresa": True,
        "fundamentacion_plantilla": (
            "Habiendo alcanzado los 140 créditos aprobados requeridos por el Art. 15 del Reglamento "
            "R.R. N.° 026-92-UNS, solicito a su digna comisión se sirva emitir la Carta de "
            "Presentación Oficial dirigida a la empresa receptora con el fin de iniciar formalmente "
            "mis Prácticas Preprofesionales."
        ),
    },
    19: {
        "nombre": "Grado Académico de Bachiller en Ingeniería Agroindustrial",
        "categoria": "Grados y Títulos",
        "autoridad_destinatario": "Señor Decano de la Facultad de Ingeniería",
        "requiere_empresa": False,
        "fundamentacion_plantilla": (
            "Habiendo culminado íntegramente el plan de estudios de Ingeniería Agroindustrial y "
            "cumplido los requisitos exigidos por la Ley Universitaria N.° 30220 y el TUPA 2022, "
            "solicito el otorgamiento del Grado Académico de Bachiller."
        ),
    },
    20: {
        "nombre": "Título Profesional de Ingeniero Agroindustrial",
        "categoria": "Grados y Títulos",
        "autoridad_destinatario": "Señor Decano de la Facultad de Ingeniería",
        "requiere_empresa": False,
        "fundamentacion_plantilla": (
            "Habiendo sustentado y aprobado la Tesis Profesional y cumplido con todas las exigencias "
            "reglamentarias y la constancia de PPP (360 horas), solicito a su despacho se sirva "
            "elevar el expediente para la expedición de mi Título Profesional de Ingeniero Agroindustrial."
        ),
    },
    30: {
        "nombre": "Convalidación y Homologación de Asignaturas",
        "categoria": "Matrícula y Estudios",
        "autoridad_destinatario": "Señor Director de Escuela Profesional de Ingeniería Agroindustrial",
        "requiere_empresa": False,
        "fundamentacion_plantilla": (
            "Adjuntando los certificados originales y sílabos visados de las asignaturas aprobadas, "
            "solicito la evaluación y convalidación curricular correspondiente conforme al "
            "Procedimiento N.° 30 del TUPA 2022."
        ),
    },
}

DEFAULT_WIZARD_NUMS = [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 30]


def validate_ppp_business_rules(
    numero_tupa: int,
    creditos_aprobados: Optional[int] = None,
    empresa_receptora: Optional[str] = None,
    representante_empresa: Optional[str] = None,
    ruc_empresa: Optional[str] = None,
    require_ruc_and_empresa: bool = False,
) -> Optional[str]:
    """Aplica el bloqueo normativo duro SC-002 (Art. 15, R.R. N.° 026-92-UNS) para Proc. 18 (Carta PPP).

    Retorna el RUC limpio (11 dígitos) si aplica, o lanza ValueError ante incumplimiento.
    """
    if int(numero_tupa) != 18:
        return (ruc_empresa or "").strip() or None

    if creditos_aprobados is not None:
        creds = int(creditos_aprobados)
        if creds < PPP_MIN_CREDITOS:
            raise ValueError(
                f"Bloqueo normativo (Art. 15, R.R. N.° 026-92-UNS): Para solicitar la Carta de "
                f"Presentación PPP necesitas un mínimo de 140 créditos aprobados. Actualmente declaras "
                f"{creds} créditos. Regulariza tu avance curricular antes de emitir esta solicitud."
            )

    clean_ruc = re.sub(r"\s+", "", str(ruc_empresa or "")).strip()
    if clean_ruc:
        if not RUC_REGEX.match(clean_ruc):
            raise ValueError(
                "El RUC de la empresa receptora debe contener exactamente 11 dígitos numéricos (SUNAT)."
            )
    elif require_ruc_and_empresa:
        raise ValueError(
            "Para el Procedimiento N.° 18 (Carta de Presentación PPP) es obligatorio consignar "
            "el RUC de la empresa receptora (11 dígitos)."
        )

    if require_ruc_and_empresa:
        if not (empresa_receptora or "").strip():
            raise ValueError(
                "Para el Procedimiento N.° 18 (Carta de Presentación PPP) es obligatorio indicar "
                "el nombre o razón social de la empresa receptora."
            )
        if not (representante_empresa or "").strip():
            raise ValueError(
                "Para el Procedimiento N.° 18 (Carta de Presentación PPP) es obligatorio indicar "
                "el representante o destinatario de la empresa receptora."
            )

    return clean_ruc or None


def load_tupa_catalog(tupa_json_path: str = None, include_all: bool = False) -> List[Dict[str, Any]]:
    """Carga el catálogo TUPA 2022 directamente desde la Fuente Única de Verdad JSON (ADR-06)."""
    src_path = str(tupa_json_path or TUPA_JSON)
    raw_items: List[Dict[str, Any]] = []
    if os.path.exists(src_path):
        with open(src_path, "r", encoding="utf-8") as f:
            raw_items = json.load(f)

    catalog: List[Dict[str, Any]] = []
    for item in raw_items:
        num = int(item.get("numero_procedimiento", 0))
        if not include_all and num not in DEFAULT_WIZARD_NUMS:
            continue
        meta = WIZARD_ENRICHMENT.get(num, {})
        dias_n = int(item.get("plazo_dias_habiles", 5))
        dias_txt = f"{dias_n} día hábil" if dias_n == 1 else f"{dias_n} días hábiles"
        catalog.append({
            "numero_tupa": num,
            "nombre": meta.get("nombre") or item.get("denominacion", f"Procedimiento N.° {num}"),
            "categoria": meta.get("categoria") or item.get("dependencia", "Trámites Institucionales"),
            "dependencia": item.get("dependencia", "Facultad de Ingeniería (FI)"),
            "autoridad_destinatario": meta.get("autoridad_destinatario", "Señor Decano de la Facultad de Ingeniería"),
            "plazo_dias_habiles": dias_n,
            "plazo_resolucion": dias_txt,
            "tasa_tupa": item.get("costo", "Según tasa TUPA vigente"),
            "calificacion": item.get("calificacion", "Evaluación Previa"),
            "requiere_empresa": bool(meta.get("requiere_empresa", num == 18)),
            "requisitos": item.get("requisitos", []),
            "fundamentacion_plantilla": meta.get(
                "fundamentacion_plantilla",
                f"Solicito a su despacho dar trámite al procedimiento '{item.get('denominacion', '')}' conforme al TUPA 2022 (Res. N.° 766-2022-CU-R-UNS).",
            ),
        })

    catalog.sort(key=lambda x: x["numero_tupa"])
    return catalog


def build_tupa_summary_markdown(tupa_json_path: str = None) -> str:
    """Genera dinámicamente el resumen oficial del TUPA 2022 para el Chat RAG desde el JSON único (ADR-06)."""
    catalog = load_tupa_catalog(tupa_json_path=tupa_json_path, include_all=False)
    lines = [
        "En la **Universidad Nacional del Santa (UNS)**, los principales trámites estudiantiles frecuentes para **Ingeniería Agroindustrial** según el **TUPA 2022 (Res. N.° 766-2022-CU-R-UNS)** son:\n"
    ]
    for idx, p in enumerate(catalog, start=1):
        lines.append(
            f"{idx}. **{p['nombre']} (Procedimiento N.° {p['numero_tupa']}):** "
            f"{p['tasa_tupa']} | Plazo: {p['plazo_resolucion']}."
        )
    lines.append(
        "\n💡 **Tip:** Puedes iniciar y redactar tu solicitud oficial automáticamente desde la pestaña "
        "**'Asistente FUT (Wizard)'** de este sistema y descargar tu documento PDF listo para presentar en Mesa de Partes."
    )
    lines.append(
        "\n[Fuente: Texto Único de Procedimientos Administrativos - TUPA 2022 UNS, Res. N.° 766-2022-CU-R-UNS]"
    )
    return "\n".join(lines)


class TramiteCreateRequest(BaseModel):
    numero_tupa: int = Field(..., ge=1, le=50)
    nombres_apellidos: str = Field(..., min_length=3)
    codigo_matricula: str = Field(..., min_length=8, max_length=12)
    dni: str = Field(default="73458921")
    correo_institucional: str = Field(..., min_length=5)
    ciclo: str = Field(default="VIII Ciclo")
    telefono: str = Field(default="943-123456")
    direccion: str = Field(default="Nuevo Chimbote, Áncash")
    empresa_receptora: Optional[str] = None
    representante_empresa: Optional[str] = None
    ruc_empresa: Optional[str] = None
    creditos_aprobados: Optional[int] = Field(default=None, ge=0, le=260)
    fundamentacion_personalizada: Optional[str] = None
    requisitos_seleccionados: Optional[List[str]] = None


class TramiteStatusUpdateRequest(BaseModel):
    nuevo_estado: str = Field(..., pattern="^(BORRADOR|ENVIADO_MESA_PARTES|EN_EVALUACION|APROBADO|OBSERVADO)$")
    observacion: Optional[str] = "Actualización administrativa del expediente"
    autor: Optional[str] = "Comisión Académica / Mesa de Partes"


def _is_valid_uuid(val: Optional[str]) -> bool:
    if not val:
        return False
    try:
        uuid.UUID(str(val))
        return True
    except Exception:
        return False


class TramitesService:
    def __init__(
        self,
        data_file: str = None,
        tupa_json_path: str = None,
        supabase_url: str = None,
        supabase_key: str = None,
        enable_cloud: bool = True,
    ):
        self.data_file = str(data_file or TRAMITES_STORE_JSON)
        self.tupa_json_path = str(tupa_json_path or TUPA_JSON)
        self.catalogo: List[Dict[str, Any]] = load_tupa_catalog(self.tupa_json_path, include_all=False)
        self.records: List[Dict[str, Any]] = []
        self._lock = threading.Lock()
        self.supabase = None

        if enable_cloud:
            url = (supabase_url or os.getenv("SUPABASE_URL", "")).strip()
            key = (
                supabase_key
                or os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
                or os.getenv("SUPABASE_KEY", "")
            ).strip()
            if url and key:
                try:
                    from supabase import create_client
                    self.supabase = create_client(url, key)
                except Exception as exc:
                    logger.warning(f"TramitesService: modo local activado ({exc}).")
                    self.supabase = None

        self._load_or_seed()

    def _load_or_seed(self):
        if os.path.exists(self.data_file):
            try:
                with open(self.data_file, "r", encoding="utf-8") as f:
                    self.records = json.load(f)
                    return
            except Exception:
                self.records = []

        sample_records = [
            {
                "expediente_id": "EXP-2026-AGRO-0018",
                "user_id": None,
                "fecha_registro": "04/11/2026 10:15",
                "codigo_estudiante": "0202314040",
                "nombres_apellidos": "Murriel Zarzosa, Kenneth Alessandro",
                "dni": "76843958",
                "correo_institucional": "estudiante@uns.edu.pe",
                "ciclo": "VIII Ciclo",
                "telefono": "943-456789",
                "direccion": "Urb. Bellamar Mz. E Lt. 12, Nuevo Chimbote",
                "numero_tupa": 18,
                "tramite_nombre": "Carta de Presentación para Prácticas Preprofesionales (PPP)",
                "categoria": "Prácticas Preprofesionales",
                "autoridad_destinatario": "Señor Presidente de la Comisión Permanente de PPP - Agroindustrial",
                "plazo_resolucion": "3 días hábiles",
                "tasa_tupa": "Según tasa fijada por Facultad de Ingeniería",
                "empresa_receptora": "Agroindustrias del Santa S.A.C.",
                "representante_empresa": "Ing. Roberto Sánchez Paredes (Gerente de Planta)",
                "ruc_empresa": "20531849201",
                "creditos_declarados": 145,
                "fundamentacion": (
                    "Habiendo alcanzado los 140 créditos aprobados del plan curricular de Ingeniería "
                    "Agroindustrial (Art. 15, R.R. N.° 026-92-UNS), solicito la emisión de la Carta "
                    "de Presentación Oficial dirigida a Agroindustrias del Santa S.A.C."
                ),
                "requisitos_adjuntos": [
                    "Formato Único de Trámite (FUT) debidamente llenado",
                    "Récord de notas con 140 créditos aprobados",
                    "Copia de DNI vigente",
                    "Constancia de no adeudo institucional",
                ],
                "estado_actual": "EN_EVALUACION",
                "historial_estados": [
                    {
                        "estado": "BORRADOR",
                        "fecha": "04/11/2026 10:15",
                        "observacion": "Generación de solicitud y borrador en Nexus IA",
                        "autor": "Estudiante",
                    },
                    {
                        "estado": "ENVIADO_MESA_PARTES",
                        "fecha": "04/11/2026 11:30",
                        "observacion": "Ingresado vía Mesa de Partes Virtual UNS con hoja de trámite",
                        "autor": "Mesa de Partes",
                    },
                    {
                        "estado": "EN_EVALUACION",
                        "fecha": "05/11/2026 09:00",
                        "observacion": "En revisión por la Comisión Permanente de PPP. Validación de 140 créditos conforme.",
                        "autor": "Comisión PPP",
                    },
                ],
            },
            {
                "expediente_id": "EXP-2026-AGRO-0016",
                "user_id": None,
                "fecha_registro": "28/10/2026 09:40",
                "codigo_estudiante": "0202314040",
                "nombres_apellidos": "Murriel Zarzosa, Kenneth Alessandro",
                "dni": "76843958",
                "correo_institucional": "estudiante@uns.edu.pe",
                "ciclo": "VIII Ciclo",
                "telefono": "943-456789",
                "direccion": "Urb. Bellamar Mz. E Lt. 12, Nuevo Chimbote",
                "numero_tupa": 16,
                "tramite_nombre": "Certificado Oficial de Estudios y Récord Académico",
                "categoria": "Certificados y Constancias",
                "autoridad_destinatario": "Señor Decano de la Facultad de Ingeniería",
                "plazo_resolucion": "7 días hábiles",
                "tasa_tupa": "Tasa por ciclo o certificado oficial según TUPA",
                "empresa_receptora": None,
                "representante_empresa": None,
                "ruc_empresa": None,
                "creditos_declarados": 145,
                "fundamentacion": "Requiriendo la acreditación oficial de asignaturas para postulación a estancia de investigación en biotecnología agroalimentaria.",
                "requisitos_adjuntos": [
                    "FUT dirigido al Decano de la Facultad",
                    "Comprobante de pago tasa TUPA Banco de la Nación",
                    "Dos fotografías tamaño carné",
                    "Constancia de no adeudo a biblioteca y laboratorios",
                ],
                "estado_actual": "APROBADO",
                "historial_estados": [
                    {
                        "estado": "BORRADOR",
                        "fecha": "28/10/2026 09:40",
                        "observacion": "Generado en Nexus IA",
                        "autor": "Estudiante",
                    },
                    {
                        "estado": "ENVIADO_MESA_PARTES",
                        "fecha": "28/10/2026 10:20",
                        "observacion": "Recepción en ventanilla Decanato",
                        "autor": "Mesa de Partes",
                    },
                    {
                        "estado": "EN_EVALUACION",
                        "fecha": "29/10/2026 14:00",
                        "observacion": "Impresión de certificados oficiales en formato membretado",
                        "autor": "Dirección de Escuela",
                    },
                    {
                        "estado": "APROBADO",
                        "fecha": "02/11/2026 16:30",
                        "observacion": "Firmado por Decano. Documento entregado conforme.",
                        "autor": "Decanato FI",
                    },
                ],
            },
        ]
        self.records = sample_records
        self._save()

    def _save(self):
        """Escritura atómica transaccional y thread-safe (ADR-04)."""
        with self._lock:
            os.makedirs(os.path.dirname(self.data_file), exist_ok=True)
            temp_file = f"{self.data_file}.tmp"
            try:
                with open(temp_file, "w", encoding="utf-8") as f:
                    json.dump(self.records, f, indent=2, ensure_ascii=False)
                    f.flush()
                    os.fsync(f.fileno())
                os.replace(temp_file, self.data_file)
            except Exception as e:
                logger.warning(f"Error guardando tramites_store de forma atómica: {e}")
                if os.path.exists(temp_file):
                    try:
                        os.remove(temp_file)
                    except Exception:
                        pass

    def _sync_record_to_supabase(self, record: Dict[str, Any]) -> None:
        if not self.supabase:
            return
        row = {
            "expediente_id": record["expediente_id"],
            "user_id": record.get("user_id") if _is_valid_uuid(record.get("user_id")) else None,
            "fecha_registro": record["fecha_registro"],
            "codigo_estudiante": record["codigo_estudiante"],
            "nombres_apellidos": record["nombres_apellidos"],
            "dni": record.get("dni", ""),
            "correo_institucional": record["correo_institucional"],
            "ciclo": record.get("ciclo", "VIII Ciclo"),
            "telefono": record.get("telefono", ""),
            "direccion": record.get("direccion", ""),
            "numero_tupa": int(record["numero_tupa"]),
            "tramite_nombre": record["tramite_nombre"],
            "categoria": record["categoria"],
            "autoridad_destinatario": record["autoridad_destinatario"],
            "plazo_resolucion": record.get("plazo_resolucion", ""),
            "tasa_tupa": record.get("tasa_tupa", ""),
            "empresa_receptora": record.get("empresa_receptora"),
            "representante_empresa": record.get("representante_empresa"),
            "ruc_empresa": record.get("ruc_empresa"),
            "creditos_declarados": record.get("creditos_declarados"),
            "fundamentacion": record["fundamentacion"],
            "requisitos_adjuntos": record.get("requisitos_adjuntos", []),
            "estado_actual": record["estado_actual"],
            "historial_estados": record.get("historial_estados", []),
        }
        try:
            self.supabase.table("tramites").upsert(row, on_conflict="expediente_id").execute()
        except Exception:
            if row.get("user_id") is not None:
                try:
                    row["user_id"] = None
                    self.supabase.table("tramites").upsert(row, on_conflict="expediente_id").execute()
                except Exception:
                    pass

    def listar_catalogo(self) -> List[Dict[str, Any]]:
        return self.catalogo

    def obtener_procedimiento(self, numero_tupa: int) -> Optional[Dict[str, Any]]:
        for p in self.catalogo:
            if p["numero_tupa"] == numero_tupa:
                return p
        return None

    def listar_tramites(
        self,
        codigo_estudiante: Optional[str] = None,
        user_id: Optional[str] = None,
        user_email: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        rows = list(self.records)
        if user_id:
            email_low = (user_email or "").strip().lower()
            filtered = []
            for r in rows:
                r_uid = r.get("user_id")
                if r_uid and str(r_uid) == str(user_id):
                    filtered.append(r)
                elif r_uid is None:
                    # Compatibilidad con registros semilla legados del propio estudiante
                    same_code = codigo_estudiante and r.get("codigo_estudiante") == codigo_estudiante
                    same_mail = email_low and (r.get("correo_institucional") or "").lower() == email_low
                    if same_code or same_mail:
                        filtered.append(r)
            return filtered

        if codigo_estudiante:
            return [r for r in rows if r.get("codigo_estudiante") == codigo_estudiante]
        return rows

    def obtener_tramite(self, expediente_id: str) -> Optional[Dict[str, Any]]:
        for r in self.records:
            if r.get("expediente_id") == expediente_id:
                return r
        return None

    def user_can_access_tramite(self, record: Dict[str, Any], user: Dict[str, Any]) -> bool:
        if user.get("rol") in ("admin", "docente_tutor"):
            return True
        r_uid = record.get("user_id")
        if r_uid and str(r_uid) == str(user.get("id")):
            return True
        if r_uid is None:
            same_code = user.get("codigo_estudiante") and record.get("codigo_estudiante") == user.get("codigo_estudiante")
            same_mail = user.get("email") and (record.get("correo_institucional") or "").lower() == user.get("email", "").lower()
            return bool(same_code or same_mail)
        return False

    def crear_tramite(
        self,
        req: TramiteCreateRequest,
        user_id: Optional[str] = None,
        strict_ppp_validation: bool = False,
    ) -> Dict[str, Any]:
        proc = self.obtener_procedimiento(req.numero_tupa)
        if not proc:
            raise ValueError(f"Procedimiento TUPA N.° {req.numero_tupa} no encontrado en el catálogo oficial.")

        # SC-002: Bloqueo duro >= 140 créditos y validación de RUC 11 dígitos para Proc. 18 (PPP)
        clean_ruc = validate_ppp_business_rules(
            numero_tupa=req.numero_tupa,
            creditos_aprobados=req.creditos_aprobados,
            empresa_receptora=req.empresa_receptora,
            representante_empresa=req.representante_empresa,
            ruc_empresa=req.ruc_empresa,
            require_ruc_and_empresa=strict_ppp_validation,
        )

        existing_nums = [
            int(r["expediente_id"].split("-")[-1])
            for r in self.records
            if r.get("expediente_id", "").startswith("EXP-2026-AGRO-") and r["expediente_id"].split("-")[-1].isdigit()
        ]
        next_num = max(existing_nums, default=100) + 1
        expediente_id = f"EXP-2026-AGRO-{next_num:04d}"
        now_str = datetime.now().strftime("%d/%m/%Y %H:%M")

        fundamentacion = req.fundamentacion_personalizada or proc["fundamentacion_plantilla"]
        if req.empresa_receptora and proc.get("requiere_empresa"):
            ruc_txt = f" (RUC: {clean_ruc})" if clean_ruc else ""
            fundamentacion += (
                f" Informo que las prácticas se ejecutarán en: '{req.empresa_receptora}'{ruc_txt}, "
                f"a cargo de: '{req.representante_empresa or 'Gerencia Técnica'}'."
            )

        requisitos = req.requisitos_seleccionados if req.requisitos_seleccionados else proc["requisitos"]

        nuevo_registro = {
            "expediente_id": expediente_id,
            "user_id": user_id,
            "fecha_registro": now_str,
            "codigo_estudiante": req.codigo_matricula,
            "nombres_apellidos": req.nombres_apellidos,
            "dni": req.dni,
            "correo_institucional": req.correo_institucional,
            "ciclo": req.ciclo,
            "telefono": req.telefono,
            "direccion": req.direccion,
            "numero_tupa": req.numero_tupa,
            "tramite_nombre": proc["nombre"],
            "categoria": proc["categoria"],
            "autoridad_destinatario": proc["autoridad_destinatario"],
            "plazo_resolucion": proc["plazo_resolucion"],
            "tasa_tupa": proc["tasa_tupa"],
            "empresa_receptora": req.empresa_receptora,
            "representante_empresa": req.representante_empresa,
            "ruc_empresa": clean_ruc,
            "creditos_declarados": req.creditos_aprobados,
            "fundamentacion": fundamentacion,
            "requisitos_adjuntos": requisitos,
            "estado_actual": "BORRADOR",
            "historial_estados": [
                {
                    "estado": "BORRADOR",
                    "fecha": now_str,
                    "observacion": "Solicitud generada mediante Asistente Interactivo FUT de Nexus IA",
                    "autor": "Estudiante",
                }
            ],
        }

        self.records.insert(0, nuevo_registro)
        self._save()
        self._sync_record_to_supabase(nuevo_registro)
        return nuevo_registro

    def actualizar_estado(
        self,
        expediente_id: str,
        nuevo_estado: str,
        observacion: str = "",
        autor: str = "Administración",
    ) -> Optional[Dict[str, Any]]:
        if nuevo_estado not in VALID_STATUSES:
            raise ValueError(f"Estado '{nuevo_estado}' no válido. Permitidos: {', '.join(sorted(VALID_STATUSES))}")

        record = self.obtener_tramite(expediente_id)
        if not record:
            return None

        now_str = datetime.now().strftime("%d/%m/%Y %H:%M")
        record["estado_actual"] = nuevo_estado
        record["historial_estados"].append({
            "estado": nuevo_estado,
            "fecha": now_str,
            "observacion": observacion or f"Trámite actualizado a {nuevo_estado}",
            "autor": autor,
        })
        self._save()
        self._sync_record_to_supabase(record)
        return record

    def generar_pdf_tramite(self, expediente_id: str) -> Optional[bytes]:
        record = self.obtener_tramite(expediente_id)
        if not record:
            return None

        data_for_pdf = {
            "expediente_id": record["expediente_id"],
            "fecha_registro": record["fecha_registro"],
            "autoridad_destinatario": record["autoridad_destinatario"],
            "nombres_apellidos": record["nombres_apellidos"],
            "codigo_matricula": record["codigo_estudiante"],
            "dni": record.get("dni", "73458921"),
            "correo_institucional": record["correo_institucional"],
            "ciclo": record.get("ciclo", "VIII Ciclo"),
            "telefono": record.get("telefono", "943-123456"),
            "direccion": record.get("direccion", "Nuevo Chimbote, Áncash"),
            "tupa_procedimiento_num": record["numero_tupa"],
            "tramite_nombre": record["tramite_nombre"],
            "tasa_tupa": record.get("tasa_tupa", "Según TUPA"),
            "plazo_resolucion": record.get("plazo_resolucion", "3 días hábiles"),
            "empresa_receptora": record.get("empresa_receptora"),
            "representante_empresa": record.get("representante_empresa"),
            "ruc_empresa": record.get("ruc_empresa"),
            "creditos_declarados": record.get("creditos_declarados"),
            "fundamentacion": record["fundamentacion"],
            "requisitos_adjuntos": record["requisitos_adjuntos"],
        }
        return generate_fut_pdf(data_for_pdf)
