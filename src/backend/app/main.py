"""Punto de entrada FastAPI unificado para Nexus IA (v3.0.0 — Unidad III: Sprints 4 y 5)."""
import json
import os
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from slowapi.errors import RateLimitExceeded

from app.admin.admin_service import (
    AdminService,
    AdminTramiteStatusUpdateRequest,
    KnowledgeIndexRequest,
    extract_text_from_upload,
    semantic_chunk_document,
)
from app.auth.auth_service import (
    AuthService,
    LoginRequest,
    ProfileUpdateRequest,
    RegisterRequest,
    RoleUpdateRequest,
)
from app.paths import CORPUS_JSON, ENV_FILE, FRONTEND_DIR
from app.rag.embeddings_service import EmbeddingsService
from app.rag.feedback_service import ChatFeedbackRequest, FeedbackService
from app.rag.rag_engine import RAGEngine
from app.rag.vector_ingest import run_ingestion
from app.rag.vector_store import VectorStore
from app.security.audit_service import AuditService
from app.security.security_guard import RateLimitExceededError, SecurityGuard
from app.tramites.pdf_fut_generator import generate_fut_pdf
from app.tramites.tramites_service import (
    TramiteCreateRequest,
    TramitesService,
    TramiteStatusUpdateRequest,
    validate_ppp_business_rules,
)

load_dotenv(ENV_FILE)

# Instancias de servicios núcleo Nexus IA v3.0.0
embedder = EmbeddingsService()
vector_store = VectorStore()
rag_engine = RAGEngine(embedder, vector_store)
tramites_service = TramitesService()
feedback_service = FeedbackService()
audit_service = AuditService()
security_guard = SecurityGuard()
auth_service = AuthService(audit_service=audit_service)
admin_service = AdminService(
    vector_store=vector_store,
    embedder=embedder,
    tramites_service=tramites_service,
    feedback_service=feedback_service,
    audit_service=audit_service,
    auth_service=auth_service,
)

# Dependencias reutilizables de autenticación y RBAC (HU01, HU02, HU04, HU40)
get_current_user = auth_service.build_get_current_user_dep()
get_optional_user = auth_service.build_get_optional_user_dep()
require_admin = auth_service.build_require_roles_dep("admin")
require_staff = auth_service.build_require_roles_dep("admin", "docente_tutor")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if vector_store.count() == 0 and CORPUS_JSON.exists():
        run_ingestion(str(CORPUS_JSON), vector_store=vector_store, embedder=embedder)
    yield


app = FastAPI(
    title="Nexus IA - Plataforma Institucional RAG y Trámites (UNS)",
    description=(
        "API REST v3.0.0 del asistente conversacional RAG con seguridad SC-003 (rate limiting 15/h y "
        "anti-prompt-injection), autenticación @uns.edu.pe + RBAC (Estudiante, Docente Tutor, Admin), "
        "bloqueo normativo SC-002 (140 créditos PPP), panel administrativo y analítica para "
        "Ingeniería Agroindustrial (UNS)."
    ),
    version="3.0.0",
    lifespan=lifespan,
)

# Integración SlowAPI + manejadores HTTP 429 estructurados (SC-003 CA01/CA02)
app.state.limiter = security_guard.slowapi_limiter


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("X-Forwarded-For", "").strip()
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


@app.exception_handler(RateLimitExceededError)
async def custom_rate_limit_handler(request: Request, exc: RateLimitExceededError):
    return JSONResponse(
        status_code=429,
        content={
            "detail": exc.detail,
            "retry_after_seconds": exc.retry_after_seconds,
            "limit": exc.limit,
            "remaining": 0,
        },
        headers={"Retry-After": str(exc.retry_after_seconds)},
    )


@app.exception_handler(RateLimitExceeded)
async def slowapi_rate_limit_handler(request: Request, exc: RateLimitExceeded):
    retry_after = security_guard.rate_limit_window
    user = getattr(request.state, "auth_user", None) or {}
    audit_service.log_event(
        event_type="rate_limit_exceeded",
        endpoint=request.url.path,
        detail=f"Límite SlowAPI excedido ({exc.detail}).",
        user_id=user.get("id"),
        email=user.get("email", ""),
        ip_address=_client_ip(request),
    )
    return JSONResponse(
        status_code=429,
        content={
            "detail": (
                f"Has alcanzado el límite de {security_guard.rate_limit_max} consultas por hora "
                f"establecido por la política institucional (SC-003)."
            ),
            "retry_after_seconds": retry_after,
            "limit": security_guard.rate_limit_max,
            "remaining": 0,
        },
        headers={"Retry-After": str(retry_after)},
    )


# Middleware de cabeceras de seguridad HTTP (HU40 / OWASP)
@app.middleware("http")
async def security_headers_middleware(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


# Configuración CORS flexible (soporta CORS_ORIGINS="*" o lista separada por comas)
_default_origins = [
    "http://localhost:8000",
    "http://127.0.0.1:8000",
    "http://localhost:5500",
    "http://127.0.0.1:5500",
    "http://localhost:3000",
]
_cors_env = os.getenv("CORS_ORIGINS", "").strip()
if _cors_env == "*":
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization"],
    )
else:
    _env_origins = [o.strip() for o in _cors_env.split(",") if o.strip()]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=_env_origins or _default_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization"],
    )

if FRONTEND_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")


# =============================================================================
# Modelos Pydantic de Chat y Búsqueda
# =============================================================================
class ChatQueryRequest(BaseModel):
    question: str = Field(
        ...,
        min_length=2,
        examples=["¿Cuántos créditos necesito para iniciar mis prácticas preprofesionales?"],
    )
    history: Optional[List[Dict[str, str]]] = Field(default=None)
    tutor_mode: bool = Field(default=False)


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
    prompt_injection_blocked: bool = False
    tutor_mode_active: bool = False


class SearchRequest(BaseModel):
    query: str = Field(..., min_length=2)
    threshold: float = Field(default=0.40, ge=0.0, le=1.0)
    limit: int = Field(default=4, ge=1, le=20)


def _enforce_chat_rate_limit(request: Request, current_user: Optional[Dict[str, Any]]) -> tuple[int, int]:
    """Aplica el rate limiting por usuario (o IP si anónimo) y audita eventos 429 (SC-003)."""
    ip = _client_ip(request)
    rl_key = f"user:{current_user['id']}" if current_user else f"ip:{ip}"
    try:
        return security_guard.enforce_rate_limit(rl_key)
    except RateLimitExceededError as exc:
        audit_service.log_event(
            event_type="rate_limit_exceeded",
            endpoint=request.url.path,
            detail=(
                f"Cuota excedida ({exc.limit} consultas/{security_guard.rate_limit_window}s) "
                f"para clave '{rl_key}'. Reintentar en {exc.retry_after_seconds}s."
            ),
            user_id=current_user.get("id") if current_user else None,
            email=current_user.get("email", "") if current_user else "",
            ip_address=ip,
        )
        raise


# =============================================================================
# Endpoints de Salud e Información General
# =============================================================================
@app.get("/")
def read_root():
    index_file = FRONTEND_DIR / "index.html"
    if index_file.exists():
        return FileResponse(str(index_file), media_type="text/html")
    return {
        "sistema": "Nexus IA Backend API",
        "carrera": "Ingeniería Agroindustrial - UNS",
        "version": "3.0.0",
        "status": "online",
    }


@app.get("/api")
def api_info():
    return {
        "sistema": "Nexus IA Backend API",
        "codigo_proyecto": "PY-AGRO-2026-C5",
        "carrera": "Ingeniería Agroindustrial - UNS",
        "version": "3.0.0",
        "status": "online",
    }


@app.get("/api/health")
def health_check():
    return {
        "status": "healthy",
        "version": "3.0.0",
        "auth_enabled": True,
        "rate_limit": f"{security_guard.rate_limit_max}/hour",
        "chunks_indexed": vector_store.count(),
        "connected_to_supabase": vector_store.is_connected_to_cloud(),
        "llm_client_available": rag_engine.genai_client is not None,
        "embeddings_model": embedder.active_model,
        "embeddings_dimension": embedder.dimension,
        "tupa_procedures_loaded": len(tramites_service.listar_catalogo()),
    }


# =============================================================================
# Endpoints de Autenticación y Perfil Institucional (HU01, HU02, HU05, HU40)
# =============================================================================
@app.post("/api/auth/register")
def auth_register(req: RegisterRequest, request: Request):
    return auth_service.register(req, ip_address=_client_ip(request))


@app.post("/api/auth/login")
def auth_login(req: LoginRequest, request: Request):
    return auth_service.login(req, ip_address=_client_ip(request))


@app.get("/api/auth/me")
def auth_me(current_user: Dict[str, Any] = Depends(get_current_user)):
    return {"user": current_user}


@app.put("/api/auth/profile")
def auth_update_profile(
    req: ProfileUpdateRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    updated = auth_service.update_profile(current_user["id"], req)
    return {"user": updated}


# =============================================================================
# Endpoints de Chat RAG, Streaming SSE, Feedback y Búsqueda (HU19-21, SC-003)
# =============================================================================
@app.post("/api/chat", response_model=ChatQueryResponse)
def chat_endpoint(
    req: ChatQueryRequest,
    request: Request,
    response: Response,
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_user),
):
    limit, remaining = _enforce_chat_rate_limit(request, current_user)
    response.headers["X-RateLimit-Limit"] = str(limit)
    response.headers["X-RateLimit-Remaining"] = str(remaining)

    user_role = current_user.get("rol", "estudiante") if current_user else "estudiante"
    user_id = current_user.get("id") if current_user else None
    user_email = current_user.get("email", "") if current_user else ""
    ip = _client_ip(request)

    try:
        res = rag_engine.query(
            req.question,
            history=req.history,
            user_role=user_role,
            tutor_mode=req.tutor_mode,
        )
        if res.get("prompt_injection_blocked"):
            audit_service.log_event(
                event_type="prompt_injection_blocked",
                endpoint="/api/chat",
                detail=(
                    f"Intento de prompt injection bloqueado (regla='{res.get('blocked_pattern', '')}'): "
                    f"'{req.question[:180]}'"
                ),
                user_id=user_id,
                email=user_email,
                ip_address=ip,
            )

        audit_service.log_chat_query(
            question=req.question,
            user_id=user_id,
            user_email=user_email,
            rol=user_role,
            is_out_of_domain=res.get("is_out_of_domain", False),
            confidence=res.get("confidence", 0.0),
            latency_ms=res.get("latency_ms", 0.0),
        )

        return ChatQueryResponse(
            answer=res["answer"],
            sources=[SourceItem(**s) for s in res["sources"]],
            confidence=res["confidence"],
            is_out_of_domain=res["is_out_of_domain"],
            latency_ms=res["latency_ms"],
            prompt_injection_blocked=bool(res.get("prompt_injection_blocked", False)),
            tutor_mode_active=bool(res.get("tutor_mode_active", False)),
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/chat/stream")
def chat_stream_endpoint(
    req: ChatQueryRequest,
    request: Request,
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_user),
):
    """Endpoint de streaming reactivo (SSE) con rate limiting SC-003, HU19 y Modo Docente Tutor HU21."""
    limit, remaining = _enforce_chat_rate_limit(request, current_user)
    user_role = current_user.get("rol", "estudiante") if current_user else "estudiante"
    user_id = current_user.get("id") if current_user else None
    user_email = current_user.get("email", "") if current_user else ""
    ip = _client_ip(request)

    def event_stream():
        final_meta: Dict[str, Any] = {}
        try:
            for event in rag_engine.query_stream(
                req.question,
                history=req.history,
                user_role=user_role,
                tutor_mode=req.tutor_mode,
            ):
                if event.get("type") == "done":
                    final_meta = event
                yield f"data: {json.dumps(event, ensure_ascii=False)}\n\n"

            if final_meta.get("prompt_injection_blocked"):
                audit_service.log_event(
                    event_type="prompt_injection_blocked",
                    endpoint="/api/chat/stream",
                    detail=(
                        f"Intento de prompt injection bloqueado en stream "
                        f"(regla='{final_meta.get('blocked_pattern', '')}'): '{req.question[:180]}'"
                    ),
                    user_id=user_id,
                    email=user_email,
                    ip_address=ip,
                )

            audit_service.log_chat_query(
                question=req.question,
                user_id=user_id,
                user_email=user_email,
                rol=user_role,
                is_out_of_domain=bool(final_meta.get("is_out_of_domain", False)),
                confidence=float(final_meta.get("confidence", 0.0)),
                latency_ms=float(final_meta.get("latency_ms", 0.0)),
            )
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
            "X-RateLimit-Limit": str(limit),
            "X-RateLimit-Remaining": str(remaining),
        },
    )


@app.post("/api/chat/feedback")
def submit_chat_feedback(
    req: ChatFeedbackRequest,
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_user),
):
    """Registra la valoración útil/no útil (👍/👎) de una respuesta del asistente (HU20)."""
    try:
        saved = feedback_service.record_feedback(
            req, user_id=current_user.get("id") if current_user else None
        )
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
def trigger_ingestion(admin_user: Dict[str, Any] = Depends(require_admin)):
    try:
        chunks = run_ingestion(str(CORPUS_JSON), vector_store=vector_store, embedder=embedder)
        audit_service.log_event(
            event_type="corpus_ingested",
            endpoint="/api/ingest",
            detail=f"Reingesta completa del corpus oficial ({len(chunks)} chunks).",
            user_id=admin_user.get("id"),
            email=admin_user.get("email", ""),
        )
        return {"status": "success", "chunks_indexed": len(chunks)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# =============================================================================
# Endpoints de Trámites FUT / TUPA 2022 y Bloqueo SC-002 (HU30-34, HU40)
# =============================================================================
@app.get("/api/tramites/catalogo")
def get_tramites_catalogo():
    return tramites_service.listar_catalogo()


@app.get("/api/tramites")
def get_tramites_list(
    codigo: Optional[str] = None,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    if current_user.get("rol") in ("admin", "docente_tutor"):
        return tramites_service.listar_tramites(codigo_estudiante=codigo)
    # HU40: Estudiante solo accede a sus propios expedientes
    return tramites_service.listar_tramites(
        codigo_estudiante=current_user.get("codigo_estudiante"),
        user_id=current_user.get("id"),
        user_email=current_user.get("email"),
    )


@app.post("/api/tramites/crear")
def create_tramite(
    req: TramiteCreateRequest,
    request: Request,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    # Completar créditos desde el perfil institucional autenticado si el request no los envió
    if req.creditos_aprobados is None and current_user.get("creditos_aprobados") is not None:
        req = req.model_copy(update={"creditos_aprobados": int(current_user["creditos_aprobados"])})

    try:
        created = tramites_service.crear_tramite(
            req,
            user_id=current_user.get("id"),
            strict_ppp_validation=True,
        )
        audit_service.log_event(
            event_type="tramite_created",
            endpoint="/api/tramites/crear",
            detail=(
                f"Expediente {created['expediente_id']} creado (TUPA N.° {req.numero_tupa}, "
                f"créditos={req.creditos_aprobados})."
            ),
            user_id=current_user.get("id"),
            email=current_user.get("email", ""),
            ip_address=_client_ip(request),
        )
        return created
    except ValueError as e:
        audit_service.log_event(
            event_type="ppp_validation_blocked" if req.numero_tupa == 18 else "tramite_validation_error",
            endpoint="/api/tramites/crear",
            detail=str(e),
            user_id=current_user.get("id"),
            email=current_user.get("email", ""),
            ip_address=_client_ip(request),
        )
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/tramites/{expediente_id}")
def get_tramite_detail(
    expediente_id: str,
    request: Request,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    t = tramites_service.obtener_tramite(expediente_id)
    if not t:
        raise HTTPException(status_code=404, detail="Expediente no encontrado")
    if not tramites_service.user_can_access_tramite(t, current_user):
        audit_service.log_event(
            event_type="role_denied",
            endpoint=request.url.path,
            detail=f"Intento de acceso no autorizado al expediente {expediente_id}.",
            user_id=current_user.get("id"),
            email=current_user.get("email", ""),
            ip_address=_client_ip(request),
        )
        raise HTTPException(status_code=403, detail="No tienes permisos para ver este expediente.")
    return t


@app.patch("/api/tramites/{expediente_id}/estado")
def update_tramite_status(
    expediente_id: str,
    req: TramiteStatusUpdateRequest,
    request: Request,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    existing = tramites_service.obtener_tramite(expediente_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Expediente no encontrado")

    role = current_user.get("rol", "estudiante")
    if role == "estudiante":
        if not tramites_service.user_can_access_tramite(existing, current_user):
            raise HTTPException(status_code=403, detail="No puedes modificar expedientes de otros estudiantes.")
        if not (existing.get("estado_actual") == "BORRADOR" and req.nuevo_estado == "ENVIADO_MESA_PARTES"):
            audit_service.log_event(
                event_type="role_denied",
                endpoint=request.url.path,
                detail=(
                    f"Estudiante intentó cambiar expediente {expediente_id} a {req.nuevo_estado}."
                ),
                user_id=current_user.get("id"),
                email=current_user.get("email", ""),
                ip_address=_client_ip(request),
            )
            raise HTTPException(
                status_code=403,
                detail="Solo la Dirección de Escuela o Comisión Académica puede evaluar o aprobar expedientes.",
            )

    autor = req.autor or f"{current_user.get('nombres', '')} {current_user.get('apellidos', '')}".strip()
    updated = tramites_service.actualizar_estado(
        expediente_id, req.nuevo_estado, req.observacion or "", autor
    )
    audit_service.log_event(
        event_type="status_updated",
        endpoint=request.url.path,
        detail=f"Expediente {expediente_id} -> {req.nuevo_estado}: {req.observacion}",
        user_id=current_user.get("id"),
        email=current_user.get("email", ""),
        ip_address=_client_ip(request),
    )
    return updated


@app.post("/api/tramites/fut-pdf")
def generate_custom_fut_pdf(
    payload: Dict[str, Any],
    request: Request,
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_user),
):
    num_tupa = payload.get("numero_tupa") or payload.get("tupa_procedimiento_num")
    if num_tupa is not None and int(num_tupa) == 18:
        creditos = payload.get("creditos_aprobados")
        if creditos is None:
            creditos = payload.get("creditos_declarados")
        if creditos is None and current_user is not None:
            creditos = current_user.get("creditos_aprobados")
        try:
            validate_ppp_business_rules(
                numero_tupa=18,
                creditos_aprobados=creditos,
                empresa_receptora=payload.get("empresa_receptora"),
                representante_empresa=payload.get("representante_empresa"),
                ruc_empresa=payload.get("ruc_empresa"),
                require_ruc_and_empresa=False,
            )
        except ValueError as e:
            audit_service.log_event(
                event_type="ppp_validation_blocked",
                endpoint="/api/tramites/fut-pdf",
                detail=str(e),
                user_id=current_user.get("id") if current_user else None,
                email=current_user.get("email", "") if current_user else "",
                ip_address=_client_ip(request),
            )
            raise HTTPException(status_code=400, detail=str(e))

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
def download_expediente_pdf(
    expediente_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    t = tramites_service.obtener_tramite(expediente_id)
    if not t:
        raise HTTPException(status_code=404, detail="Expediente no encontrado")
    if not tramites_service.user_can_access_tramite(t, current_user):
        raise HTTPException(status_code=403, detail="No tienes permisos para descargar este expediente.")
    pdf_bytes = tramites_service.generar_pdf_tramite(expediente_id)
    filename = f"FUT_{expediente_id}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


# =============================================================================
# Endpoints del Panel de Administración (HU04, HU11-14, HU34-36, SC-003)
# =============================================================================
@app.get("/api/admin/knowledge/status")
def admin_knowledge_status(admin_user: Dict[str, Any] = Depends(require_admin)):
    return admin_service.get_knowledge_status()


@app.post("/api/admin/knowledge/preview")
async def admin_knowledge_preview(
    file: Optional[UploadFile] = File(default=None),
    raw_text: Optional[str] = Form(default=None),
    fuente: str = Form(default="Documento Normativo UNS"),
    tipo_documento: str = Form(default="Reglamento / Directiva"),
    carrera: str = Form(default="Ingeniería Agroindustrial"),
    chunk_size: int = Form(default=900),
    admin_user: Dict[str, Any] = Depends(require_admin),
):
    extracted = ""
    filename = "texto_directo.txt"
    if file is not None:
        raw_bytes = await file.read()
        if not raw_bytes:
            raise HTTPException(status_code=400, detail="El archivo cargado está vacío.")
        filename = file.filename or "documento.txt"
        try:
            extracted = extract_text_from_upload(raw_bytes, filename)
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"No se pudo procesar el archivo '{filename}': {exc}")
    elif raw_text and raw_text.strip():
        extracted = raw_text.strip()
    else:
        raise HTTPException(
            status_code=400,
            detail="Debes adjuntar un archivo (PDF/TXT/MD) o ingresar texto en 'raw_text'.",
        )

    if len(extracted) < 15:
        raise HTTPException(
            status_code=400,
            detail="El contenido extraído es demasiado corto para generar chunks normativos.",
        )

    chunks = semantic_chunk_document(
        text=extracted,
        fuente=fuente,
        tipo_documento=tipo_documento,
        carrera=carrera,
        chunk_size=chunk_size,
    )
    return {
        "filename": filename,
        "fuente": fuente,
        "tipo_documento": tipo_documento,
        "total_chars": len(extracted),
        "chunks_count": len(chunks),
        "chunks": chunks,
    }


@app.post("/api/admin/knowledge/index")
def admin_knowledge_index(
    req: KnowledgeIndexRequest,
    request: Request,
    admin_user: Dict[str, Any] = Depends(require_admin),
):
    return admin_service.index_chunks(req, admin_user=admin_user, ip_address=_client_ip(request))


@app.get("/api/admin/tramites")
def admin_list_tramites(
    estado: Optional[str] = None,
    numero_tupa: Optional[int] = None,
    search: Optional[str] = None,
    q: Optional[str] = None,
    admin_user: Dict[str, Any] = Depends(require_admin),
):
    return admin_service.list_all_tramites(
        estado=estado,
        numero_tupa=numero_tupa,
        search=search or q,
    )


@app.patch("/api/admin/tramites/{expediente_id}/estado")
def admin_update_tramite_status(
    expediente_id: str,
    req: AdminTramiteStatusUpdateRequest,
    request: Request,
    admin_user: Dict[str, Any] = Depends(require_admin),
):
    updated = admin_service.update_tramite_status(
        expediente_id=expediente_id,
        req=req,
        admin_user=admin_user,
        ip_address=_client_ip(request),
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Expediente no encontrado")
    return updated


@app.get("/api/admin/analytics")
def admin_analytics(admin_user: Dict[str, Any] = Depends(require_admin)):
    return admin_service.get_analytics()


@app.get("/api/admin/users")
def admin_list_users(admin_user: Dict[str, Any] = Depends(require_admin)):
    users = auth_service.list_users()
    return {"users": users, "total": len(users)}


@app.patch("/api/admin/users/{user_id}/role")
def admin_update_user_role(
    user_id: str,
    req: RoleUpdateRequest,
    request: Request,
    admin_user: Dict[str, Any] = Depends(require_admin),
):
    try:
        updated = auth_service.update_user_role(user_id, req.rol)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    if not updated:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")

    audit_service.log_event(
        event_type="role_updated",
        endpoint=f"/api/admin/users/{user_id}/role",
        detail=f"Rol del usuario {updated['email']} actualizado a '{req.rol}'.",
        user_id=admin_user.get("id"),
        email=admin_user.get("email", ""),
        ip_address=_client_ip(request),
    )
    return {"user": updated}
