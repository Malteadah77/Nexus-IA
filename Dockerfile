# Dockerfile de Producción — Nexus IA v3.0.0 (PY-AGRO-2026-C5)
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# Dependencias del sistema mínimas para ReportLab / PyMuPDF
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY src/backend/requirements.txt /app/src/backend/requirements.txt
RUN pip install --upgrade pip && pip install -r /app/src/backend/requirements.txt

COPY src/ /app/src/
COPY data/processed/ /app/data/processed/
RUN mkdir -p /app/data/runtime

WORKDIR /app/src/backend

EXPOSE 8000

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
