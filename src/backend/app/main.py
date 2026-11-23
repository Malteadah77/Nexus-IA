"""Punto de entrada FastAPI unificado para Nexus IA (v2.1.0)."""
import json
import os
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from app.paths import CORPUS_JSON, ENV_FILE, FRONTEND_DIR
from app.rag.embeddings_service import EmbeddingsService
from app.rag.feedback_service import ChatFeedbackRequest, FeedbackService
from app.rag.rag_engine import RAGEngine
from app.rag.vector_ingest import run_ingestion
from app.rag.vector_store import VectorStore
from app.tramites.pdf_fut_generator import generate_fut_pdf
from app.tramites.tramites_service import (
    TramiteCreateRequest,
    TramitesService,
    TramiteStatusUpdateRequest,
)

load_dotenv(ENV_FILE)

embedder = EmbeddingsService()
vector_store = VectorStore()
rag_engine = RAGEngine(embedder, vector_store)
tramites_service = TramitesService()
feedback_service = FeedbackService()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if vector_store.count() == 0 and CORPUS_JSON.exists():
        run_ingestion(str(CORPUS_JSON), vector_store=vector_store, embedder=embedder)
    yield


app = FastAPI(
    title="Nexus IA - Motor RAG y Gestión de Trámites (UNS)",
    description=(
        "API REST del asistente conversacional RAG con streaming SSE, memoria conversacional (HU19), "
        "valoración de respuestas (HU20) y gestión de trámites FUT/TUPA 2022 para Ingeniería Agroindustrial."
    ),
    version="2.1.0",
    lifespan=lifespan,
)

_default_origins = [
    "http://localhost:8000",
    "http://127.0.0.1:8000",
    "http://localhost:5500",
    "http://127.0.0.1:5500",
]
_env_origins = [o.strip() for o in os.getenv("CORS_ORIGINS", "").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_env_origins or _default_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)

if FRONTEND_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")


class ChatQueryRequest(BaseModel):
    question: str = Field(
        ...,
        min_length=2,
        examples=["¿Cuántos créditos necesito para iniciar mis prácticas preprofesionales?"],
    )
    history: Optional[List[Dict[str, str]]] = Field(default=None)


class SourceItem(BaseModel):
    chunk_id: Optional[str] = None
    fuente: Optional[str] = None
    identificador_normativo: Optional[str] = None
    titulo: Optional[str] = None
    similarity: Optional[float] = None


class ChatQueryResponse(BaseModel):
    answer: str
    sources: List[SourceItem]
    confidence: float
    is_out_of_domain: bool
    latency_ms: float


class SearchRequest(BaseModel):
    query: str = Field(..., min_length=2)
    threshold: float = Field(default=0.40, ge=0.0, le=1.0)
    limit: int = Field(default=4, ge=1, le=20)


@app.get("/")
def read_root():
    index_file = FRONTEND_DIR / "index.html"
    if index_file.exists():
        return FileResponse(str(index_file), media_type="text/html")
    return {
        "sistema": "Nexus IA Backend API",
        "carrera": "Ingeniería Agroindustrial - UNS",
        "version": "2.1.0",
        "status": "online",
    }


@app.get("/api")
def api_info():
    return {
        "sistema": "Nexus IA Backend API",
        "codigo_proyecto": "PY-AGRO-2026-C5",
        "carrera": "Ingeniería Agroindustrial - UNS",
        "version": "2.1.0",
        "status": "online",
    }


@app.get("/api/health")
def health_check():
    return {
        "status": "healthy",
        "version": "2.1.0",
        "chunks_indexed": vector_store.count(),
        "connected_to_supabase": vector_store.is_connected_to_cloud(),
        "llm_client_available": rag_engine.genai_client is not None,
        "embeddings_model": embedder.active_model,
        "embeddings_dimension": embedder.dimension,
        "tupa_procedures_loaded": len(tramites_service.listar_catalogo()),
    }


@app.post("/api/chat", response_model=ChatQueryResponse)
def chat_endpoint(req: ChatQueryRequest):
    try:
        res = rag_engine.query(req.question, history=req.history)
        return ChatQueryResponse(
            answer=res["answer"],
            sources=[SourceItem(**s) for s in res["sources"]],
            confidence=res["confidence"],
            is_out_of_domain=res["is_out_of_domain"],
            latency_ms=res["latency_ms"],
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/chat/stream")
def chat_stream_endpoint(req: ChatQueryRequest):
    """Endpoint de streaming reactivo (SSE) con soporte de historial conversacional (HU19)."""
    def event_stream():
        try:
            for event in rag_engine.query_stream(req.question, history=req.history):
                yield f"data: {json.dumps(event, ensure_ascii=False)}\n\n"
        except Exception as e:
            err_data = {"type": "error", "message": str(e)}
            yield f"data: {json.dumps(err_data, ensure_ascii=False)}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.post("/api/chat/feedback")
def submit_chat_feedback(req: ChatFeedbackRequest):
    """Registra la valoración útil/no útil (👍/👎) de una respuesta del asistente (HU20)."""
    try:
        saved = feedback_service.record_feedback(req)
        return {"status": "ok", "feedback": saved}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/chat/feedback/stats")
def get_chat_feedback_stats():
    """Retorna métricas consolidadas de satisfacción de respuestas del chatbot (HU20 / EP08)."""
    return feedback_service.get_stats()


@app.post("/api/search")
def search_endpoint(req: SearchRequest):
    try:
        vec = embedder.embed_text(req.query)
        matches = vector_store.search(vec, threshold=req.threshold, limit=req.limit)
        return {"query": req.query, "matches_count": len(matches), "results": matches}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/ingest")
def trigger_ingestion():
    try:
        chunks = run_ingestion(str(CORPUS_JSON), vector_store=vector_store, embedder=embedder)
        return {"status": "success", "chunks_indexed": len(chunks)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/tramites/catalogo")
def get_tramites_catalogo():
    return tramites_service.listar_catalogo()


@app.get("/api/tramites")
def get_tramites_list(codigo: Optional[str] = None):
    return tramites_service.listar_tramites(codigo)


@app.post("/api/tramites/crear")
def create_tramite(req: TramiteCreateRequest):
    try:
        return tramites_service.crear_tramite(req)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/tramites/{expediente_id}")
def get_tramite_detail(expediente_id: str):
    t = tramites_service.obtener_tramite(expediente_id)
    if not t:
        raise HTTPException(status_code=404, detail="Expediente no encontrado")
    return t


@app.patch("/api/tramites/{expediente_id}/estado")
def update_tramite_status(expediente_id: str, req: TramiteStatusUpdateRequest):
    updated = tramites_service.actualizar_estado(
        expediente_id, req.nuevo_estado, req.observacion, req.autor
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Expediente no encontrado")
    return updated


@app.post("/api/tramites/fut-pdf")
def generate_custom_fut_pdf(payload: Dict[str, Any]):
    try:
        pdf_bytes = generate_fut_pdf(payload)
        filename = f"FUT_{payload.get('expediente_id', 'SOLICITUD')}.pdf"
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f"attachment; filename={filename}"},
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error generando PDF: {str(e)}")


@app.get("/api/tramites/{expediente_id}/pdf")
def download_expediente_pdf(expediente_id: str):
    pdf_bytes = tramites_service.generar_pdf_tramite(expediente_id)
    if not pdf_bytes:
        raise HTTPException(status_code=404, detail="Expediente no encontrado")
    filename = f"FUT_{expediente_id}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )
