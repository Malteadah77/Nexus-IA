-- ============================================================================
-- NEXUS IA v3.0.0 — Esquema de Unidad III (Sprints 4 y 5)
-- Proyecto: PY-AGRO-2026-C5 | E.P. Ingeniería Agroindustrial (UNS)
-- Cubre: HU01, HU02, HU04, HU05, HU11-14, HU20, HU21, HU32, HU34-36, HU40, SC-002, SC-003
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Perfiles institucionales vinculados a Supabase Auth (HU01, HU02, HU04, HU05, SC-002)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email VARCHAR(255) UNIQUE NOT NULL,
    nombres VARCHAR(150) NOT NULL,
    apellidos VARCHAR(150) NOT NULL,
    codigo_estudiante VARCHAR(20) NOT NULL,
    dni VARCHAR(12) NOT NULL,
    telefono VARCHAR(30) DEFAULT '',
    ciclo VARCHAR(40) DEFAULT 'VIII Ciclo',
    creditos_aprobados INT NOT NULL DEFAULT 145 CHECK (creditos_aprobados >= 0 AND creditos_aprobados <= 260),
    rol VARCHAR(30) NOT NULL DEFAULT 'estudiante' CHECK (rol IN ('estudiante', 'docente_tutor', 'admin')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_profiles_rol ON public.profiles(rol);
CREATE INDEX IF NOT EXISTS idx_profiles_codigo ON public.profiles(codigo_estudiante);

-- 2. Expedientes de trámites FUT/TUPA sincronizados en nube (HU30, HU32, HU33, HU34, HU35, SC-002)
CREATE TABLE IF NOT EXISTS public.tramites (
    expediente_id VARCHAR(40) PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    fecha_registro VARCHAR(30) NOT NULL,
    codigo_estudiante VARCHAR(20) NOT NULL,
    nombres_apellidos VARCHAR(255) NOT NULL,
    dni VARCHAR(12) NOT NULL,
    correo_institucional VARCHAR(255) NOT NULL,
    ciclo VARCHAR(40) NOT NULL,
    telefono VARCHAR(30) DEFAULT '',
    direccion VARCHAR(255) DEFAULT 'Nuevo Chimbote, Áncash',
    numero_tupa INT NOT NULL,
    tramite_nombre VARCHAR(255) NOT NULL,
    categoria VARCHAR(100) NOT NULL,
    autoridad_destinatario VARCHAR(255) NOT NULL,
    plazo_resolucion VARCHAR(100) DEFAULT '',
    tasa_tupa VARCHAR(120) DEFAULT '',
    empresa_receptora VARCHAR(255),
    representante_empresa VARCHAR(255),
    ruc_empresa VARCHAR(11),
    creditos_declarados INT,
    fundamentacion TEXT NOT NULL,
    requisitos_adjuntos JSONB DEFAULT '[]'::jsonb,
    estado_actual VARCHAR(40) NOT NULL DEFAULT 'BORRADOR'
        CHECK (estado_actual IN ('BORRADOR', 'ENVIADO_MESA_PARTES', 'EN_EVALUACION', 'APROBADO', 'OBSERVADO')),
    historial_estados JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_tramites_user_id ON public.tramites(user_id);
CREATE INDEX IF NOT EXISTS idx_tramites_codigo ON public.tramites(codigo_estudiante);
CREATE INDEX IF NOT EXISTS idx_tramites_estado ON public.tramites(estado_actual);
CREATE INDEX IF NOT EXISTS idx_tramites_tupa ON public.tramites(numero_tupa);

-- 3. Valoraciones de respuestas del chatbot (HU20, HU36)
CREATE TABLE IF NOT EXISTS public.chat_feedback (
    message_id VARCHAR(80) PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    rating VARCHAR(10) NOT NULL CHECK (rating IN ('up', 'down')),
    question TEXT DEFAULT '',
    answer_preview TEXT DEFAULT '',
    comment TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. Registro analítico de consultas del chatbot (HU36)
CREATE TABLE IF NOT EXISTS public.chat_queries_log (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    user_email VARCHAR(255) DEFAULT '',
    rol VARCHAR(30) DEFAULT 'estudiante',
    question TEXT NOT NULL,
    categoria VARCHAR(100) DEFAULT 'Consulta General',
    is_out_of_domain BOOLEAN DEFAULT FALSE,
    confidence FLOAT DEFAULT 0.0,
    latency_ms FLOAT DEFAULT 0.0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_chat_queries_created ON public.chat_queries_log(created_at DESC);

-- 5. Auditoría de seguridad y acciones administrativas (SC-003 CA05, HU40, HU34, HU12)
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    email VARCHAR(255) DEFAULT '',
    event_type VARCHAR(60) NOT NULL,
    endpoint VARCHAR(150) NOT NULL,
    detail TEXT NOT NULL,
    ip_address VARCHAR(64) DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_event ON public.audit_logs(event_type);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs(created_at DESC);

-- Función auxiliar para validar rol admin sin recursión en RLS
CREATE OR REPLACE FUNCTION public.is_admin_or_tutor()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND rol IN ('admin', 'docente_tutor')
    );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND rol = 'admin'
    );
$$;

-- Habilitar Row Level Security (RLS) en todas las tablas operativas (HU40)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tramites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_queries_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Políticas RLS: profiles
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
    FOR SELECT USING (auth.uid() = id OR public.is_admin_or_tutor());

DROP POLICY IF EXISTS "profiles_update_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_update_own_or_admin" ON public.profiles
    FOR UPDATE USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles
    FOR INSERT WITH CHECK (auth.uid() = id OR public.is_admin());

-- Políticas RLS: tramites
DROP POLICY IF EXISTS "tramites_select_own_or_staff" ON public.tramites;
CREATE POLICY "tramites_select_own_or_staff" ON public.tramites
    FOR SELECT USING (auth.uid() = user_id OR public.is_admin_or_tutor());

DROP POLICY IF EXISTS "tramites_insert_authenticated" ON public.tramites;
CREATE POLICY "tramites_insert_authenticated" ON public.tramites
    FOR INSERT WITH CHECK (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "tramites_update_own_or_staff" ON public.tramites;
CREATE POLICY "tramites_update_own_or_staff" ON public.tramites
    FOR UPDATE USING (auth.uid() = user_id OR public.is_admin_or_tutor());

-- Políticas RLS: chat_feedback
DROP POLICY IF EXISTS "feedback_select_all_auth" ON public.chat_feedback;
CREATE POLICY "feedback_select_all_auth" ON public.chat_feedback
    FOR SELECT USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "feedback_upsert_auth" ON public.chat_feedback;
CREATE POLICY "feedback_upsert_auth" ON public.chat_feedback
    FOR ALL USING (auth.uid() = user_id OR public.is_admin());

-- Políticas RLS: chat_queries_log y audit_logs (solo staff/admin lee; insert autenticado)
DROP POLICY IF EXISTS "chat_logs_select_admin" ON public.chat_queries_log;
CREATE POLICY "chat_logs_select_admin" ON public.chat_queries_log
    FOR SELECT USING (public.is_admin_or_tutor());

DROP POLICY IF EXISTS "chat_logs_insert_auth" ON public.chat_queries_log;
CREATE POLICY "chat_logs_insert_auth" ON public.chat_queries_log
    FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "audit_logs_select_admin" ON public.audit_logs;
CREATE POLICY "audit_logs_select_admin" ON public.audit_logs
    FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS "audit_logs_insert_auth" ON public.audit_logs;
CREATE POLICY "audit_logs_insert_auth" ON public.audit_logs
    FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- Políticas RLS: nexus_knowledge_chunks (lectura general RAG, escritura solo admin HU12)
ALTER TABLE public.nexus_knowledge_chunks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "knowledge_select_all" ON public.nexus_knowledge_chunks;
CREATE POLICY "knowledge_select_all" ON public.nexus_knowledge_chunks
    FOR SELECT USING (true);

DROP POLICY IF EXISTS "knowledge_write_admin" ON public.nexus_knowledge_chunks;
CREATE POLICY "knowledge_write_admin" ON public.nexus_knowledge_chunks
    FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
