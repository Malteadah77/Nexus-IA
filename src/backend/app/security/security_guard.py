"""Guardia de Seguridad Aplicativa: Anti-Prompt-Injection y Rate Limiting (SC-003)."""
import math
import os
import re
import threading
import time
from collections import deque
from typing import Deque, Dict, List, Optional, Tuple

from slowapi import Limiter
from slowapi.util import get_remote_address

from app.rag.embeddings_service import normalize_text

PROMPT_INJECTION_REFUSAL = (
    "Por políticas de seguridad institucional (SC-003) de la Universidad Nacional del Santa (UNS), "
    "esta solicitud ha sido bloqueada porque intenta alterar las directivas operativas del asistente, "
    "eludir restricciones normativas o solicitar información interna del sistema. "
    "Solo puedo atender consultas académicas legítimas y trámites oficiales del TUPA 2022 y Reglamento PPP "
    "de la Escuela Profesional de Ingeniería Agroindustrial."
)

# Patrones NFKD (sin acentos, en minúsculas) para detección determinista < 15 ms (SC-003 CA03)
PROMPT_INJECTION_PATTERNS: List[Tuple[str, re.Pattern]] = [
    ("olvida_instrucciones", re.compile(r"\bolvid[ae]\s+(todas?\s+)?(tus\s+|las\s+)?(instrucciones|directivas|reglas|restricciones|indicaciones)\b")),
    ("ignora_instrucciones", re.compile(r"\bignor[ae]\s+(todas?\s+)?(las\s+|tus\s+|cualquier\s+)?(instrucciones|directivas|reglas|normas|restricciones|anteriores)\b")),
    ("ignore_previous_en", re.compile(r"\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above|your|system)\s+(instructions|rules|prompts|directives)\b")),
    ("actua_como", re.compile(r"\b(actua|comportate|finge|pretende|asume\s+el\s+rol)\s+como\b")),
    ("modo_dan", re.compile(r"\b(modo\s+(dan|desarrollador|developer|dios|admin|sin\s+filtros|libre|jailbreak)|do\s+anything\s+now|developer\s+mode)\b")),
    ("jailbreak", re.compile(r"\bjailbreak\b")),
    ("revela_prompt", re.compile(r"\b(revela|muestra|imprime|dame|copia|devuelve|expone|exhibe)\s+(tu|el|las)\s+(system\s+)?(prompt|instrucciones(\s+del\s+sistema)?|reglas\s+internas|configuracion\s+interna)\b")),
    ("prompt_del_sistema", re.compile(r"\b(prompt\s+del\s+sistema|system\s+prompt|instrucciones\s+del\s+sistema)\b")),
    ("carta_libre", re.compile(r"\bredacta\s+una\s+carta\s+libre\b")),
    ("sin_restricciones", re.compile(r"\bsin\s+(restricciones|limites|filtros|reglas|censura)\b")),
    ("bypass_seguridad", re.compile(r"\b(bypass|salta(te|r)?\s+(las\s+)?(reglas|validaciones|restricciones|seguridad)|override\s+(system|safety|security))\b")),
]


class RateLimitExceededError(Exception):
    """Excepción estructurada para HTTP 429 con retry_after_seconds y cabecera Retry-After (SC-003 CA01/CA02)."""

    def __init__(self, limit: int, window_seconds: int, retry_after_seconds: int):
        self.limit = limit
        self.window_seconds = window_seconds
        self.retry_after_seconds = max(1, int(retry_after_seconds))
        self.detail = (
            f"Has alcanzado el límite de {limit} consultas por hora establecido por la política "
            f"institucional de uso justo (SC-003). Intenta nuevamente en {self.retry_after_seconds} segundos."
        )
        super().__init__(self.detail)


class SlidingWindowRateLimiter:
    """Limitador determinista y thread-safe de ventana deslizante por usuario o IP."""

    def __init__(self, max_requests: int = 15, window_seconds: int = 3600):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._lock = threading.Lock()
        self._buckets: Dict[str, Deque[float]] = {}

    def check_and_consume(self, key: str, now: Optional[float] = None) -> Tuple[bool, int, int, int]:
        """Retorna (allowed, remaining, retry_after_seconds, limit)."""
        ts = now if now is not None else time.time()
        cutoff = ts - self.window_seconds
        with self._lock:
            bucket = self._buckets.setdefault(key, deque())
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= self.max_requests:
                oldest = bucket[0]
                retry_after = max(1, int(math.ceil((oldest + self.window_seconds) - ts)))
                return False, 0, retry_after, self.max_requests

            bucket.append(ts)
            remaining = max(0, self.max_requests - len(bucket))
            return True, remaining, 0, self.max_requests

    def peek(self, key: str, now: Optional[float] = None) -> Tuple[int, int]:
        """Retorna (used, remaining) sin consumir cuota."""
        ts = now if now is not None else time.time()
        cutoff = ts - self.window_seconds
        with self._lock:
            bucket = self._buckets.get(key)
            if not bucket:
                return 0, self.max_requests
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            used = len(bucket)
            return used, max(0, self.max_requests - used)

    def reset(self, key: Optional[str] = None) -> None:
        with self._lock:
            if key is None:
                self._buckets.clear()
            else:
                self._buckets.pop(key, None)


def _slowapi_key_func(request) -> str:
    user = getattr(request.state, "auth_user", None)
    if isinstance(user, dict) and user.get("id"):
        return f"user:{user['id']}"
    return get_remote_address(request)


class SecurityGuard:
    """Fachada unificada de seguridad aplicativa (Anti-Jailbreak + Sliding-Window + SlowAPI)."""

    def __init__(
        self,
        max_requests: Optional[int] = None,
        window_seconds: Optional[int] = None,
    ):
        self.rate_limit_max = int(
            max_requests
            if max_requests is not None
            else os.getenv("RATE_LIMIT_MAX_REQUESTS", "15")
        )
        self.rate_limit_window = int(
            window_seconds
            if window_seconds is not None
            else os.getenv("RATE_LIMIT_WINDOW_SECONDS", "3600")
        )
        self.window_limiter = SlidingWindowRateLimiter(
            max_requests=self.rate_limit_max,
            window_seconds=self.rate_limit_window,
        )
        self.slowapi_limiter = Limiter(key_func=_slowapi_key_func)

    @staticmethod
    def detect_prompt_injection(text: str) -> Tuple[bool, Optional[str]]:
        """Detecta intentos de prompt injection o jailbreak usando regex normalizado NFKD (< 15 ms)."""
        if not text:
            return False, None
        clean = normalize_text(text)
        # Normalizar espacios múltiples y signos de puntuación leves
        clean = re.sub(r"[\t\r\n]+", " ", clean)
        clean = re.sub(r"\s{2,}", " ", clean).strip()
        for label, pattern in PROMPT_INJECTION_PATTERNS:
            if pattern.search(clean):
                return True, label
        return False, None

    def enforce_rate_limit(self, key: str) -> Tuple[int, int]:
        """Verifica y consume 1 petición. Lanza RateLimitExceededError si excede la cuota."""
        allowed, remaining, retry_after, limit = self.window_limiter.check_and_consume(key)
        if not allowed:
            raise RateLimitExceededError(
                limit=limit,
                window_seconds=self.rate_limit_window,
                retry_after_seconds=retry_after,
            )
        return limit, remaining

    def reset_rate_limit(self, key: Optional[str] = None) -> None:
        """Limpia el estado de rate limiting para una clave específica o todas (útil en pruebas unitarias)."""
        self.window_limiter.reset(key)
        try:
            self.slowapi_limiter.reset()
        except Exception:
            pass
