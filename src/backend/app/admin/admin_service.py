"""Servicios del Panel de Administración Nexus IA v3.0 (HU04, HU11, HU12, HU14, HU34, HU35, HU36)."""
import re
import time
from collections import Counter
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field, field_validator

from app.auth.auth_service import AuthService
from app.rag.embeddings_service import STOP_WORDS, EmbeddingsService, normalize_text
from app.rag.feedback_service import FeedbackService
from app.rag.vector_store import VectorStore
from app.security.audit_service import AuditService
from app.tramites.tramites_service import VALID_STATUSES, TramitesService


class KnowledgeChunkInput(BaseModel):
    chunk_id: str = Field(..., min_length=2, max_length=60)
    carrera: str = Field(default="Ingeniería Agroindustrial", max_length=100)
    fuente: str = Field(..., min_length=2, max_length=255)
    tipo_documento: str = Field(default="Normativa Institucional", max_length=100)
    seccion: str = Field(default="General", max_length=255)
    identificador_normativo: str = Field(default="", max_length=100)
    titulo: str = Field(..., min_length=2, max_length=255)
    contenido: str = Field(..., min_length=10)
    palabras_clave: List[str] = Field(default_factory=list)
    tokens_estimados: Optional[int] = None


class KnowledgeIndexRequest(BaseModel):
    chunks: List[KnowledgeChunkInput] = Field(..., min_length=1)


class AdminTramiteStatusUpdateRequest(BaseModel):
    nuevo_estado: str = Field(..., pattern="^(BORRADOR|ENVIADO_MESA_PARTES|EN_EVALUACION|APROBADO|OBSERVADO)$")
    observacion: str = Field(..., min_length=3, max_length=1000)

    @field_validator("observacion")
    @classmethod
    def validate_non_empty_obs(cls, v: str) -> str:
        clean = (v or "").strip()
        if len(clean) < 3:
            raise ValueError("La observación administrativa es obligatoria (mínimo 3 caracteres).")
        return clean


def extract_text_from_upload(file_bytes: bytes, filename: str) -> str:
    """Extrae texto limpio desde un archivo PDF (via pymupdf) o TXT/MD (HU11)."""
    lower = (filename or "").lower()
    if lower.endswith(".pdf"):
        import pymupdf

        doc = pymupdf.open(stream=file_bytes, filetype="pdf")
        pages_text = []
        try:
            for page in doc:
                txt = page.get_text("text") or ""
                if txt.strip():
                    pages_text.append(txt.strip())
        finally:
            doc.close()
        return "\n\n".join(pages_text).strip()

    # Texto plano o Markdown
    try:
        return file_bytes.decode("utf-8").strip()
    except UnicodeDecodeError:
        return file_bytes.decode("latin-1", errors="ignore").strip()


def _extract_keywords(text: str, limit: int = 8) -> List[str]:
    norm = normalize_text(text)
    words = [w for w in re.findall(r"[a-z0-9]{4,}", norm) if w not in STOP_WORDS]
    counts = Counter(words)
    return [w for w, _ in counts.most_common(limit)]


def _slugify(text: str, max_len: int = 16) -> str:
    clean = re.sub(r"[^A-Z0-9]+", "-", normalize_text(text).upper()).strip("-")
    return (clean or "DOC")[:max_len]


def semantic_chunk_document(
    text: str,
    fuente: str = "Documento Normativo UNS",
    tipo_documento: str = "Reglamento / Directiva",
    carrera: str = "Ingeniería Agroindustrial",
    chunk_size: int = 900,
) -> List[Dict[str, Any]]:
    """Segmenta texto normativo en chunks semánticos editables con metadatos (HU11)."""
    cleaned = re.sub(r"\r\n?", "\n", (text or "")).strip()
    if not cleaned:
        return []

    chunk_size = max(250, min(int(chunk_size or 900), 3000))

    # Intentar división por delimitadores normativos (Artículo, Capítulo, Procedimiento, encabezados Markdown)
    normative_split = re.split(
        r"(?=(?:^|\n)\s*(?:ART[ÍI]CULO|CAP[ÍI]TULO|PROCEDIMIENTO|DISPOSICI[ÓO]N|SECCI[ÓO]N|#{1,3}\s))",
        cleaned,
        flags=re.IGNORECASE,
    )
    raw_sections = [s.strip() for s in normative_split if s and s.strip()]

    # Si no hubo marcadores normativos, agrupar párrafos por longitud objetivo
    segments: List[str] = []
    for sec in raw_sections:
        if len(sec) <= chunk_size:
            segments.append(sec)
        else:
            paragraphs = [p.strip() for p in re.split(r"\n{2,}", sec) if p.strip()]
            buf = ""
            for p in paragraphs:
                if len(buf) + len(p) + 2 <= chunk_size:
                    buf = f"{buf}\n\n{p}".strip() if buf else p
                else:
                    if buf:
                        segments.append(buf)
                    if len(p) <= chunk_size:
                        buf = p
                    else:
                        # Dividir por oraciones si un párrafo excede chunk_size
                        for start in range(0, len(p), chunk_size):
                            segments.append(p[start : start + chunk_size].strip())
                        buf = ""
            if buf:
                segments.append(buf)

    slug = _slugify(fuente, max_len=14)
    ts_suffix = str(int(time.time()))[-4:]
    chunks: List[Dict[str, Any]] = []
    for idx, seg in enumerate(segments, start=1):
        lines = [l.strip() for l in seg.split("\n") if l.strip()]
        first_line = lines[0].lstrip("#").strip() if lines else f"Sección {idx}"
        id_match = re.match(
            r"^(Art[íi]culo\s+\d+[°º.]?|Cap[íi]tulo\s+[IVX0-9]+|Procedimiento\s+(?:N\.?°?\s*)?\d+|Disposici[óo]n\s+\w+)",
            first_line,
            flags=re.IGNORECASE,
        )
        identificador = id_match.group(1) if id_match else f"Sección {idx}"
        titulo = first_line[:140]
        tokens_est = max(1, int(len(seg.split()) * 1.3))
        chunks.append({
            "chunk_id": f"ADM-{slug}-{ts_suffix}-{idx:03d}"[:50],
            "carrera": carrera,
            "fuente": fuente,
            "tipo_documento": tipo_documento,
            "seccion": identificador,
            "identificador_normativo": identificador,
            "titulo": titulo,
            "contenido": seg,
            "palabras_clave": _extract_keywords(seg),
            "tokens_estimados": tokens_est,
        })
    return chunks


class AdminService:
    """Orquesta operaciones del Panel de Administración Nexus IA v3.0."""

    def __init__(
        self,
        vector_store: VectorStore,
        embedder: EmbeddingsService,
        tramites_service: TramitesService,
        feedback_service: FeedbackService,
        audit_service: AuditService,
        auth_service: AuthService,
    ):
        self.vector_store = vector_store
        self.embedder = embedder
        self.tramites_service = tramites_service
        self.feedback_service = feedback_service
        self.audit_service = audit_service
        self.auth_service = auth_service

    def get_knowledge_status(self) -> Dict[str, Any]:
        """Retorna el estado consolidado del corpus normativo (HU14)."""
        chunks = self.vector_store.list_chunks(limit=150)
        sources = self.vector_store.get_sources_summary()
        return {
            "total_chunks": self.vector_store.count(),
            "connected_to_supabase": self.vector_store.is_connected_to_cloud(),
            "embeddings_model": self.embedder.active_model,
            "embeddings_dimension": self.embedder.dimension,
            "sources_count": len(sources),
            "sources": sources,
            "chunks": chunks,
        }

    def index_chunks(
        self,
        req: KnowledgeIndexRequest,
        admin_user: Dict[str, Any],
        ip_address: str = "",
    ) -> Dict[str, Any]:
        """Vectoriza e indexa los chunks revisados en Supabase pgvector / memoria (HU12)."""
        texts = [
            f"{c.titulo}\n{c.contenido}\n{' '.join(c.palabras_clave)}"
            for c in req.chunks
        ]
        vectors = self.embedder.embed_batch(texts)

        records = []
        sources_touched = set()
        chunk_ids = []
        for ch, vec in zip(req.chunks, vectors):
            tokens = ch.tokens_estimados or max(1, int(len(ch.contenido.split()) * 1.3))
            rec = {
                "chunk_id": ch.chunk_id.strip()[:50],
                "carrera": ch.carrera,
                "fuente": ch.fuente,
                "tipo_documento": ch.tipo_documento,
                "seccion": ch.seccion,
                "identificador_normativo": ch.identificador_normativo,
                "titulo": ch.titulo,
                "contenido": ch.contenido,
                "palabras_clave": ch.palabras_clave or _extract_keywords(ch.contenido),
                "tokens_estimados": tokens,
                "embedding": vec,
            }
            records.append(rec)
            sources_touched.add(ch.fuente)
            chunk_ids.append(rec["chunk_id"])

        inserted = self.vector_store.upsert_chunks(records)

        self.audit_service.log_event(
            event_type="corpus_ingested",
            endpoint="/api/admin/knowledge/index",
            detail=(
                f"Indexación administrativa de {inserted} chunks desde: "
                f"{', '.join(sorted(sources_touched))}."
            ),
            user_id=admin_user.get("id"),
            email=admin_user.get("email", ""),
            ip_address=ip_address,
        )

        return {
            "status": "indexed",
            "chunks_indexed": inserted,
            "total_chunks": self.vector_store.count(),
            "chunk_ids": chunk_ids,
        }

    def list_all_tramites(
        self,
        estado: Optional[str] = None,
        numero_tupa: Optional[int] = None,
        search: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        rows = self.tramites_service.listar_tramites()
        if estado:
            est_up = estado.strip().upper()
            rows = [r for r in rows if r.get("estado_actual") == est_up]
        if numero_tupa is not None:
            rows = [r for r in rows if int(r.get("numero_tupa", 0)) == int(numero_tupa)]
        if search:
            q = normalize_text(search)
            rows = [
                r for r in rows
                if q in normalize_text(
                    f"{r.get('expediente_id','')} {r.get('nombres_apellidos','')} "
                    f"{r.get('codigo_estudiante','')} {r.get('tramite_nombre','')}"
                )
            ]
        return rows

    def update_tramite_status(
        self,
        expediente_id: str,
        req: AdminTramiteStatusUpdateRequest,
        admin_user: Dict[str, Any],
        ip_address: str = "",
    ) -> Optional[Dict[str, Any]]:
        autor_label = (
            f"{admin_user.get('nombres', '')} {admin_user.get('apellidos', '')} "
            f"(Admin - Dirección de Escuela)"
        ).strip()
        updated = self.tramites_service.actualizar_estado(
            expediente_id=expediente_id,
            nuevo_estado=req.nuevo_estado,
            observacion=req.observacion,
            autor=autor_label,
        )
        if not updated:
            return None

        self.audit_service.log_event(
            event_type="status_updated",
            endpoint=f"/api/admin/tramites/{expediente_id}/estado",
            detail=f"Expediente {expediente_id} actualizado a {req.nuevo_estado}: {req.observacion}",
            user_id=admin_user.get("id"),
            email=admin_user.get("email", ""),
            ip_address=ip_address,
        )
        return updated

    def get_analytics(self) -> Dict[str, Any]:
        """Consolida KPIs de trámites, consultas frecuentes, feedback y auditoría (HU35, HU36, SC-003)."""
        tramites = self.tramites_service.listar_tramites()
        queries = self.audit_service.list_chat_queries(limit=1000)
        audit_logs = self.audit_service.list_audit_logs(limit=50)
        all_audit = self.audit_service.list_audit_logs(limit=1000)
        feedback_stats = self.feedback_service.get_stats()
        users = self.auth_service.list_users()

        # Distribución de trámites por estado
        por_estado = {st: 0 for st in sorted(VALID_STATUSES)}
        for t in tramites:
            st = t.get("estado_actual", "BORRADOR")
            por_estado[st] = por_estado.get(st, 0) + 1

        # Trámites más solicitados
        tupa_counter: Dict[int, Dict[str, Any]] = {}
        for t in tramites:
            num = int(t.get("numero_tupa", 0))
            if num not in tupa_counter:
                tupa_counter[num] = {
                    "numero_tupa": num,
                    "tramite_nombre": t.get("tramite_nombre", f"Procedimiento N.° {num}"),
                    "categoria": t.get("categoria", "Trámites"),
                    "count": 0,
                }
            tupa_counter[num]["count"] += 1
        tramites_mas_solicitados = sorted(
            tupa_counter.values(), key=lambda x: x["count"], reverse=True
        )

        total_tramites = len(tramites)
        aprobados = por_estado.get("APROBADO", 0)
        tasa_aprobacion = round((aprobados / total_tramites) * 100, 1) if total_tramites > 0 else 0.0

        # Métricas de chat y seguridad
        latencies = [float(q.get("latency_ms", 0.0)) for q in queries if q.get("latency_ms") is not None]
        avg_latency = round(sum(latencies) / len(latencies), 2) if latencies else 0.0
        blocked_events = sum(
            1 for a in all_audit if a.get("event_type") == "prompt_injection_blocked"
        )
        rate_limit_events = sum(
            1 for a in all_audit if a.get("event_type") == "rate_limit_exceeded"
        )

        kpis = {
            "total_tramites": total_tramites,
            "tramites_borrador": por_estado.get("BORRADOR", 0),
            "tramites_enviados": por_estado.get("ENVIADO_MESA_PARTES", 0),
            "tramites_en_evaluacion": por_estado.get("EN_EVALUACION", 0),
            "tramites_aprobados": aprobados,
            "tramites_observados": por_estado.get("OBSERVADO", 0),
            "tasa_aprobacion_pct": tasa_aprobacion,
            "total_consultas_chat": len(queries),
            "consultas_bloqueadas_seguridad": blocked_events,
            "rate_limit_eventos": rate_limit_events,
            "chunks_indexados": self.vector_store.count(),
            "total_usuarios": len(users),
            "satisfaccion_chat_pct": feedback_stats.get("tasa_satisfaccion_pct", 100.0),
            "latencia_promedio_ms": avg_latency,
        }

        return {
            "kpis": kpis,
            "tramites_mas_solicitados": tramites_mas_solicitados,
            "tramites_por_estado": por_estado,
            "consultas_frecuentes": self.audit_service.get_query_topic_stats(limit=10),
            "feedback_stats": feedback_stats,
            "audit_logs": audit_logs,
        }
