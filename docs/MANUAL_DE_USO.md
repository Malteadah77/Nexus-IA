# NEXUS IA: MANUAL DE USUARIO Y GUÍA DE OPERACIÓN DEL SISTEMA
**Sistema Web Institucional con Chatbot de IA Generativa y RAG para la Orientación Académica y Gestión de Trámites Estudiantiles**  
**Escuela Profesional de Ingeniería Agroindustrial – Facultad de Ingeniería — Universidad Nacional del Santa (UNS)**  
**Código de Proyecto:** `PY-AGRO-2026-C5` | **Versión:** `2.1.0` (Fases 1 a 4 — Sprints 1, 2 y 3 Completados) | **Fecha:** Noviembre 2026

---

## 1. INTRODUCCIÓN Y ALCANCE OPERATIVO (UNIDAD II — 65% ACUMULADO)

**Nexus IA v2.1** consolida las **Fases 1, 2, 3 y 4** del proyecto bajo una arquitectura limpia, modular y verificada:
1. **Chat de Orientación IA con RAG, Streaming SSE (`ADR-03`), Memoria Conversacional (`HU19`) y Valoración 👍/👎 (`HU20`):** Responde consultas en lenguaje natural sobre el Reglamento de PPP (`R.R. N.° 026-92-UNS`) y el TUPA 2022 (`Res. N.° 766-2022-CU-R-UNS`) con citas verificables y cero alucinaciones.
2. **Compendio Normativo Interactivo:** Explorador con filtros por categoría y búsqueda instantánea del Reglamento de Prácticas Preprofesionales.
3. **Asistente Interactivo FUT (Wizard 3 Pasos) + PDF Vectorial (`ReportLab`):** Consume dinámicamente el catálogo oficial TUPA 2022 desde la Fuente Única de Verdad (`data/processed/tupa_2022_procedimientos.json`), autocompleta el perfil UNS, despliega datos de empresa receptora para la **Carta PPP (Procedimiento N.° 18, `SC-002`)** y genera el PDF oficial listo para firma.
4. **Historial y Seguimiento de Expedientes (`EXP-2026-AGRO-XXXX`):** Persistencia atómica concurrente (`ADR-04`) y línea de tiempo gráfica (`BORRADOR → ENVIADO_MESA_PARTES → EN_EVALUACION → APROBADO / OBSERVADO`).

---

## 2. ARQUITECTURA UNIFICADA DEL SISTEMA (v2.1)

```text
+---------------------------------------------------------------------------------------+
|                      INTERFAZ WEB MODULAR (src/frontend/)                             |
|  * HTML5 + CSS3 Modular (Tailwind CSS + Tokens Burdeos UNS #943735) + JS ES6 Nativo   |
|  * [1] Chat IA (SSE + HU19 + HU20) | [2] Compendio PPP | [3] Wizard FUT | [4] Trámites|
+-------------------------------------------+-------------------------------------------+
                                            | HTTP REST / SSE Stream / PDF Bytes
                                            v
+---------------------------------------------------------------------------------------+
|                   BACKEND PYTHON FASTAPI (src/backend/app/main.py)                    |
|  * Puerto 8000 (uvicorn app.main:app --host 127.0.0.1 --port 8000)                    |
|  * Chat RAG:      POST /api/chat  |  POST /api/chat/stream (SSE + history HU19)       |
|  * Feedback HU20: POST /api/chat/feedback  |  GET /api/chat/feedback/stats            |
|  * Catálogo TUPA: GET  /api/tramites/catalogo (SSOT JSON Res. 766-2022-CU-R-UNS)      |
|  * Expedientes:   GET  /api/tramites | POST /api/tramites/crear | PATCH /{id}/estado  |
|  * FUT PDF:       POST /api/tramites/fut-pdf | GET /api/tramites/{id}/pdf             |
+-----------------------+---------------------------------------+-----------------------+
                        |                                       |
                        v                                       v
+----------------------------------------+   +------------------------------------------+
|     MOTOR RAG DUAL (app/rag/)          |   |   TRÁMITES Y PDF (app/tramites/)         |
|  * 35 Chunks (data/processed/)         |   |  * ReportLab Vectorial (FUT UNS)         |
|  * Google Gemini API + NFKD Fallback   |   |  * Persistencia Atómica (data/runtime/)  |
|  * Supabase pgvector HNSW + RAM Store  |   |  * Catálogo SSOT (tupa_2022_...json)     |
+----------------------------------------+   +------------------------------------------+
```

---

## 3. REQUISITOS E INSTALACIÓN
* **Sistema Operativo:** Windows 10/11, Linux o macOS.
* **Python:** 3.10 o superior.
* **Instalación reproducible:**
  ```powershell
  pip install -r src/backend/requirements.txt
  ```
* **Variables de entorno (opcional para modo Cloud):** Copiar `src/backend/.env.example` a `src/backend/.env` e ingresar `GEMINI_API_KEY`, `SUPABASE_URL` y `SUPABASE_KEY`. *(El archivo `.env` está excluido de Git en `.gitignore`).*

---

## 4. PUESTA EN MARCHA Y APAGADO

### Inicio en 1 Clic (Recomendado)
Ejecuta **`iniciar_nexus.bat`** en la raíz de `Proyecto/`. El script verifica Python, libera el puerto `8000`, inicia `uvicorn app.main:app` desde `src/backend/`, espera a `/api/health` y abre **`http://localhost:8000`**.

### Inicio Manual por Terminal
```powershell
cd src/backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```
* **Portal Web:** `http://localhost:8000`
* **Swagger UI:** `http://localhost:8000/docs`

### Apagado Completo
Ejecuta **`detener_nexus.bat`** en la raíz de `Proyecto/` para cerrar Uvicorn y liberar el puerto `8000`.

---

## 5. GUÍA DE DEMOSTRACIÓN EN VIVO (EVALUACIÓN UNIDAD II — 24/11/2026)

| N.° | Módulo / Historia | Acción a Realizar | Resultado Esperado |
| :---: | :--- | :--- | :--- |
| **1** | **Chat IA + Citas (`HU15–17`)** | Preguntar *"¿Cuántos créditos necesito para iniciar mis prácticas?"* | Respuesta en streaming SSE citando **140 créditos / 8vo ciclo (`Art. 15`, R.R. 026-92-UNS)** con tarjetas de sustento. |
| **2** | **Seguimiento (`HU19`)** | Preguntar enseguida *"¿y cuántas horas dura?"* | Mantiene contexto PPP y responde **360 horas / 3 meses (`Art. 16`)**. |
| **3** | **Feedback (`HU20`)** | Pulsar botón 👍 (**Útil**) debajo de la respuesta | Se resalta en verde y se persiste en `/api/chat/feedback` (verificable en `/api/chat/feedback/stats`). |
| **4** | **Asistente FUT (`HU22–29`, `SC-002`)** | Elegir *Proc. N.° 18: Carta de Presentación PPP*, ingresar empresa y generar PDF | Se descarga `FUT_EXP-2026-AGRO-XXXX_18.pdf` vectorial con membrete UNS y datos de empresa. |
| **5** | **Seguimiento (`HU30`, `HU33`)** | Abrir pestaña *Seguimiento de Trámites* y pulsar *Avanzar Etapa* | El timeline transiciona `BORRADOR → ENVIADO_MESA_PARTES → EN_EVALUACION → APROBADO` con copia PDF descargable. |

---

## 6. CATÁLOGO DE ENDPOINTS REST

| Método | Endpoint | Propósito |
| :---: | :--- | :--- |
| `GET` | `/api/health` | Estado del servidor, chunks indexados, conexión Supabase, modelo de embeddings y procedimientos TUPA. |
| `POST` | `/api/chat` | Consulta RAG síncrona con soporte de historial conversacional (`history`). |
| `POST` | `/api/chat/stream` | Consulta RAG con streaming SSE progresivo y soporte de historial (`HU19`). |
| `POST` | `/api/chat/feedback` | Registro atómico de valoración `up`/`down` de respuestas del chatbot (`HU20`). |
| `GET` | `/api/chat/feedback/stats` | Métricas de satisfacción del asistente (`total`, `util`, `no_util`, `%`). |
| `GET` | `/api/tramites/catalogo` | Catálogo TUPA 2022 unificado (SSOT) con requisitos, tasas y plazos reales. |
| `GET` | `/api/tramites` | Lista expedientes registrados (opcional filtro `?codigo=`). |
| `POST` | `/api/tramites/crear` | Crea y persiste un expediente `EXP-2026-AGRO-XXXX` de forma atómica. |
| `PATCH` | `/api/tramites/{expediente_id}/estado` | Actualiza el estado administrativo del expediente en la línea de tiempo. |
| `POST` | `/api/tramites/fut-pdf` | Genera y descarga el PDF oficial del FUT al vuelo en memoria (`BytesIO`). |
| `GET` | `/api/tramites/{expediente_id}/pdf` | Descarga copia PDF del expediente solicitado. |

---

## 7. EQUIPO SCRUM OFICIAL — GRUPO C5 (INGENIERÍA DE SOFTWARE II)
* **Murriel Zarzosa, Kenneth Alessandro** — Product Owner
* **Gonzales Montalvo, Abel Jorge** — Scrum Master
* **Alejos Ponce, Erick Segundo** — Developer
* **Docente:** Dr. Ing. Alfredo Daza Vergaray | **Semestre:** 2026-II — Universidad Nacional del Santa
