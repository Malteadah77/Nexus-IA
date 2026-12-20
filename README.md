# NEXUS IA — Plataforma Institucional con Chatbot RAG, RBAC y Gestión FUT

**Código del Proyecto:** `PY-AGRO-2026-C5` · **Versión:** `3.0.0` *(Producto Final — 100 % · 121/121 SP · 384 h en 5 Sprints)*  
**URL Producción HTTPS:** [https://nexus-ia-web-production.up.railway.app](https://nexus-ia-web-production.up.railway.app)  
**Repositorio GitHub:** [https://github.com/Malteadah77/Nexus-IA](https://github.com/Malteadah77/Nexus-IA)  
**Organización Beneficiaria:** Escuela Profesional de Ingeniería Agroindustrial — Universidad Nacional del Santa (UNS)  
**Asignatura:** Ingeniería de Software II (VIII Ciclo, Semestre 2026-II) — Dr. Ing. Alfredo Daza Vergaray

---

## Equipo Scrum (Grupo C5)
* **Product Owner:** Murriel Zarzosa, Kenneth Alessandro
* **Scrum Master:** Gonzales Montalvo, Abel Jorge
* **Developer Full-Stack:** Alejos Ponce, Erick Segundo

---

## Características Principales (`v3.0.0` · Sprints 1–5 · 121/121 SP)
1. **Chat de Orientación IA con RAG y Streaming SSE (`/api/chat/stream`):** Respuestas fundamentadas en el Reglamento de PPP (`R.R. N.° 026-92-UNS`) y el TUPA 2022 (`Res. N.° 766-2022-CU-R-UNS`) con citas normativas verificables, modo dual Cloud (Google Gemini + Supabase `pgvector`) y Fallback Local NFKD (`SC-001`).
2. **Memoria Conversacional (`HU19`) y Valoración 👍/👎 (`HU20`):** Mantiene contexto en preguntas de seguimiento y persiste valoraciones en Supabase (`public.chat_feedback`) con respaldo atómico local (`ADR-004`).
3. **Seguridad API de IA (`SC-003` · `ADR-009`):** Limitación de tasa con ventana deslizante (`SlowAPI`, **15 req/hora por usuario**, `HTTP 429` + `Retry-After` + contador regresivo UI), filtro determinista anti-*jailbreak*/*prompt-injection* NFKD (`< 20 ms`, consumo cero de tokens) y auditoría en `public.audit_logs`.
4. **Identidad Institucional `@uns.edu.pe`, RBAC y PostgreSQL RLS (`HU01`–`05`, `HU40` · `ADR-010`):** Registro/inicio de sesión con **Supabase Auth (JWT Bearer)** y segregación de permisos en 3 roles (`estudiante`, `docente_tutor`, `admin`) reforzada por Row Level Security (RLS) en 5 tablas operativas.
5. **Compendio Normativo Interactivo y Modo Docente Tutor (`HU21`):** Explorador de normativa PPP y vista especializada para orientación en tutoría y seguimiento supervisado de estudiantes.
6. **Asistente FUT en 3 Pasos (Wizard) + Validación de 140 Créditos (`SC-002`) + PDF Vectorial:** Catálogo SSOT TUPA 2022 (`data/processed/tupa_2022_procedimientos.json`), bloqueo vinculante servidor/cliente para Carta PPP (`Proc. N.° 18`) si `< 140 créditos` (`Art. 15`, R.R. 026-92-UNS), validación de RUC/empresa receptora y generación de PDF oficial con **ReportLab**.
7. **Seguimiento de Expedientes (`EXP-2026-AGRO-XXXX`) y Panel Administrativo + Analítica (`HU11`–`14`, `HU34`–`36`):** Gestión e ingesta de fragmentos normativos con vista previa hacia `pgvector`, bandeja administrativa de expedientes, dashboard analítico interactivo con **Chart.js**, administración de roles y visor de auditoría `SC-003`.
8. **Despliegue Productivo HTTPS/TLS y CI/CD (`HU39`, `HU44`):** Contenedor unificado `Dockerfile` + `railway.json` en **Railway** (`https://nexus-ia-web-production.up.railway.app`) con pruebas automáticas en **GitHub Actions** (`.github/workflows/ci.yml`).

---

## Cuentas Demo Institucionales (Entorno Productivo HTTPS)
> Autenticadas mediante **Supabase Auth (JWT Bearer + PostgreSQL RLS)**:

| Rol RBAC | Correo Institucional | Contraseña Demo | Alcance Habilitado |
| :--- | :--- | :--- | :--- |
| **Estudiante** | `estudiante@uns.edu.pe` | `NexusUNS2026!` | Chat RAG + SSE + Feedback, Perfil (145 cr.), Wizard FUT + PDF, Seguimiento propio |
| **Docente Tutor** | `tutor@uns.edu.pe` | `NexusUNS2026!` | Todo lo anterior + Modo Especializado Docente Tutor (`HU21`) y lectura supervisada |
| **Administrador** | `admin@uns.edu.pe` | `NexusUNS2026!` | Panel Admin: Base de Conocimiento (`HU11–14`), Bandeja (`HU34`), Dashboard Chart.js (`HU35–36`), Roles y Auditoría (`SC-003`) |

---

## Estructura del Repositorio
```text
Proyecto/
├── README.md                        # Esta guía principal (v3.0.0)
├── GLOSSARY.md                      # Glosario del dominio, línea base canónica y ADRs 001–010
├── Dockerfile                       # Imagen unificada FastAPI + SPA ES6 para Railway HTTPS
├── railway.json                     # Configuración de despliegue y healthcheck (/api/health)
├── .github/workflows/ci.yml         # Pipeline CI de GitHub Actions (pruebas automatizadas)
├── .gitignore                       # Protección estricta de .env, cachés, logs y backups
├── iniciar_nexus.bat                # Arranque local en 1 clic (http://localhost:8000)
├── detener_nexus.bat                # Apagado seguro del servidor local
├── src/
│   ├── backend/                     # Paquete Python FastAPI (app/auth, app/rag, app/tramites, app/admin, sql, tests)
│   │   ├── requirements.txt
│   │   ├── sql/schema_v3_unidad3.sql
│   │   └── .env.example
│   └── frontend/                    # SPA modular HTML5 + CSS3 (Tailwind) + JS ES6 nativo + Chart.js
├── data/
│   ├── processed/                   # Corpus JSON de 35 chunks y catálogo TUPA único (SSOT)
│   └── runtime/                     # Almacenes locales atómicos de respaldo (ADR-004)
└── docs/
    ├── MANUAL_DE_USO.md             # Manual oficial de operación del sistema (v3.0.0)
    └── adr/                         # 10 Architectural Decision Records (ADR-001 a ADR-010)
```
> *Nota:* Las entregas académicas Word/Excel/PDF (`docs/entregas_academicas/`), PDFs originales pesados (`data/raw/`), respaldos y prototipos históricos se mantienen únicamente en local mediante `.gitignore` para conservar el repositorio técnico limpio y libre de fugas de secretos (0 archivos `.env` rastreados).

---

## Instalación y Puesta en Marcha Local

### 1. Instalar dependencias Python (3.10+)
```powershell
pip install -r src/backend/requirements.txt
```

### 2. Configurar variables de entorno (opcional para modo Cloud)
Copiar `src/backend/.env.example` a `src/backend/.env` y completar `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` y `SUPABASE_JWT_SECRET`. *(Sin `.env`, el sistema opera en modo Fallback Local NFKD y persistencia atómica JSON sin costo).*

### 3. Ejecutar en 1 clic
Haz doble clic en **`iniciar_nexus.bat`** (o manualmente desde `src/backend/`):
```powershell
cd src/backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```
* **Producción HTTPS:** [https://nexus-ia-web-production.up.railway.app](https://nexus-ia-web-production.up.railway.app)
* **Local Web:** `http://localhost:8000`
* **Documentación Swagger:** `http://localhost:8000/docs`

### 4. Ejecutar suites de pruebas automatizadas (`21/21 PASS`) y benchmark (`24/24 OK`)
```powershell
python src/backend/tests/test_fase4_tramites.py          # 5/5 PASS (0.064 s)
python src/backend/tests/test_rag_pipeline.py            # 7/7 PASS (en vivo Supabase + Gemini)
python src/backend/tests/test_unidad3_security_rbac.py   # 9/9 PASS (0.861 s — RBAC, 429, Anti-Jailbreak, 140 cr., Admin)
python src/backend/tests/benchmark_load_qa.py            # 24/24 OK (concurrencia 6 · RAG avg 1.67 s · p95 2.02 s)
```

---

## Documentación Relacionada
* [Manual de Uso Oficial (v3.0.0)](docs/MANUAL_DE_USO.md)
* [Glosario del Dominio y Línea Base](GLOSSARY.md)
* [ADR-009: Seguridad API IA — Rate Limiting 15 req/h, Anti-Jailbreak NFKD y Auditoría (`SC-003`)](docs/adr/ADR-009-seguridad-api-rate-limiting-antijailbreak.md)
* [ADR-010: Supabase Auth, RBAC/RLS y Despliegue Unificado HTTPS en Railway](docs/adr/ADR-010-supabase-auth-rbac-despliegue-railway.md)
* [Índice Completo de ADRs (`ADR-001` a `ADR-010`)](docs/adr/)
