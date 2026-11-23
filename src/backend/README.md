# NEXUS IA - FASE 2: ARQUITECTURA RAG (MOTOR IA)
**E.P. Ingeniería Agroindustrial - Universidad Nacional del Santa (UNS)**  
**Proyecto:** PY-AGRO-2026-C5 | **Equipo:** Grupo C5

---

## 1. Componentes Técnicos Implementados

| Archivo | Rol en la Arquitectura | Descripción |
| :--- | :--- | :--- |
| `schema_pgvector.sql` | Base de Datos Vectorial | DDL para habilitar `vector`, tabla `nexus_knowledge_chunks`, índice `HNSW` y función RPC `match_nexus_chunks`. |
| `seed_pgvector_chunks.sql` | Semilla Vectorizada | Script SQL autogenerado con los 35 chunks de Fase 1 vectorizados en 768 dimensiones listos para ejecutar en Supabase. |
| `embeddings_service.py` | Servicio de Embeddings | Generador vectorial de 768 dimensiones. Conexión nativa con `text-embedding-004` (Google GenAI) y fallback semántico determinista local. |
| `vector_store.py` | Almacén Híbrido | Cliente de persistencia dual: Supabase pgvector en la nube y fallback en memoria con producto punto/similitud de coseno. |
| `rag_engine.py` | Motor RAG & Prompt Engineering | Orquestador con System Prompt de Cero Alucinaciones, umbral adaptativo, inyección de contexto y citación estricta de fuentes. |
| `main.py` | API Backend (FastAPI) | Endpoints REST (`/api/chat`, `/api/search`, `/api/health`, `/api/ingest`) con CORS habilitado para frontend Next.js. |
| `test_rag_pipeline.py` | Suite de Pruebas Automatizadas | 5 casos de prueba de control que validan precisión de requisitos, citas oficiales y rechazo fuera de dominio. |

---

## 2. Puesta en Marcha Rápida

### Opción A: Ejecución Local Inmediata
```bash
# 1. Ejecutar la suite de pruebas automatizadas
python test_rag_pipeline.py

# 2. Iniciar el servidor API FastAPI
uvicorn main:app --reload --port 8000
```
* Documentación interactiva Swagger UI: `http://localhost:8000/docs`
* Endpoint de verificación de salud: `http://localhost:8000/api/health`

### Opción B: Conexión con Supabase Cloud
1. En tu proyecto de Supabase, abre el **SQL Editor** y ejecuta `schema_pgvector.sql`.
2. Para cargar los 35 chunks vectorizados de una sola vez, ejecuta `seed_pgvector_chunks.sql`.
3. En tu archivo `.env`, ingresa tus credenciales:
```env
SUPABASE_URL=https://<tu-proyecto>.supabase.co
SUPABASE_KEY=<tu-service-role-o-anon-key>
GEMINI_API_KEY=<tu-api-key-de-gemini>
```

---

## 3. Endpoints Principales

### `POST /api/chat`
* **Request:**
```json
{
  "question": "¿Cuántos créditos necesito para iniciar mis prácticas preprofesionales?"
}
```
* **Response:**
```json
{
  "answer": "Las Prácticas Preprofesionales deben realizarse obligatoriamente por los alumnos a partir del 8vo ciclo o habiendo acumulado al menos 140 créditos según plan curricular...\n\n[Fuente: Reglamento de Prácticas Preprofesionales de la Facultad de Ingeniería (UNS), Artículo 15]",
  "sources": [
    {
      "chunk_id": "CHUNK_PPP_012",
      "fuente": "Reglamento de Prácticas Preprofesionales de la Facultad de Ingeniería (UNS)",
      "identificador_normativo": "Artículo 15",
      "titulo": "Requisitos para Iniciar las Prácticas Preprofesionales",
      "similarity": 0.4017
    }
  ],
  "confidence": 0.4017,
  "is_out_of_domain": false,
  "latency_ms": 1.25
}
```
