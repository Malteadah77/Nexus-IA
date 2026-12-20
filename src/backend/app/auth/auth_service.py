"""Servicio de autenticación institucional UNS (@uns.edu.pe) y RBAC dual (Supabase Auth + Fallback Local HMAC-SHA256)."""
import base64
import hashlib
import hmac
import json
import logging
import os
import re
import secrets
import threading
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Callable, Dict, List, Optional

from fastapi import Depends, HTTPException, Request, status
from pydantic import BaseModel, Field, field_validator

from app.paths import LOCAL_USERS_STORE_JSON
from app.security.audit_service import AuditService

logger = logging.getLogger("nexus.auth")
if not logger.handlers:
    _handler = logging.StreamHandler()
    _handler.setFormatter(logging.Formatter("[%(levelname)s] [%(name)s] %(message)s"))
    logger.addHandler(_handler)
    logger.setLevel(logging.INFO)

VALID_ROLES = {"estudiante", "docente_tutor", "admin"}
UNS_EMAIL_REGEX = re.compile(r"^[A-Za-z0-9._%+-]+@uns\.edu\.pe$", re.IGNORECASE)
CODIGO_REGEX = re.compile(r"^\d{10}$")
DNI_REGEX = re.compile(r"^\d{8}$")

TOKEN_TTL_SECONDS = 60 * 60 * 24  # 24 horas


class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=12, max_length=255)
    password: str = Field(..., min_length=8, max_length=128)
    nombres: str = Field(..., min_length=2, max_length=150)
    apellidos: str = Field(..., min_length=2, max_length=150)
    codigo_estudiante: str = Field(..., min_length=10, max_length=10)
    dni: str = Field(..., min_length=8, max_length=8)
    telefono: Optional[str] = Field(default="", max_length=30)
    ciclo: Optional[str] = Field(default="VIII Ciclo", max_length=40)
    creditos_aprobados: int = Field(default=145, ge=0, le=260)

    @field_validator("email")
    @classmethod
    def validate_uns_email(cls, v: str) -> str:
        clean = v.strip().lower()
        if not UNS_EMAIL_REGEX.match(clean):
            raise ValueError("Solo se permiten correos institucionales de la UNS (@uns.edu.pe).")
        return clean

    @field_validator("codigo_estudiante")
    @classmethod
    def validate_codigo(cls, v: str) -> str:
        clean = v.strip()
        if not CODIGO_REGEX.match(clean):
            raise ValueError("El código de estudiante debe tener exactamente 10 dígitos numéricos.")
        return clean

    @field_validator("dni")
    @classmethod
    def validate_dni(cls, v: str) -> str:
        clean = v.strip()
        if not DNI_REGEX.match(clean):
            raise ValueError("El DNI debe tener exactamente 8 dígitos numéricos.")
        return clean


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)


class ProfileUpdateRequest(BaseModel):
    nombres: Optional[str] = Field(default=None, min_length=2, max_length=150)
    apellidos: Optional[str] = Field(default=None, min_length=2, max_length=150)
    codigo_estudiante: Optional[str] = Field(default=None, min_length=10, max_length=10)
    dni: Optional[str] = Field(default=None, min_length=8, max_length=8)
    telefono: Optional[str] = Field(default=None, max_length=30)
    ciclo: Optional[str] = Field(default=None, max_length=40)
    creditos_aprobados: Optional[int] = Field(default=None, ge=0, le=260)

    @field_validator("codigo_estudiante")
    @classmethod
    def validate_opt_codigo(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        clean = v.strip()
        if not CODIGO_REGEX.match(clean):
            raise ValueError("El código de estudiante debe tener exactamente 10 dígitos numéricos.")
        return clean

    @field_validator("dni")
    @classmethod
    def validate_opt_dni(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        clean = v.strip()
        if not DNI_REGEX.match(clean):
            raise ValueError("El DNI debe tener exactamente 8 dígitos numéricos.")
        return clean


class RoleUpdateRequest(BaseModel):
    rol: str = Field(..., pattern="^(estudiante|docente_tutor|admin)$")


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def _hash_password(password: str, salt: Optional[str] = None) -> str:
    salt_hex = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), 120_000)
    return f"pbkdf2_sha256${salt_hex}${dk.hex()}"


def _verify_password(password: str, stored_hash: str) -> bool:
    if not stored_hash or "$" not in stored_hash:
        return False
    parts = stored_hash.split("$")
    if len(parts) != 3 or parts[0] != "pbkdf2_sha256":
        return False
    _, salt_hex, expected_hex = parts
    candidate = _hash_password(password, salt=salt_hex).split("$")[2]
    return hmac.compare_digest(candidate, expected_hex)


def _public_user_dict(raw: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": str(raw.get("id", "")),
        "email": raw.get("email", ""),
        "nombres": raw.get("nombres", ""),
        "apellidos": raw.get("apellidos", ""),
        "codigo_estudiante": raw.get("codigo_estudiante", ""),
        "dni": raw.get("dni", ""),
        "telefono": raw.get("telefono", ""),
        "ciclo": raw.get("ciclo", "VIII Ciclo"),
        "creditos_aprobados": int(raw.get("creditos_aprobados", 145)),
        "rol": raw.get("rol", "estudiante"),
        "created_at": raw.get("created_at", ""),
        "updated_at": raw.get("updated_at", ""),
    }


class AuthService:
    """Gestiona registro, login, perfiles, tokens HMAC/Supabase y RBAC para Nexus IA v3.0."""

    def __init__(
        self,
        local_store_file: str = None,
        secret_key: str = None,
        supabase_url: str = None,
        supabase_key: str = None,
        audit_service: Optional[AuditService] = None,
        enable_cloud: bool = True,
    ):
        self.local_store_file = str(local_store_file or LOCAL_USERS_STORE_JSON)
        self.secret_key = (
            secret_key
            or os.getenv("APP_SECRET_KEY", "").strip()
            or "nexus-ia-uns-v3-hmac-secret-2026"
        )
        self.audit_service = audit_service
        self._lock = threading.Lock()
        self.users_by_email: Dict[str, Dict[str, Any]] = {}
        self.supabase = None
        self.supabase_admin = None

        if enable_cloud:
            url = (supabase_url or os.getenv("SUPABASE_URL", "")).strip()
            anon_key = (supabase_key or os.getenv("SUPABASE_KEY", "")).strip()
            service_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
            if url and (service_key or anon_key):
                try:
                    from supabase import create_client
                    self.supabase = create_client(url, anon_key or service_key)
                    if service_key:
                        self.supabase_admin = create_client(url, service_key)
                    else:
                        self.supabase_admin = self.supabase
                except Exception as exc:
                    logger.warning(f"AuthService: cliente Supabase no disponible ({exc}). Usando modo local.")
                    self.supabase = None
                    self.supabase_admin = None

        self._load_or_seed()

    def _default_demo_users(self) -> List[Dict[str, Any]]:
        now_iso = datetime.now(timezone.utc).isoformat()
        specs = [
            {
                "email": "estudiante@uns.edu.pe",
                "password": "NexusUNS2026!",
                "rol": "estudiante",
                "nombres": "Kenneth Alessandro",
                "apellidos": "Murriel Zarzosa",
                "codigo_estudiante": "0202314040",
                "dni": "76843958",
                "telefono": "943-456789",
                "ciclo": "VIII Ciclo",
                "creditos_aprobados": 145,
            },
            {
                "email": "tutor@uns.edu.pe",
                "password": "NexusUNS2026!",
                "rol": "docente_tutor",
                "nombres": "Dra. María Elena",
                "apellidos": "Campos Paredes",
                "codigo_estudiante": "0000102030",
                "dni": "32904512",
                "telefono": "943-102030",
                "ciclo": "Docente Tutor",
                "creditos_aprobados": 200,
            },
            {
                "email": "admin@uns.edu.pe",
                "password": "NexusUNS2026!",
                "rol": "admin",
                "nombres": "Ing. Carlos Alberto",
                "apellidos": "Vega Mendoza",
                "codigo_estudiante": "0000000001",
                "dni": "32801122",
                "telefono": "943-000001",
                "ciclo": "Dirección de Escuela",
                "creditos_aprobados": 200,
            },
        ]
        seeded = []
        for s in specs:
            seeded.append({
                "id": str(uuid.uuid5(uuid.NAMESPACE_DNS, f"nexus.uns.{s['email']}")),
                "email": s["email"],
                "password_hash": _hash_password(s["password"]),
                "nombres": s["nombres"],
                "apellidos": s["apellidos"],
                "codigo_estudiante": s["codigo_estudiante"],
                "dni": s["dni"],
                "telefono": s["telefono"],
                "ciclo": s["ciclo"],
                "creditos_aprobados": s["creditos_aprobados"],
                "rol": s["rol"],
                "created_at": now_iso,
                "updated_at": now_iso,
            })
        return seeded

    def _load_or_seed(self) -> None:
        loaded = False
        if os.path.exists(self.local_store_file):
            try:
                with open(self.local_store_file, "r", encoding="utf-8") as f:
                    data = json.load(f)
                if isinstance(data, list):
                    for item in data:
                        email = (item.get("email") or "").strip().lower()
                        if email:
                            self.users_by_email[email] = item
                    loaded = True
            except Exception:
                self.users_by_email = {}

        # Asegurar que las 3 cuentas demo institucionales siempre existan en el almacén local
        changed = not loaded
        for demo in self._default_demo_users():
            if demo["email"] not in self.users_by_email:
                self.users_by_email[demo["email"]] = demo
                changed = True

        if changed:
            self._save_local()

    def _save_local(self) -> None:
        os.makedirs(os.path.dirname(self.local_store_file), exist_ok=True)
        temp_file = f"{self.local_store_file}.tmp"
        payload = list(self.users_by_email.values())
        with open(temp_file, "w", encoding="utf-8") as f:
            json.dump(payload, f, indent=2, ensure_ascii=False)
            f.flush()
            os.fsync(f.fileno())
        os.replace(temp_file, self.local_store_file)

    def _issue_local_token(self, user: Dict[str, Any]) -> str:
        header = {"alg": "HS256", "typ": "NEXUS_LOCAL"}
        now = int(time.time())
        payload = {
            "sub": str(user["id"]),
            "email": user["email"],
            "rol": user["rol"],
            "iat": now,
            "exp": now + TOKEN_TTL_SECONDS,
        }
        h_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
        p_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
        signing_input = f"{h_b64}.{p_b64}".encode("ascii")
        sig = hmac.new(self.secret_key.encode("utf-8"), signing_input, hashlib.sha256).digest()
        return f"{h_b64}.{p_b64}.{_b64url_encode(sig)}"

    def _verify_local_token(self, token: str) -> Optional[Dict[str, Any]]:
        try:
            parts = token.split(".")
            if len(parts) != 3:
                return None
            h_b64, p_b64, s_b64 = parts
            header = json.loads(_b64url_decode(h_b64).decode("utf-8"))
            if header.get("typ") != "NEXUS_LOCAL" or header.get("alg") != "HS256":
                return None
            signing_input = f"{h_b64}.{p_b64}".encode("ascii")
            expected_sig = hmac.new(
                self.secret_key.encode("utf-8"), signing_input, hashlib.sha256
            ).digest()
            actual_sig = _b64url_decode(s_b64)
            if not hmac.compare_digest(expected_sig, actual_sig):
                return None
            payload = json.loads(_b64url_decode(p_b64).decode("utf-8"))
            if int(payload.get("exp", 0)) < int(time.time()):
                return None
            return payload
        except Exception:
            return None

    def _find_local_by_id(self, user_id: str) -> Optional[Dict[str, Any]]:
        for u in self.users_by_email.values():
            if str(u.get("id")) == str(user_id):
                return u
        return None

    def _upsert_supabase_profile(self, user: Dict[str, Any]) -> None:
        client = self.supabase_admin or self.supabase
        if not client:
            return
        try:
            profile_row = {
                "id": user["id"],
                "email": user["email"],
                "nombres": user["nombres"],
                "apellidos": user["apellidos"],
                "codigo_estudiante": user["codigo_estudiante"],
                "dni": user["dni"],
                "telefono": user.get("telefono", ""),
                "ciclo": user.get("ciclo", "VIII Ciclo"),
                "creditos_aprobados": int(user.get("creditos_aprobados", 145)),
                "rol": user.get("rol", "estudiante"),
            }
            client.table("profiles").upsert(profile_row, on_conflict="id").execute()
        except Exception:
            pass

    def _fetch_supabase_profile(self, user_id: str, email: str = "") -> Optional[Dict[str, Any]]:
        client = self.supabase_admin or self.supabase
        if not client:
            return None
        try:
            res = client.table("profiles").select("*").eq("id", user_id).limit(1).execute()
            if res.data:
                return res.data[0]
            if email:
                res2 = client.table("profiles").select("*").eq("email", email.lower()).limit(1).execute()
                if res2.data:
                    return res2.data[0]
        except Exception:
            pass
        return None

    def register(self, req: RegisterRequest, ip_address: str = "") -> Dict[str, Any]:
        email = req.email.strip().lower()
        with self._lock:
            if email in self.users_by_email:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Este correo institucional ya se encuentra registrado en Nexus IA.",
                )

        now_iso = datetime.now(timezone.utc).isoformat()
        user_id = str(uuid.uuid4())
        access_token = None

        # Intentar registro real en Supabase Auth si está disponible
        if self.supabase:
            try:
                auth_res = self.supabase.auth.sign_up({
                    "email": email,
                    "password": req.password,
                    "options": {
                        "data": {
                            "nombres": req.nombres.strip(),
                            "apellidos": req.apellidos.strip(),
                            "codigo_estudiante": req.codigo_estudiante.strip(),
                            "dni": req.dni.strip(),
                            "rol": "estudiante",
                        }
                    },
                })
                if getattr(auth_res, "user", None) and getattr(auth_res.user, "id", None):
                    user_id = str(auth_res.user.id)
                if getattr(auth_res, "session", None) and getattr(auth_res.session, "access_token", None):
                    access_token = auth_res.session.access_token
            except Exception as exc:
                msg = str(exc).lower()
                if "already registered" in msg or "already exists" in msg:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="Este correo institucional ya se encuentra registrado en Supabase Auth.",
                    )
                logger.warning(f"Supabase sign_up no completado ({exc}); continuando con respaldo local firmado.")

        user_record = {
            "id": user_id,
            "email": email,
            "password_hash": _hash_password(req.password),
            "nombres": req.nombres.strip(),
            "apellidos": req.apellidos.strip(),
            "codigo_estudiante": req.codigo_estudiante.strip(),
            "dni": req.dni.strip(),
            "telefono": (req.telefono or "").strip(),
            "ciclo": (req.ciclo or "VIII Ciclo").strip(),
            "creditos_aprobados": int(req.creditos_aprobados),
            "rol": "estudiante",
            "created_at": now_iso,
            "updated_at": now_iso,
        }

        with self._lock:
            self.users_by_email[email] = user_record
            self._save_local()

        self._upsert_supabase_profile(user_record)

        if not access_token:
            access_token = self._issue_local_token(user_record)

        pub_user = _public_user_dict(user_record)
        if self.audit_service:
            self.audit_service.log_event(
                event_type="auth_register",
                endpoint="/api/auth/register",
                detail=f"Registro institucional exitoso ({email}, código {pub_user['codigo_estudiante']})",
                user_id=pub_user["id"],
                email=email,
                ip_address=ip_address,
            )

        return {
            "access_token": access_token,
            "token_type": "bearer",
            "user": pub_user,
        }

    def login(self, req: LoginRequest, ip_address: str = "") -> Dict[str, Any]:
        email = req.email.strip().lower()
        password = req.password

        # 1. Intentar autenticación real con Supabase Auth si está configurado
        if self.supabase:
            try:
                auth_res = self.supabase.auth.sign_in_with_password({
                    "email": email,
                    "password": password,
                })
                session = getattr(auth_res, "session", None)
                sb_user = getattr(auth_res, "user", None)
                if session and getattr(session, "access_token", None) and sb_user:
                    sb_uid = str(sb_user.id)
                    profile = self._fetch_supabase_profile(sb_uid, email=email)
                    with self._lock:
                        local_existing = self.users_by_email.get(email)
                        now_iso = datetime.now(timezone.utc).isoformat()
                        meta = getattr(sb_user, "user_metadata", None) or {}
                        merged = {
                            "id": sb_uid,
                            "email": email,
                            "password_hash": local_existing.get("password_hash") if local_existing else _hash_password(password),
                            "nombres": (profile or local_existing or meta).get("nombres", "Usuario"),
                            "apellidos": (profile or local_existing or meta).get("apellidos", "UNS"),
                            "codigo_estudiante": (profile or local_existing or meta).get("codigo_estudiante", "0000000000"),
                            "dni": (profile or local_existing or meta).get("dni", "00000000"),
                            "telefono": (profile or local_existing or {}).get("telefono", ""),
                            "ciclo": (profile or local_existing or {}).get("ciclo", "VIII Ciclo"),
                            "creditos_aprobados": int((profile or local_existing or {}).get("creditos_aprobados", 145)),
                            "rol": (profile or local_existing or meta).get("rol", "estudiante"),
                            "created_at": (profile or local_existing or {}).get("created_at", now_iso),
                            "updated_at": now_iso,
                        }
                        self.users_by_email[email] = merged
                        self._save_local()
                    self._upsert_supabase_profile(merged)
                    pub_user = _public_user_dict(merged)
                    if self.audit_service:
                        self.audit_service.log_event(
                            event_type="auth_login",
                            endpoint="/api/auth/login",
                            detail=f"Inicio de sesión Supabase Auth exitoso ({email}, rol={pub_user['rol']})",
                            user_id=pub_user["id"],
                            email=email,
                            ip_address=ip_address,
                        )
                    return {
                        "access_token": session.access_token,
                        "token_type": "bearer",
                        "user": pub_user,
                    }
            except Exception:
                # Continuar con verificación local para cuentas demo / modo offline
                pass

        # 2. Fallback local seguro con PBKDF2 + token HMAC-SHA256
        with self._lock:
            user_record = self.users_by_email.get(email)

        if not user_record or not _verify_password(password, user_record.get("password_hash", "")):
            if self.audit_service:
                self.audit_service.log_event(
                    event_type="auth_login_failed",
                    endpoint="/api/auth/login",
                    detail=f"Intento fallido de inicio de sesión para {email}",
                    email=email,
                    ip_address=ip_address,
                )
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Correo institucional o contraseña incorrectos.",
            )

        token = self._issue_local_token(user_record)
        pub_user = _public_user_dict(user_record)
        if self.audit_service:
            self.audit_service.log_event(
                event_type="auth_login",
                endpoint="/api/auth/login",
                detail=f"Inicio de sesión exitoso ({email}, rol={pub_user['rol']})",
                user_id=pub_user["id"],
                email=email,
                ip_address=ip_address,
            )
        return {
            "access_token": token,
            "token_type": "bearer",
            "user": pub_user,
        }

    def verify_token(self, token: str) -> Dict[str, Any]:
        if not token:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Token de autenticación requerido.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        # 1. Verificar token local HMAC-SHA256 (instantáneo, sin bloqueo de red)
        local_payload = self._verify_local_token(token)
        if local_payload:
            uid = local_payload.get("sub", "")
            email = (local_payload.get("email") or "").lower()
            with self._lock:
                user_record = self.users_by_email.get(email) or self._find_local_by_id(uid)
            if not user_record:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Sesión inválida o usuario no encontrado.",
                    headers={"WWW-Authenticate": "Bearer"},
                )
            return _public_user_dict(user_record)

        # 2. Verificar token JWT emitido por Supabase Auth
        if self.supabase:
            try:
                user_resp = self.supabase.auth.get_user(token)
                sb_user = getattr(user_resp, "user", None)
                if sb_user and getattr(sb_user, "id", None):
                    sb_uid = str(sb_user.id)
                    sb_email = (getattr(sb_user, "email", "") or "").lower()
                    profile = self._fetch_supabase_profile(sb_uid, email=sb_email)
                    with self._lock:
                        local_user = self.users_by_email.get(sb_email) or self._find_local_by_id(sb_uid)
                    source = profile or local_user or {
                        "id": sb_uid,
                        "email": sb_email,
                        "nombres": (getattr(sb_user, "user_metadata", None) or {}).get("nombres", "Usuario"),
                        "apellidos": (getattr(sb_user, "user_metadata", None) or {}).get("apellidos", "UNS"),
                        "codigo_estudiante": (getattr(sb_user, "user_metadata", None) or {}).get("codigo_estudiante", "0000000000"),
                        "dni": (getattr(sb_user, "user_metadata", None) or {}).get("dni", "00000000"),
                        "rol": (getattr(sb_user, "user_metadata", None) or {}).get("rol", "estudiante"),
                        "creditos_aprobados": 145,
                    }
                    return _public_user_dict(source)
            except Exception:
                pass

        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token de autenticación inválido o expirado.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    def update_profile(self, user_id: str, req: ProfileUpdateRequest) -> Dict[str, Any]:
        with self._lock:
            target = self._find_local_by_id(user_id)
            if not target:
                raise HTTPException(status_code=404, detail="Perfil de usuario no encontrado.")
            updates = req.model_dump(exclude_none=True)
            for field in ("nombres", "apellidos", "codigo_estudiante", "dni", "telefono", "ciclo"):
                if field in updates:
                    target[field] = str(updates[field]).strip()
            if "creditos_aprobados" in updates:
                target["creditos_aprobados"] = int(updates["creditos_aprobados"])
            target["updated_at"] = datetime.now(timezone.utc).isoformat()
            self._save_local()
            updated_copy = dict(target)

        self._upsert_supabase_profile(updated_copy)
        return _public_user_dict(updated_copy)

    def list_users(self) -> List[Dict[str, Any]]:
        merged_by_email: Dict[str, Dict[str, Any]] = {}
        with self._lock:
            for email, raw in self.users_by_email.items():
                merged_by_email[email] = _public_user_dict(raw)

        client = self.supabase_admin or self.supabase
        if client:
            try:
                res = client.table("profiles").select("*").execute()
                for row in (res.data or []):
                    em = (row.get("email") or "").lower()
                    if em:
                        merged_by_email[em] = _public_user_dict(row)
            except Exception:
                pass

        users = list(merged_by_email.values())
        users.sort(key=lambda u: (u.get("rol", ""), u.get("email", "")))
        return users

    def update_user_role(self, user_id: str, new_role: str) -> Optional[Dict[str, Any]]:
        if new_role not in VALID_ROLES:
            raise ValueError(f"Rol inválido '{new_role}'. Permitidos: {', '.join(sorted(VALID_ROLES))}")

        updated_copy = None
        with self._lock:
            target = self._find_local_by_id(user_id)
            if target:
                target["rol"] = new_role
                target["updated_at"] = datetime.now(timezone.utc).isoformat()
                self._save_local()
                updated_copy = dict(target)

        client = self.supabase_admin or self.supabase
        if client:
            try:
                res = client.table("profiles").update({"rol": new_role}).eq("id", user_id).execute()
                if res.data and not updated_copy:
                    updated_copy = res.data[0]
            except Exception:
                pass

        return _public_user_dict(updated_copy) if updated_copy else None

    def extract_bearer_token(self, request: Request) -> Optional[str]:
        auth_header = request.headers.get("Authorization", "").strip()
        if not auth_header:
            return None
        parts = auth_header.split(" ", 1)
        if len(parts) != 2 or parts[0].lower() != "bearer":
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Formato de cabecera Authorization inválido. Use 'Bearer <token>'.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        return parts[1].strip()

    def build_get_current_user_dep(self) -> Callable:
        def _get_current_user(request: Request) -> Dict[str, Any]:
            token = self.extract_bearer_token(request)
            if not token:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Autenticación requerida. Inicia sesión con tu cuenta institucional @uns.edu.pe.",
                    headers={"WWW-Authenticate": "Bearer"},
                )
            user = self.verify_token(token)
            request.state.auth_user = user
            return user

        return _get_current_user

    def build_get_optional_user_dep(self) -> Callable:
        def _get_optional_user(request: Request) -> Optional[Dict[str, Any]]:
            token = self.extract_bearer_token(request)
            if not token:
                return None
            user = self.verify_token(token)
            request.state.auth_user = user
            return user

        return _get_optional_user

    def build_require_roles_dep(self, *allowed_roles: str) -> Callable:
        get_current_user = self.build_get_current_user_dep()

        def _require_roles(
            request: Request,
            current_user: Dict[str, Any] = Depends(get_current_user),
        ) -> Dict[str, Any]:
            user_role = current_user.get("rol", "estudiante")
            if user_role not in allowed_roles:
                if self.audit_service:
                    ip = request.client.host if request.client else ""
                    self.audit_service.log_event(
                        event_type="role_denied",
                        endpoint=request.url.path,
                        detail=(
                            f"Acceso denegado (403): rol '{user_role}' intentó acceder a recurso "
                            f"restringido para {list(allowed_roles)}."
                        ),
                        user_id=current_user.get("id"),
                        email=current_user.get("email", ""),
                        ip_address=ip,
                    )
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail=(
                        f"Acceso denegado: tu rol '{user_role}' no tiene permisos para este recurso. "
                        f"Se requiere uno de: {', '.join(allowed_roles)}."
                    ),
                )
            return current_user

        return _require_roles
