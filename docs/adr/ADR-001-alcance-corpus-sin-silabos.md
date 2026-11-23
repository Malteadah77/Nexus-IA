# ADR-001: Alcance del Corpus Documental e Ingesta Diferida de Sílabos

* **Estado:** Aceptado
* **Fecha:** Octubre 2026 (revisado Noviembre 2026)
* **Responsables:** Kenneth Murriel (PO), Erick Alejos (Dev)

## Contexto
La visión inicial del proyecto contemplaba indexar tanto el marco normativo administrativo como los sílabos de los 10 ciclos de la E.P. de Ingeniería Agroindustrial. Al cierre de la Fase 1 se dispuso oficialmente de los PDFs del TUPA 2022 (`Res. N.° 766-2022-CU-R-UNS`), el Reglamento de Prácticas Preprofesionales (`R.R. N.° 026-92-UNS`) y el FUT 2019 (`R.R. N.° 587-2019-UNS`), pero no de los sílabos digitalizados oficiales de la carrera.

## Decisión
Concentrar el *Ground Truth* oficial en los 35 chunks semánticos curados de TUPA 2022, Reglamento PPP y FUT (`data/processed/corpus_fase1_agroindustrial.json`), y diferir la ingesta masiva de sílabos para fases posteriores cuando la escuela provea los documentos oficiales. Ante consultas sobre sílabos específicos, el motor RAG informa con transparencia el alcance actual y orienta hacia la Dirección de Escuela.

## Consecuencias
* **Positivas:** 100% de fidelidad normativa sin alucinaciones ni datos curriculares inventados.
* **Mitigación:** La arquitectura de ingesta (`app/rag/vector_ingest.py`) queda lista para incorporar sílabos en bloque sin cambios estructurales.
