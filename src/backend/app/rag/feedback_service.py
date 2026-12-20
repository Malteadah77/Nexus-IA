"""Servicio de persistencia dual (Supabase chat_feedback + JSON atómico) de valoraciones del chat (HU20)."""
import json
import logging
import os
import threading
import uuid
from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

from app.paths import FEEDBACK_STORE_JSON

logger = logging.getLogger("nexus.feedback")
if not logger.handlers:
    _handler = logging.StreamHandler()
    _handler.setFormatter(logging.Formatter("[%(levelname)s] [%(name)s] %(message)s"))
    logger.addHandler(_handler)
    logger.setLevel(logging.INFO)


def _valid_uuid_or_none(value: Optional[str]) -> Optional[str]:
    if not value:
        return None
    try:
        return str(uuid.UUID(str(value)))
    except (ValueError, TypeError, AttributeError):
        return None


class ChatFeedbackRequest(BaseModel):
    message_id: str = Field(..., min_length=1, max_length=64)
    rating: Literal["up", "down"]
    question: Optional[str] = Field(default="", max_length=1000)
    answer_preview: Optional[str] = Field(default="", max_length=400)
    comment: Optional[str] = Field(default="", max_length=500)


class FeedbackService:
    def __init__(self, data_file: str = None, enable_cloud: Optional[bool] = None):
        self.data_file = str(data_file or FEEDBACK_STORE_JSON)
        self._lock = threading.Lock()
        self.records: List[Dict[str, Any]] = []
        self.supabase = None
        if enable_cloud is None:
            enable_cloud = data_file is None
        if enable_cloud:
            self._init_supabase()
        self._load()

    def _init_supabase(self) -> None:
        url = os.getenv("SUPABASE_URL", "").strip()
        key = (
            os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
            or os.getenv("SUPABASE_KEY", "").strip()
        )
        if url and key:
            try:
                from supabase import create_client
                self.supabase = create_client(url, key)
            except Exception as e:
                logger.warning(f"No se pudo inicializar cliente Supabase en FeedbackService: {e}")
                self.supabase = None

    def _load(self):
        if os.path.exists(self.data_file):
            try:
                with open(self.data_file, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    if isinstance(data, list):
                        self.records = data
            except Exception:
                self.records = []

    def _save(self):
        os.makedirs(os.path.dirname(self.data_file), exist_ok=True)
        temp_file = f"{self.data_file}.tmp"
        with open(temp_file, "w", encoding="utf-8") as f:
            json.dump(self.records, f, indent=2, ensure_ascii=False)
            f.flush()
            os.fsync(f.fileno())
        os.replace(temp_file, self.data_file)

    def record_feedback(self, req: ChatFeedbackRequest, user_id: Optional[str] = None) -> Dict[str, Any]:
        with self._lock:
            now_str = datetime.now().strftime("%d/%m/%Y %H:%M:%S")
            entry = {
                "message_id": req.message_id,
                "rating": req.rating,
                "question": (req.question or "").strip(),
                "answer_preview": (req.answer_preview or "").strip()[:300],
                "comment": (req.comment or "").strip(),
                "timestamp": now_str,
            }
            # Upsert by message_id so changing 👍 -> 👎 updates cleanly instead of duplicating
            replaced = False
            for idx, existing in enumerate(self.records):
                if existing.get("message_id") == req.message_id:
                    self.records[idx] = entry
                    replaced = True
                    break
            if not replaced:
                self.records.insert(0, entry)
            self._save()

        if self.supabase:
            try:
                cloud_row = {
                    "message_id": req.message_id,
                    "user_id": _valid_uuid_or_none(user_id),
                    "rating": req.rating,
                    "question": entry["question"],
                    "answer_preview": entry["answer_preview"],
                    "comment": entry["comment"],
                }
                self.supabase.table("chat_feedback").upsert(
                    cloud_row, on_conflict="message_id"
                ).execute()
            except Exception as e:
                logger.warning(f"No se pudo sincronizar feedback en Supabase chat_feedback: {e}")

        return entry

    def get_stats(self) -> Dict[str, Any]:
        rows: Optional[List[Dict[str, Any]]] = None
        if self.supabase:
            try:
                res = (
                    self.supabase.table("chat_feedback")
                    .select("message_id,rating,question,answer_preview,comment,created_at")
                    .order("created_at", desc=True)
                    .limit(500)
                    .execute()
                )
                if res.data:
                    rows = res.data
            except Exception as e:
                logger.warning(f"Error consultando stats en Supabase chat_feedback: {e}. Usando almacén local.")

        if rows is None:
            with self._lock:
                rows = list(self.records)

        total = len(rows)
        up_count = sum(1 for r in rows if r.get("rating") == "up")
        down_count = sum(1 for r in rows if r.get("rating") == "down")
        rate = round((up_count / total) * 100, 1) if total > 0 else 100.0
        return {
            "total": total,
            "util": up_count,
            "no_util": down_count,
            "tasa_satisfaccion_pct": rate,
            "ultimos_registros": rows[:10],
        }
