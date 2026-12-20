"""Rutas canónicas del repositorio unificado Nexus IA (ADR-07)."""
from pathlib import Path

APP_DIR = Path(__file__).resolve().parent
BACKEND_DIR = APP_DIR.parent
SRC_DIR = BACKEND_DIR.parent
PROJECT_ROOT = SRC_DIR.parent

FRONTEND_DIR = SRC_DIR / "frontend"
DATA_DIR = PROJECT_ROOT / "data"
DATA_RAW_DIR = DATA_DIR / "raw"
DATA_PROCESSED_DIR = DATA_DIR / "processed"
DATA_RUNTIME_DIR = DATA_DIR / "runtime"

CORPUS_JSON = DATA_PROCESSED_DIR / "corpus_fase1_agroindustrial.json"
TUPA_JSON = DATA_PROCESSED_DIR / "tupa_2022_procedimientos.json"
REGLAMENTO_PPP_JSON = DATA_PROCESSED_DIR / "reglamento_ppp_clean.json"

TRAMITES_STORE_JSON = DATA_RUNTIME_DIR / "tramites_store.json"
FEEDBACK_STORE_JSON = DATA_RUNTIME_DIR / "chat_feedback_store.json"
AUDIT_LOGS_JSON = DATA_RUNTIME_DIR / "audit_logs.json"
CHAT_QUERIES_LOG_JSON = DATA_RUNTIME_DIR / "chat_queries_log.json"
LOCAL_USERS_STORE_JSON = DATA_RUNTIME_DIR / "local_users_store.json"

SQL_DIR = BACKEND_DIR / "sql"
SEED_SQL_PATH = SQL_DIR / "seed_pgvector_chunks.sql"
ENV_FILE = BACKEND_DIR / ".env"
