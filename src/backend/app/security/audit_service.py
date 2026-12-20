"""Servicio de auditoría de seguridad y analítica de consultas (SC-003 CA05, HU36)."""
import json
import logging
import os
import re
import threading
import uuid
from collections import Counter
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.paths import AUDIT_LOGS_JSON, CHAT_QUERIES_LOG_JSON
from app.rag.embeddings_service import normalize_text

logger = logging.getLogger("nexus.audit")
if not logger.handlers:
    _handler = logging.StreamHandler()
    _handler.setFormatter(logging.Formatter("[%(levelname)s] [%(name)s] %(message)s"))
    logger.addHandler(_handler)
    logger.setLevel(logging.INFO)

TOPIC_RULES = [
    (
        "Prácticas Preprofesionales (PPP)",
        [
            "practica", "practicas", "ppp", "140", "360", "carta de presentacion",
            "informe final", "026-92", "centro de practica", "empresa receptora",
        ],
    ),
    (
        "Matrícula y Reserva",
        [
            "matricula", "reserva", "reanudacion", "rectificacion", "extemporanea",
            "retiro de asignatura", "inclusion de asignatura",
        ],
    ),
    (
        "Certificados y Constancias",
        [
            "certificado", "constancia", "record academico", "tercio superior",
            "orden de merito", "egresado", "notas",
        ],
    ),
    (
        "Grados y Títulos",
        [
            "bachiller", "titulo profesional", "tesis", "sustentacion", "grado academico",
            "titulacion",
        ],
    ),
    (
        "Convalidaciones y Traslados",
        [
            "convalidacion", "convalidar", "homologacion", "traslado", "silabo", "silabos",
        ],
    ),
    (
        "Trámites TUPA / FUT",
        [
            "tupa", "fut", "mesa de partes", "expediente", "procedimiento",
            "tasa", "tramite", "tramites", "formato unico",
        ],
    ),
]


def categorize_question(question: str) -> str:
    """Clasifica una consulta del chatbot en una categoría analítica institucional (HU36)."""
    norm = normalize_text(question or "")
    for category, keywords in TOPIC_RULES:
        for kw in keywords:
            if kw in norm:
                return category
    return "Consulta General"


def _is_valid_uuid(val: Optional[str]) -> bool:
    if not val:
        return False
    try:
        uuid.UUID(str(val))
        return True
    except Exception:
        return False


def _atomic_write_json(path: str, payload: Any) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    temp_file = f"{path}.tmp"
    with open(temp_file, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2, ensure_ascii=False)
        f.flush()
        os.fsync(f.fileno())
    os.replace(temp_file, path)


class AuditService:
    """Persistencia dual (Supabase + JSON atómico thread-safe) para audit_logs y chat_queries_log."""

    def __init__(
        self,
        audit_file: str = None,
        queries_file: str = None,
        supabase_url: str = None,
        supabase_key: str = None,
        enable_cloud: bool = True,
    ):
        self.audit_file = str(audit_file or AUDIT_LOGS_JSON)
        self.queries_file = str(queries_file or CHAT_QUERIES_LOG_JSON)
        self._audit_lock = threading.Lock()
        self._queries_lock = threading.Lock()
        self.audit_records: List[Dict[str, Any]] = []
        self.query_records: List[Dict[str, Any]] = []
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
                    logger.warning(f"AuditService: modo local activado ({exc}).")
                    self.supabase = None

        self._load_all()

    def _load_all(self) -> None:
        if os.path.exists(self.audit_file):
            try:
                with open(self.audit_file, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    if isinstance(data, list):
                        self.audit_records = data
            except Exception:
                self.audit_records = []

        if os.path.exists(self.queries_file):
            try:
                with open(self.queries_file, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    if isinstance(data, list):
                        self.query_records = data
            except Exception:
                self.query_records = []

    def _sync_supabase_insert(self, table: str, row: Dict[str, Any]) -> None:
        if not self.supabase:
            return

        def _worker():
            try:
                self.supabase.table(table).insert(row).execute()
            except Exception:
                # Si falla por FK de user_id (usuario local no existente en auth.users), reintentar sin user_id
                if row.get("user_id") is not None:
                    try:
                        retry_row = dict(row)
                        retry_row["user_id"] = None
                        self.supabase.table(table).insert(retry_row).execute()
                    except Exception:
                        pass

        threading.Thread(target=_worker, daemon=True).start()

    def log_event(
        self,
        event_type: str,
        endpoint: str,
        detail: str,
        user_id: Optional[str] = None,
        email: str = "",
        ip_address: str = "",
    ) -> Dict[str, Any]:
        now_iso = datetime.now(timezone.utc).isoformat()
        with self._audit_lock:
            entry = {
                "id": len(self.audit_records) + 1,
                "user_id": user_id,
                "email": (email or "").strip(),
                "event_type": event_type,
                "endpoint": endpoint,
                "detail": (detail or "")[:1000],
                "ip_address": (ip_address or "")[:64],
                "created_at": now_iso,
            }
            self.audit_records.insert(0, entry)
            # Limitar archivo local a 2000 eventos recientes
            if len(self.audit_records) > 2000:
                self.audit_records = self.audit_records[:2000]
            try:
                _atomic_write_json(self.audit_file, self.audit_records)
            except Exception as exc:
                logger.warning(f"No se pudo persistir audit_logs.json: {exc}")

        cloud_row = {
            "user_id": user_id if _is_valid_uuid(user_id) else None,
            "email": entry["email"],
            "event_type": entry["event_type"],
            "endpoint": entry["endpoint"],
            "detail": entry["detail"],
            "ip_address": entry["ip_address"],
        }
        self._sync_supabase_insert("audit_logs", cloud_row)
        return entry

    def list_audit_logs(
        self,
        limit: int = 50,
        event_type: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        with self._audit_lock:
            rows = list(self.audit_records)
        if event_type:
            rows = [r for r in rows if r.get("event_type") == event_type]
        return rows[:limit]

    def log_chat_query(
        self,
        question: str,
        user_id: Optional[str] = None,
        user_email: str = "",
        rol: str = "estudiante",
        is_out_of_domain: bool = False,
        confidence: float = 0.0,
        latency_ms: float = 0.0,
        categoria: Optional[str] = None,
    ) -> Dict[str, Any]:
        now_iso = datetime.now(timezone.utc).isoformat()
        resolved_category = categoria or categorize_question(question)
        with self._queries_lock:
            entry = {
                "id": len(self.query_records) + 1,
                "user_id": user_id,
                "user_email": (user_email or "").strip(),
                "rol": rol or "estudiante",
                "question": (question or "").strip()[:1000],
                "categoria": resolved_category,
                "is_out_of_domain": bool(is_out_of_domain),
                "confidence": round(float(confidence or 0.0), 4),
                "latency_ms": round(float(latency_ms or 0.0), 2),
                "created_at": now_iso,
            }
            self.query_records.insert(0, entry)
            if len(self.query_records) > 3000:
                self.query_records = self.query_records[:3000]
            try:
                _atomic_write_json(self.queries_file, self.query_records)
            except Exception as exc:
                logger.warning(f"No se pudo persistir chat_queries_log.json: {exc}")

        cloud_row = {
            "user_id": user_id if _is_valid_uuid(user_id) else None,
            "user_email": entry["user_email"],
            "rol": entry["rol"],
            "question": entry["question"],
            "categoria": entry["categoria"],
            "is_out_of_domain": entry["is_out_of_domain"],
            "confidence": entry["confidence"],
            "latency_ms": entry["latency_ms"],
        }
        self._sync_supabase_insert("chat_queries_log", cloud_row)
        return entry

    def list_chat_queries(self, limit: int = 200) -> List[Dict[str, Any]]:
        with self._queries_lock:
            return list(self.query_records[:limit])

    def get_query_topic_stats(self, limit: int = 10) -> List[Dict[str, Any]]:
        with self._queries_lock:
            rows = list(self.query_records)
        total = len(rows)
        if total == 0:
            return []
        counts = Counter(r.get("categoria", "Consulta General") for r in rows)
        examples_by_cat: Dict[str, List[str]] = {}
        for r in rows:
            cat = r.get("categoria", "Consulta General")
            q = (r.get("question") or "").strip()
            if q:
                bucket = examples_by_cat.setdefault(cat, [])
                if q not in bucket and len(bucket) < 3:
                    bucket.append(q)
        result = []
        for cat, cnt in counts.most_common(limit):
            result.append({
                "categoria": cat,
                "count": cnt,
                "porcentaje": round((cnt / total) * 100, 1),
                "ejemplos": examples_by_cat.get(cat, []),
            })
        return result
