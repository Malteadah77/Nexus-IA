"""Servicio de persistencia atómica de valoraciones del chat (HU20)."""
import json
import os
import threading
from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

from app.paths import FEEDBACK_STORE_JSON


class ChatFeedbackRequest(BaseModel):
    message_id: str = Field(..., min_length=1, max_length=64)
    rating: Literal["up", "down"]
    question: Optional[str] = Field(default="", max_length=1000)
    answer_preview: Optional[str] = Field(default="", max_length=400)
    comment: Optional[str] = Field(default="", max_length=500)


class FeedbackService:
    def __init__(self, data_file: str = None):
        self.data_file = str(data_file or FEEDBACK_STORE_JSON)
        self._lock = threading.Lock()
        self.records: List[Dict[str, Any]] = []
        self._load()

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

    def record_feedback(self, req: ChatFeedbackRequest) -> Dict[str, Any]:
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
            return entry

    def get_stats(self) -> Dict[str, Any]:
        with self._lock:
            total = len(self.records)
            up_count = sum(1 for r in self.records if r.get("rating") == "up")
            down_count = sum(1 for r in self.records if r.get("rating") == "down")
            rate = round((up_count / total) * 100, 1) if total > 0 else 100.0
            return {
                "total": total,
                "util": up_count,
                "no_util": down_count,
                "tasa_satisfaccion_pct": rate,
                "ultimos_registros": self.records[:10],
            }
