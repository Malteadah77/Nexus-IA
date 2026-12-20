"""Módulo administrativo para gestión del corpus RAG, trámites, usuarios y analítica (HU04, HU11-14, HU34-36)."""
from app.admin.admin_service import (
    AdminService,
    AdminTramiteStatusUpdateRequest,
    KnowledgeChunkInput,
    KnowledgeIndexRequest,
    extract_text_from_upload,
    semantic_chunk_document,
)

__all__ = [
    "AdminService",
    "AdminTramiteStatusUpdateRequest",
    "KnowledgeChunkInput",
    "KnowledgeIndexRequest",
    "extract_text_from_upload",
    "semantic_chunk_document",
]
