# NEXUS IA — Plataforma Institucional con Chatbot RAG y Gestión FUT

**Código del Proyecto:** `PY-AGRO-2026-C5` · **Versión:** `2.1.0`  
**Organización Beneficiaria:** Escuela Profesional de Ingeniería Agroindustrial — Universidad Nacional del Santa (UNS)  
**Asignatura:** Ingeniería de Software II (VIII Ciclo, Semestre 2026-II) — Dr. Ing. Alfredo Daza Vergaray

---

## Equipo Scrum (Grupo C5)
* **Product Owner:** Murriel Zarzosa, Kenneth Alessandro
* **Scrum Master:** Gonzales Montalvo, Abel Jorge
* **Developer:** Alejos Ponce, Erick Segundo

---

## Características Principales (Sprints 1–3 · Fases 1–4)
1. **Chat de Orientación IA con RAG y Streaming SSE (`/api/chat/stream`):** Respuestas fundamentadas en el Reglamento de PPP (`R.R. N.° 026-92-UNS`) y el TUPA 2022 (`Res. N.° 766-2022-CU-R-UNS`) con citas normativas verificables, modo dual Cloud (Google Gemini + Supabase `pgvector`) y Fallback Local NFKD.
2. **Memoria Conversacional (`HU19`):** Mantiene contexto en preguntas de seguimiento enviando el historial reciente al motor de recuperación y generación.
3. **Valoración de Respuestas (`HU20`):** Botones 👍/👎 por respuesta persistidos de forma atómica en `/api/chat/feedback` y métricas en `/api/chat/feedback/stats`.
4. **Compendio Normativo Interactivo:** Explorador con buscador y filtros por categoría del Reglamento de PPP.
5. **Asistente FUT en 3 Pasos (Wizard) + PDF Vectorial:** Catálogo TUPA 2022 cargado desde una Fuente Única de Verdad (`data/processed/tupa_2022_procedimientos.json`), autocompletado del estudiante, bifurcación de empresa receptora para Carta PPP (`Procedimiento N.° 18`, `SC-002`) y generación de PDF oficial con **ReportLab**.
6. **Seguimiento de Expedientes (`EXP-2026-AGRO-XXXX`):** Persistencia atómica thread-safe (`threading.Lock` + `os.replace`) y línea de tiempo gráfica de estados (`BORRADOR → ENVIADO_MESA_PARTES → EN_EVALUACION → APROBADO / OBSERVADO`).

---

## Estructura del Repositorio
```text
Proyecto/
├── README.md                        # Esta guía principal
├── GLOSSARY.md                      # Glosario del dominio y línea base canónica
├── .gitignore                       # Protección estricta de .env, cachés, logs y backups
├── iniciar_nexus.bat                # Arranque en 1 clic (http://localhost:8000)
├── detener_nexus.bat                # Apagado seguro del servidor y liberación del puerto 8000
├── src/
│   ├── backend/                     # Paquete Python FastAPI (app/rag, app/tramites, sql, tests)
│   │   ├── requirements.txt
│   │   └── .env.example
│   └── frontend/                    # SPA modular HTML5 + CSS3 (Tailwind) + JS ES6 nativo
├── data/
│   ├── processed/                   # Corpus JSON de 35 chunks y catálogo TUPA único (SSOT)
│   └── runtime/                     # Almacenes locales en tiempo de ejecución
└── docs/
    ├── MANUAL_DE_USO.md             # Manual oficial de operación del sistema
    └── adr/                         # Architectural Decision Records (ADR-001 a ADR-008)
```
> *Nota:* Las entregas académicas Word/Excel/PDF (`docs/entregas_academicas/`), PDFs originales pesados (`data/raw/`), respaldos (`_backup_originales/`) y prototipos históricos (`archive/`) se mantienen únicamente en local mediante `.gitignore` para mantener el repositorio ligero y enfocado en el código fuente.

---

## Instalación y Puesta en Marcha

### 1. Instalar dependencias Python (3.10+)
```powershell
pip install -r src/backend/requirements.txt
```

### 2. Configurar variables de entorno (opcional para modo Cloud)
Copiar `src/backend/.env.example` a `src/backend/.env` y completar `GEMINI_API_KEY`, `SUPABASE_URL` y `SUPABASE_KEY`. *(Sin `.env`, el sistema opera en modo Fallback Local NFKD sin costo).*

### 3. Ejecutar en 1 clic
Haz doble clic en **`iniciar_nexus.bat`** (o manualmente desde `src/backend/`):
```powershell
cd src/backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```
* **Aplicación Web:** `http://localhost:8000`
* **Documentación Swagger:** `http://localhost:8000/docs`

### 4. Ejecutar suites de pruebas automatizadas
```powershell
python src/backend/tests/test_fase4_tramites.py
python src/backend/tests/test_rag_pipeline.py
```

---

## Documentación Relacionada
* [Manual de Uso Oficial](docs/MANUAL_DE_USO.md)
* [Glosario del Dominio y Línea Base](GLOSSARY.md)
* [Decisiones Arquitectónicas (ADRs)](docs/adr/)
