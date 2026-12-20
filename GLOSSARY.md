# GLOSSARY.md — Glosario del Dominio y Línea Base Arquitectónica
## Proyecto: Nexus IA (`PY-AGRO-2026-C5`) — Versión `3.0.0` · E.P. Ingeniería Agroindustrial (UNS)

Este documento compendia la línea base canónica, la terminología institucional/normativa, el vocabulario Scrum y el índice completo de las 10 Decisiones Arquitectónicas (`ADR-001` a `ADR-010`) que rigen **Nexus IA v3.0.0**.

---

## 0. Línea Base Canónica del Proyecto (Producto Final — 100 %)
* **Código Oficial:** `PY-AGRO-2026-C5` · **Versión Productiva:** `3.0.0`
* **URL Producción HTTPS:** [https://nexus-ia-web-production.up.railway.app](https://nexus-ia-web-production.up.railway.app)
* **Repositorio GitHub:** [https://github.com/Malteadah77/Nexus-IA](https://github.com/Malteadah77/Nexus-IA) (`0` fugas `.env`, GitHub Actions CI, `21/21 PASS`)
* **Presupuesto Oficial Único:** `S/ 150.00` autofinanciado por el Equipo Scrum (API Google Gemini `S/ 80.00` + Papelería `S/ 20.00` + Reserva `S/ 50.00`; Equipo Scrum e Infraestructura Cloud Free Tier Railway/Supabase `S/ 0.00`).
* **Equipo Scrum (Grupo C5):**
  * **Product Owner:** Murriel Zarzosa, Kenneth Alessandro
  * **Scrum Master:** Gonzales Montalvo, Abel Jorge
  * **Developer Full-Stack:** Alejos Ponce, Erick Segundo
* **Docente / Sponsor:** Dr. Ing. Alfredo Daza Vergaray (Ingeniería de Software II, Semestre 2026-II — UNS).
* **Cadencia Oficial Completada (`121/121 SP · 384 h · 3.17 h/SP`):**
  * **S1** (`05/10–16/10`): `31/31 SP` (`96 h`) — Núcleo RAG, citas normativas y anti-alucinación.
  * **S2** (`26/10–06/11`): `16/16 SP` (`50 h`) — Streaming SSE, memoria `HU19`, feedback `HU20`, `SC-001` NFKD.
  * **S3** (`09/11–20/11`): `32/32 SP` (`100 h`) — Catálogo SSOT TUPA, Wizard FUT + ReportLab PDF + Anexo PPP `SC-002`.
  * **S4** (`30/11–11/12`): `24/24 SP` (`78 h`) — `SC-003` (Rate Limit 15 req/h + Anti-Jailbreak + Audit), cierre `SC-002` (bloqueo 140 cr. + RUC), Supabase Auth + RBAC + RLS, Modo Docente Tutor `HU21`, Admin Base de Conocimiento `HU11–14`.
  * **S5** (`14/12–20/12`, cierre acelerado a entrega `21/12/2026`): `18/18 SP` (`60 h`) — Admin Bandeja `HU34`, Dashboard Chart.js `HU35–36`, Despliegue HTTPS Railway + CI/CD `HU39/44`, QA & Benchmark `HU42`, Evaluación Heurística Nielsen + Tiempos de Tarea + Instrumento SUS `HU43`.

---

## 1. Términos Institucionales y Normativos (UNS)

| Término | Acrónimo / Código | Definición y Alcance en Nexus IA |
| :--- | :--- | :--- |
| **Universidad Nacional del Santa** | **UNS** | Universidad pública peruana licenciada por SUNEDU, sede de la E.P. de Ingeniería Agroindustrial. |
| **Formato Único de Trámite** | **FUT** | Documento oficial formal (**Resolución Rectoral N.° 587-2019-UNS**) utilizado para iniciar solicitudes administrativas ante Mesa de Partes, Decanato y Dirección de Escuela. |
| **Texto Único de Procedimientos Administrativos** | **TUPA 2022** | Instrumento oficial aprobado mediante **Resolución de Consejo Universitario N.° 766-2022-CU-R-UNS** (18/11/2022) que regula requisitos, tasas, plazos (días hábiles) y dependencias. |
| **Prácticas Preprofesionales** | **PPP** | Actividad formativa obligatoria de Ingeniería Agroindustrial regulada por la **Resolución Rectoral N.° 026-92-UNS**. |
| **Comisión Permanente de PPP** | **CP-PPP** | Órgano docente responsable de verificar créditos, aprobar planes de prácticas y dictaminar los informes finales. |
| **Carta de Presentación Oficial** | **Carta PPP (Proc. N.° 18)** | Documento firmado por Decanato / CP-PPP que presenta al estudiante ante una planta o empresa agroindustrial; validado en Nexus IA contra el umbral vinculante de **140 créditos** (`SC-002`) y RUC de 11 dígitos. |
| **Expediente de Trámite** | **EXP-YYYY-AGRO-XXXX** | Identificador correlativo generado por Nexus IA para rastrear estados y emitir el FUT oficial en PDF. |
| **Estados Oficiales de Expediente** | **Timeline** | Flujo validado: `BORRADOR` → `ENVIADO_MESA_PARTES` → `EN_EVALUACION` → `APROBADO` / `OBSERVADO`. |

---

## 2. Parámetros Normativos Específicos de Ingeniería Agroindustrial (R.R. N.° 026-92-UNS)
* **Condición de Inicio de PPP (Art. 15):** Mínimo **140 créditos aprobados** y haber concluido el **8vo ciclo** (o condición de egresado). Validado activamente en servidor y cliente (`HTTP 400` cuando `< 140 cr.`).
* **Duración Obligatoria de PPP (Art. 16):** Mínimo **360 horas acumuladas** o **3 meses continuos** de entrenamiento en planta/laboratorio.
* **Plazo de Entrega del Informe Final (Art. 18):** Máximo improrrogable de **30 días calendario** tras concluir la práctica.
* **Caducidad por Extemporaneidad (Art. 24):** Vencidos los 30 días sin presentar informe, la práctica pierde validez y debe repetirse.

---

## 3. Términos Técnicos (IA / RAG / Seguridad) y Metodológicos (Scrum / SBOK®)

| Concepto | Definición en Nexus IA |
| :--- | :--- |
| **RAG (Retrieval-Augmented Generation)** | Pipeline en dos fases: recuperación vectorial de fragmentos oficiales + generación contextualizada con citas verificables y memoria conversacional (`HU19`). |
| **Chunk Semántico** | Bloque normativo atómico (35 chunks base en `data/processed/corpus_fase1_agroindustrial.json`, extensible desde el Panel Admin `HU11–12`) preservando artículo/procedimiento y metadatos. |
| **Cadena de Embeddings Vectoriales** | Vectores densos de 768 dimensiones generados mediante Google GenAI SDK (`gemini-embedding-001` → `gemini-embedding-2` → `text-embedding-004`) con respaldo local determinista basado en normalización Unicode NFKD (`SC-001`). |
| **Umbral de Similitud Coseno** | Filtro de relevancia semántica configurado en `0.40` (modo Cloud) / `0.10` (Fallback Local) y ajustable vía `SIMILARITY_THRESHOLD` (rango operativo `0.40–0.65`). |
| **Supabase Auth + RBAC + RLS** | Identidad institucional restringida a `@uns.edu.pe` con JWT Bearer, 3 roles cerrados (`estudiante`, `docente_tutor`, `admin`) y Row Level Security en 5 tablas (`profiles`, `tramites`, `chat_feedback`, `chat_queries_log`, `audit_logs`) usando funciones `SECURITY DEFINER` (`is_admin()`, `is_admin_or_tutor()`). |
| **Rate Limiting & Anti-Jailbreak (`SC-003`)** | Protección en tres capas (`ADR-009`): ventana deslizante `SlowAPI` (**15 req/hora por usuario**, `HTTP 429` + `Retry-After` + countdown UI), filtro determinista NFKD pre-LLM (`< 20 ms`, 0 tokens Gemini) y auditoría en `audit_logs`. |
| **Server-Sent Events (SSE)** | Protocolo HTTP unidireccional (`text/event-stream` en `/api/chat/stream`) para streaming progresivo token por token. |
| **Evaluación de Usabilidad (`HU43`)** | Enfoque transparente de 3 componentes: Inspección Heurística de los 10 Principios de Nielsen (`0` defectos críticos), 8 tareas cronometradas en navegador real (`100 %` éxito, `1.37–4.39 s`) e instrumento SUS (`Instrumento_Encuesta_SUS_NexusIA.xlsx`) listo para aplicación de campo. |
| **Product Backlog Canónico (`FGAP040`)** | Catálogo oficial de **9 Épicas (`EP01`–`EP09`) y 44 Historias de Usuario (`HU01`–`HU44`)** con trazabilidad 100 % hacia el Acta v1.2 y cierre verificado de `121/121 SP` en Release 1. |
| **Solicitud de Cambio (`FGAP090`)** | Instrumento SBOK® Cap. 6 para gestionar cambios emergentes (`SC-001`, `SC-002`, `SC-003`) todos cerrados y verificados en producción. |

---

## 4. Registro de Decisiones Arquitectónicas (ADRs 001–010)
Las 10 decisiones formales se mantienen en [`docs/adr/`](docs/adr/):
* **[ADR-001](docs/adr/ADR-001-alcance-corpus-sin-silabos.md):** Alcance del corpus documental (TUPA 2022, Reglamento PPP y FUT; diferimiento temporal de sílabos a R2+).
* **[ADR-002](docs/adr/ADR-002-autenticacion-local-fases-3-4.md):** Perfil estudiantil validado en cliente (`@uns.edu.pe`, código 10 dígitos, DNI) en Sprints 1–3 *(evolucionado y reemplazado por `ADR-010`)*.
* **[ADR-003](docs/adr/ADR-003-streaming-sse-chat.md):** Streaming de respuestas en tiempo real mediante Server-Sent Events (`/api/chat/stream`) y memoria conversacional (`HU19`).
* **[ADR-004](docs/adr/ADR-004-persistencia-atomica-tramites.md):** Persistencia atómica concurrente (`os.replace` + `fsync` + `threading.Lock`) para expedientes FUT, feedback `HU20` y respaldo offline.
* **[ADR-005](docs/adr/ADR-005-frontend-es6-modular-vs-nextjs.md):** Adopción de Frontend Modular HTML5/CSS3 (Tailwind) + JavaScript ES6 nativo en lugar de Next.js/Shadcn UI.
* **[ADR-006](docs/adr/ADR-006-fuente-unica-catalogo-tupa.md):** Fuente Única de Verdad (SSOT) del Catálogo TUPA 2022 (`data/processed/tupa_2022_procedimientos.json`) para Chat RAG, Backend y Frontend.
* **[ADR-007](docs/adr/ADR-007-repositorio-unificado-git-seguridad.md):** Unificación del repositorio técnico (`src/`, `data/`, `docs/`), eliminación de `sys.path` hacks y control Git con `.gitignore` estricto (`0` fugas `.env`).
* **[ADR-008](docs/adr/ADR-008-metodologia-estimacion-afinidad-y-trazabilidad.md):** Adopción formal de Estimación por Afinidad (`S=3 SP/10 h`, `M=5 SP/16 h`, `L=8 SP/24 h`, `XL=13 SP/40 h`), referencia SBOK® 4.ª ed. (2022) y trazabilidad exacta (`121 SP / 384 h`).
* **[ADR-009](docs/adr/ADR-009-seguridad-api-rate-limiting-antijailbreak.md):** Seguridad de API de IA — Rate Limiting por usuario (`SlowAPI` 15 req/h), filtro determinista anti-*jailbreak* NFKD (`< 20 ms`) y auditoría centralizada `audit_logs` (`SC-003`).
* **[ADR-010](docs/adr/ADR-010-supabase-auth-rbac-despliegue-railway.md):** Evolución a Supabase Auth (`@uns.edu.pe` JWT), control RBAC con PostgreSQL RLS y despliegue unificado HTTPS/TLS en Railway (`https://nexus-ia-web-production.up.railway.app`) con GitHub Actions CI.
