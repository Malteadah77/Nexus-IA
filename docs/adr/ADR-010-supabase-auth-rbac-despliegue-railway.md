# ADR-010: Evolución a Supabase Auth, Control RBAC con Postgres RLS y Despliegue Unificado HTTPS en Railway

- **Estado:** Aceptado, Implementado y Verificado en Producción (`v3.0.0` — `https://nexus-ia-web-production.up.railway.app`)
- **Fecha:** 2026-12-14 (verificado en despliegue productivo 2026-12-20)
- **Proyecto:** Nexus IA (`PY-AGRO-2026-C5`) — Grupo C5 · `v3.0.0` (121/121 SP · 384 h)
- **Autores:** Murriel Zarzosa (PO), Gonzales Montalvo (SM), Alejos Ponce (Dev)
- **Trazabilidad:** Evolución de `ADR-002` y `ADR-005` · `HU01`, `HU02`, `HU04`, `HU05`, `HU21`, `HU32`, `HU34`–`HU36`, `HU39`, `HU40`, `HU44`, `SC-002`

---

## Contexto

En `ADR-002` se adoptó temporalmente un perfil estudiantil persistido en `localStorage` durante los Sprints 1–3 para desbloquear el autocompletado del Asistente FUT sin dependencias externas. Sin embargo, el cierre de la Unidad III (Sprints 4 y 5) exige:

1. Autenticación institucional verificable (`HU01`, `HU02`) restringida al dominio **`@uns.edu.pe`**.
2. Segregación formal de permisos por rol (`HU04`, `HU40`) para habilitar el modo **Docente Tutor** (`HU21`) y el **Panel Administrativo** (`HU11`, `HU12`, `HU14`, `HU34`–`HU36`).
3. Validación vinculante de créditos aprobados (`≥ 140 créditos`, cierre de `SC-002`) y sincronización multi-dispositivo de expedientes (`HU05`, `HU32`).
4. Publicación segura en la nube bajo **`HTTPS/TLS`** con integración continua (`HU39`, `HU44`) respetando el presupuesto de **`S/ 150.00`** (`S/ 0.00` en hosting).

Adicionalmente, aunque la planificación temprana contemplaba un despliegue separado Frontend/Backend (`Vercel + Render`), la evaluación técnica del Sprint 5 evidenció penalizaciones de arranque en frío (*cold starts* de 30–50 s en Render Free Tier) y fricción innecesaria de CORS entre orígenes distintos, incompatibles con el objetivo de latencia `< 5 s` del motor RAG.

---

## Decisión

### 1. Identidad Institucional con Supabase Auth (`@uns.edu.pe` + JWT)
* Se migra la identidad local de `ADR-002` a **Supabase Auth** (`HU01`, `HU02`), validando estrictamente que el correo de registro e inicio de sesión pertenezca al dominio institucional **`@uns.edu.pe`**.
* Cada sesión emite un token **JWT Bearer** verificado por el backend FastAPI en las rutas protegidas.
* Los datos académicos y administrativos del usuario (`nombres`, `apellidos`, `codigo_estudiante`, `dni`, `telefono`, `ciclo`, `creditos_aprobados`, `rol`) se almacenan en **`public.profiles`**, vinculada por clave foránea a `auth.users(id) ON DELETE CASCADE` (`src/backend/sql/schema_v3_unidad3.sql`).
* El campo `creditos_aprobados` (con restricción `CHECK (creditos_aprobados >= 0 AND creditos_aprobados <= 260)`) habilita el cierre de **`SC-002`** al validar en servidor y cliente el requisito mínimo de **140 créditos** del Art. 15 del Reglamento PPP (R.R. N.° 026-92-UNS) antes de emitir solicitudes de Carta de Presentación PPP.

### 2. Control de Acceso Basado en Roles (RBAC) y PostgreSQL RLS
* Se definen **tres roles cerrados** en `public.profiles.rol`:
  * **`estudiante`**: acceso a Chat RAG, Catálogo TUPA, Compendio PPP, Wizard FUT, su propio perfil y sus propios expedientes.
  * **`docente_tutor`**: acceso al modo especializado de orientación normativa para tutoría (`HU21`), lectura supervisada de perfiles/expedientes y seguimiento de consultas.
  * **`admin`**: acceso total a la gestión del corpus normativo (`HU11`, `HU12`, `HU14`), actualización de estados de expedientes (`HU34`), analítica agregada (`HU35`, `HU36`), administración de roles (`HU04`) y visualización de auditoría (`audit_logs`).
* Para garantizar defensa en profundidad (`HU40`), se habilita **Row Level Security (RLS)** en las cinco tablas operativas en PostgreSQL (`profiles`, `tramites`, `chat_feedback`, `chat_queries_log`, `audit_logs`), apoyándose en las funciones `SECURITY DEFINER` **`public.is_admin()`** y **`public.is_admin_or_tutor()`** que evitan recursión infinita en las políticas RLS.

### 3. Sincronización Cloud de Tablas Operativas con Fallback Atómico
* Se centraliza en Supabase PostgreSQL la sincronización en la nube de:
  * `public.profiles` (perfiles y roles, `HU05`/`HU04`)
  * `public.tramites` (expedientes FUT/TUPA y su `historial_estados`, `HU30`/`HU32`/`HU34`/`HU35`)
  * `public.chat_feedback` (valoraciones útiles/no útiles, `HU20`/`HU36`)
  * `public.chat_queries_log` (telemetría de consultas frecuentes, latencia y fuera de dominio, `HU36`)
  * `public.audit_logs` (eventos de seguridad `SC-003` y acciones administrativas)
* Se conserva el respaldo atómico local JSON (`ADR-004`) como mecanismo de degradación elegante para pruebas automatizadas offline y continuidad ante fallos transitorios de red.

### 4. Despliegue Unificado HTTPS/TLS en Railway + CI con GitHub Actions
* Dado que el frontend modular ES6 (`ADR-005`) no requiere compilación Node.js ni SSR, **FastAPI sirve tanto la API REST/SSE (`/api/*`) como la aplicación web SPA (`/`, `/static/*`) desde un único origen** empaquetado en un contenedor **`Dockerfile`** con configuración declarativa **`railway.json`**.
* El despliegue productivo en **Railway** —activo y verificado en **`https://nexus-ia-web-production.up.railway.app`** (con verificación de estado en `/api/health`)— provee certificados **HTTPS/TLS automáticos**, reinicio ante fallos (*healthcheck* `/api/health`) y gestión segura de secretos mediante variables de entorno (`GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `CORS_ORIGINS`), eliminando por completo fugas de credenciales en Git (`ADR-007`) y errores CORS cross-origin.
* Se configura un pipeline de Integración Continua en **GitHub Actions** (`.github/workflows/ci.yml`) que valida sintaxis y ejecuta las suites automatizadas (**21/21 PASS**: `test_fase4_tramites.py` 5/5, `test_rag_pipeline.py` 7/7, `test_unidad3_security_rbac.py` 9/9) antes de promover cambios a producción (`HU39`, `HU44`), complementado con un benchmark concurrente de 24 peticiones (`24/24 OK`, RAG `avg = 1,666.31 ms`, `p95 = 2,024.30 ms < 4,000 ms`).

---

## Alternativas Consideradas

| Alternativa | Motivo de Descarte |
| :--- | :--- |
| **Mantener perfil local en `localStorage` (`ADR-002`)** | No soporta sincronización multi-dispositivo, no permite auditoría fiable por usuario ni segregación real de roles (`admin`/`docente_tutor`/`estudiante`). |
| **Frontend en Vercel + Backend en Render Free Tier** | Render Free Tier suspende instancias tras 15 min de inactividad (*cold starts* de 30–50 s que violan el SLO `< 5 s`), además de duplicar pipelines y exigir configuración CORS cross-domain compleja. |
| **Autenticación personalizada JWT sin Supabase Auth** | Incrementaría la superficie de riesgo criptográfico (almacenamiento de contraseñas, rotación de tokens) y el esfuerzo en horas-equipo del Sprint 4. |

---

## Consecuencias

* **Positivas:**
  * Supera definitivamente la deuda controlada de `ADR-002` con identidad verificable `@uns.edu.pe` y defensa en profundidad (FastAPI RBAC + PostgreSQL RLS).
  * Un único origen `HTTPS/TLS` en Railway elimina problemas CORS, reduce la latencia de red y simplifica el despliegue continuo (`Dockerfile` + `railway.json` + GitHub Actions CI).
  * Sincronización real en la nube de perfiles, expedientes FUT, feedback, analítica y auditoría manteniendo **`S/ 0.00`** de costo de infraestructura cloud dentro del presupuesto oficial de `S/ 150.00`.
* **Compromisos:**
  * Requiere aplicar el script `src/backend/sql/schema_v3_unidad3.sql` en el proyecto Supabase objetivo antes del primer arranque productivo y mantener la clave de servicio estrictamente en las variables secretas de Railway.
  * Las funcionalidades de recuperación automática de contraseña por correo corporativo (`HU03`) e historial persistente completo de conversaciones (`HU31`) permanecen explícitamente en el backlog de evolución futura (`R2+`), conforme al `Anexo I`.
