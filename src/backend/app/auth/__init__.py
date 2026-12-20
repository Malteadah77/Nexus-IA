"""Módulo de autenticación institucional y control de acceso RBAC (HU01, HU02, HU04, HU05, HU40)."""
from app.auth.auth_service import (
    VALID_ROLES,
    AuthService,
    LoginRequest,
    ProfileUpdateRequest,
    RegisterRequest,
    RoleUpdateRequest,
)

__all__ = [
    "AuthService",
    "RegisterRequest",
    "LoginRequest",
    "ProfileUpdateRequest",
    "RoleUpdateRequest",
    "VALID_ROLES",
]
