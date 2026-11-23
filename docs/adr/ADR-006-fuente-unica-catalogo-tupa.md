# ADR-006: Fuente Única de Verdad (SSOT) para el Catálogo TUPA 2022

* **Estado:** Aceptado e Implementado
* **Fecha:** Noviembre 2026
* **Responsables:** Kenneth Murriel (PO), Erick Alejos (Dev)

## Contexto
La auditoría técnica reveló tres copias independientes y contradictorias del catálogo TUPA 2022 (`rag_engine.py`, `tramites_service.py` y `js/data/tupa.js`), provocando discrepancias visibles (p. ej., Carta PPP aparecía como Procedimiento N.° 16 gratuito en el chat vs. N.° 18 con tasa en el Wizard, y Bachiller marcaba 15 días en vez de 30 días).

## Decisión
Establecer `data/processed/tupa_2022_procedimientos.json` (extraído de la `Res. N.° 766-2022-CU-R-UNS`) como **única fuente de verdad**:
1. `TramitesService` carga dinámicamente plazos, tasas, requisitos y calificaciones desde ese JSON.
2. `RAGEngine` genera su respuesta general del TUPA mediante `build_tupa_summary_markdown()` a partir del mismo catálogo.
3. El frontend hidrata `state.tupaCatalog` desde `GET /api/tramites/catalogo` al iniciar (conservando `tupa.js` sincronizado únicamente como respaldo offline).

## Consecuencias
* **Positivas:** Coherencia garantizada del 100% entre Chat RAG, Wizard FUT, PDFs generados y documentación normativa.
