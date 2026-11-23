# ADR-004: Persistencia Concurrente Atómica para Expedientes FUT y Feedback

* **Estado:** Aceptado e Implementado
* **Fecha:** Noviembre 2026
* **Responsables:** Erick Alejos (Dev)

## Contexto
La escritura directa a archivos JSON locales (`tramites_store.json`, `chat_feedback_store.json`) sin exclusión mutua expone los datos a corrupción ante peticiones concurrentes o cierres inesperados.

## Decisión
Proteger toda mutación en `TramitesService` y `FeedbackService` mediante `threading.Lock()` combinado con escritura atómica transaccional (escritura en archivo `.tmp`, `flush()`, `os.fsync()` y reemplazo atómico vía `os.replace()`), validando además el conjunto cerrado de estados permitidos (`BORRADOR`, `ENVIADO_MESA_PARTES`, `EN_EVALUACION`, `APROBADO`, `OBSERVADO`).

## Consecuencias
* **Positivas:** Cero pérdida o corrupción de expedientes y valoraciones en ejecución concurrente, verificado en suite unitaria.
