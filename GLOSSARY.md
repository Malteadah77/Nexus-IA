# GLOSSARY.md — Glosario del Dominio y Línea Base Arquitectónica
## Proyecto: Nexus IA (`PY-AGRO-2026-C5`) — E.P. Ingeniería Agroindustrial (UNS)

Este documento compendia la línea base canónica, la terminología institucional/normativa, el vocabulario Scrum y el índice de Decisiones Arquitectónicas (ADRs) que rigen **Nexus IA**.

---

## 0. Línea Base Canónica del Proyecto
* **Código Oficial:** `PY-AGRO-2026-C5`
* **Presupuesto Oficial Único:** `S/ 150.00` autofinanciado por el Equipo Scrum (API Google Gemini `S/ 80.00` + Papelería `S/ 20.00` + Reserva `S/ 50.00`; Equipo Scrum y capas Cloud Free Tier `S/ 0.00`).
* **Equipo Scrum (Grupo C5):**
  * **Product Owner:** Murriel Zarzosa, Kenneth Alessandro
  * **Scrum Master:** Gonzales Montalvo, Abel Jorge
  * **Developer:** Alejos Ponce, Erick Segundo
* **Docente / Sponsor:** Dr. Ing. Alfredo Daza Vergaray (Ingeniería de Software II, Semestre 2026-II — UNS).
* **Cadencia Oficial:** Fase de Inicio (`Sem 1–3`) + **5 Sprints quincenales** de 10 días hábiles (`S1: 05/10–16/10`, `S2: 26/10–06/11`, `S3: 09/11–20/11`, `S4: 30/11–11/12`, `S5: 14/12–25/12`) con evaluaciones en `20/10` (30%), `24/11` (+35% = 65% acum.) y `29/12` (+35% = 100%).

---

## 1. Términos Institucionales y Normativos (UNS)

| Término | Acrónimo / Código | Definición y Alcance en Nexus IA |
| :--- | :--- | :--- |
| **Universidad Nacional del Santa** | **UNS** | Universidad pública peruana licenciada por SUNEDU, sede de la E.P. de Ingeniería Agroindustrial. |
| **Formato Único de Trámite** | **FUT** | Documento oficial formal (**Resolución Rectoral N.° 587-2019-UNS**) utilizado para iniciar solicitudes administrativas ante Mesa de Partes, Decanato y Dirección de Escuela. |
| **Texto Único de Procedimientos Administrativos** | **TUPA 2022** | Instrumento oficial aprobado mediante **Resolución de Consejo Universitario N.° 766-2022-CU-R-UNS** (18/11/2022) que regula requisitos, tasas, plazos (días hábiles) y dependencias. |
| **Prácticas Preprofesionales** | **PPP** | Actividad formativa obligatoria de Ingeniería Agroindustrial regulada por la **Resolución Rectoral N.° 026-92-UNS**. |
| **Comisión Permanente de PPP** | **CP-PPP** | Órgano docente responsable de verificar créditos, aprobar planes de prácticas y dictaminar los informes finales. |
| **Carta de Presentación Oficial** | **Carta PPP (Proc. N.° 18)** | Documento firmado por Decanato / CP-PPP que presenta al estudiante ante una planta o empresa agroindustrial. |
| **Expediente de Trámite** | **EXP-YYYY-AGRO-XXXX** | Identificador correlativo generado por Nexus IA para rastrear estados y emitir el FUT oficial en PDF. |
| **Estados Oficiales de Expediente** | **Timeline** | Flujo validado: `BORRADOR` → `ENVIADO_MESA_PARTES` → `EN_EVALUACION` → `APROBADO` / `OBSERVADO`. |

---

## 2. Parámetros Normativos Específicos de Ingeniería Agroindustrial (R.R. N.° 026-92-UNS)
* **Condición de Inicio de PPP (Art. 15):** Mínimo **140 créditos aprobados** y haber concluido el **8vo ciclo** (o condición de egresado).
* **Duración Obligatoria de PPP (Art. 16):** Mínimo **360 horas acumuladas** o **3 meses continuos** de entrenamiento en planta/laboratorio.
* **Plazo de Entrega del Informe Final (Art. 18):** Máximo improrrogable de **30 días calendario** tras concluir la práctica.
* **Caducidad por Extemporaneidad (Art. 24):** Vencidos los 30 días sin presentar informe, la práctica pierde validez y debe repetirse.

---

## 3. Términos Técnicos (IA / RAG) y Metodológicos (Scrum / SBOK®)

| Concepto | Definición en Nexus IA |
| :--- | :--- |
| **RAG (Retrieval-Augmented Generation)** | Pipeline en dos fases: recuperación vectorial de fragmentos oficiales + generación contextualizada con citas verificables y memoria conversacional (`HU19`). |
| **Chunk Semántico** | Bloque normativo atómico (35 chunks en `data/processed/corpus_fase1_agroindustrial.json`) preservando artículo/procedimiento y metadatos. |
| **Cadena de Embeddings Vectoriales** | Vectores densos de 768 dimensiones generados mediante Google GenAI SDK (`gemini-embedding-001` → `gemini-embedding-2` → `text-embedding-004`) con respaldo local determinista basado en normalización Unicode NFKD. |
| **Umbral de Similitud Coseno** | Filtro de relevancia semántica configurado en `0.40` (modo Cloud) / `0.10` (Fallback Local) y ajustable vía `SIMILARITY_THRESHOLD` (rango operativo `0.40–0.65`). |
| **Supabase + pgvector** | PostgreSQL en nube con extensión `pgvector` (índice HNSW y RPC `match_nexus_chunks`) acoplado a un `Memory Fallback Store` local. |
| **Server-Sent Events (SSE)** | Protocolo HTTP unidireccional (`text/event-stream` en `/api/chat/stream`) para streaming progresivo token por token. |
| **Product Backlog Canónico (`FGAP040`)** | Catálogo oficial de **9 Épicas (`EP01`–`EP09`) y 44 Historias de Usuario (`HU01`–`HU44`)** con trazabilidad 100% hacia el Acta v1.2. |
| **Definition of Done (DoD) y BDD** | Criterios verificables en Gherkin (`Dado-Cuando-Entonces`) y lista de calidad técnica obligatoria para aceptar un incremento (`FGAP050`). |
| **Solicitud de Cambio (`FGAP090`)** | Instrumento SBOK® Cap. 6 para evaluar cambios emergentes (`SC-001`, `SC-002`, `SC-003`) sin desestabilizar el Sprint Goal en curso. |
| **Registro de Riesgos (`FGAP100`)** | Matriz SBOK® Cap. 7 de Probabilidad × Impacto y seguimiento de exposición residual (`R-01` a `R-08`). |

---

## 4. Registro de Decisiones Arquitectónicas (ADRs)
Las decisiones formales se mantienen en [`docs/adr/`](docs/adr/):
* **[ADR-001](docs/adr/ADR-001-alcance-corpus-sin-silabos.md):** Alcance del corpus documental (TUPA 2022, Reglamento PPP y FUT; diferimiento temporal de sílabos).
* **[ADR-002](docs/adr/ADR-002-autenticacion-local-fases-3-4.md):** Perfil estudiantil validado en cliente (`@uns.edu.pe`, código 10 dígitos, DNI) en Fases 3–4 hacia Supabase Auth en Fases 5–6.
* **[ADR-003](docs/adr/ADR-003-streaming-sse-chat.md):** Streaming de respuestas en tiempo real mediante Server-Sent Events (`/api/chat/stream`) y memoria conversacional (`HU19`).
* **[ADR-004](docs/adr/ADR-004-persistencia-atomica-tramites.md):** Persistencia atómica concurrente (`os.replace` + `fsync` + `threading.Lock`) para expedientes FUT y feedback `HU20`.
* **[ADR-005](docs/adr/ADR-005-frontend-es6-modular-vs-nextjs.md):** Adopción de Frontend Modular HTML5/CSS3 (Tailwind) + JavaScript ES6 nativo en lugar de Next.js/Shadcn UI.
* **[ADR-006](docs/adr/ADR-006-fuente-unica-catalogo-tupa.md):** Fuente Única de Verdad (SSOT) del Catálogo TUPA 2022 (`data/processed/tupa_2022_procedimientos.json`) para Chat RAG, Backend y Frontend.
* **[ADR-007](docs/adr/ADR-007-repositorio-unificado-git-seguridad.md):** Unificación del repositorio técnico (`src/`, `data/`, `docs/`, `archive/`), eliminación de `sys.path` hacks y control Git con `.gitignore` estricto.
* **[ADR-008](docs/adr/ADR-008-metodologia-estimacion-afinidad-y-trazabilidad.md):** Adopción formal de Estimación por Afinidad (`S=3 SP/10 h`, `M=5 SP/16 h`, `L=8 SP/24 h`, `XL=13 SP/40 h`), referencia SBOK® 4.ª ed. (2022) y trazabilidad exacta entre EDT, Cronograma y Burndown Charts.
