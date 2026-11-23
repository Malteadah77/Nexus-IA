# ADR-003: Streaming de Respuestas en Chat vía Server-Sent Events (SSE) y Memoria Conversacional

* **Estado:** Aceptado e Implementado
* **Fecha:** Noviembre 2026
* **Responsables:** Erick Alejos (Dev), Abel Gonzales (SM)

## Contexto
Las llamadas HTTP síncronas al LLM en la nube introducen latencias totales de 2.7 a 4.8 segundos (cercanas al límite de 5.0 s del DoD), y las consultas de seguimiento (`HU19`) perdían el tema previo si no se enviaba historial.

## Decisión
Exponer `/api/chat/stream` mediante Server-Sent Events (`text/event-stream`) con fallback síncrono automático a `/api/chat`, e inyectar los últimos 6 turnos de conversación (`history`) tanto en el enriquecimiento de la consulta de recuperación vectorial como en el prompt del LLM.

## Consecuencias
* **Positivas:** Tiempo percibido al primer token `< 1.0 s`, experiencia fluida tipo mensajería y respuestas coherentes ante repreguntas cortas (ej. *"¿y cuántas horas dura?"*).
