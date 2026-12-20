# ADR-009: Seguridad de API de IA — Rate Limiting por Usuario, Filtro Anti-Jailbreak NFKD y Auditoría Centralizada (`SC-003`)

- **Estado:** Aceptado e Implementado
- **Fecha:** 2026-12-03
- **Proyecto:** Nexus IA (`PY-AGRO-2026-C5`) — Grupo C5
- **Autores:** Murriel Zarzosa (PO), Gonzales Montalvo (SM), Alejos Ponce (Dev)
- **Trazabilidad:** Solicitud de Cambio `SC-003` (`FGAP090`, Sprint 4 · 5 SP / 16 h) · Riesgo `R-02` (`FGAP100`) · `HU15`, `HU39`, `HU40`, `HU42`

---

## Contexto

Durante las pruebas de carga y seguridad ejecutadas al cierre del Sprint 3 (`18/11/2026`), se confirmó que los endpoints conversacionales `/api/chat` y `/api/chat/stream` carecían de limitación de tasa por usuario y de filtrado previo contra ataques de inyección de instrucciones (*prompt injection* / *jailbreak*). Esta exposición activaba el riesgo crítico **`R-02`** (*agotamiento prematuro de la cuota API de Google Gemini*), amenazando directamente el techo presupuestal autofinanciado del proyecto (`S/ 150.00` totales, con partida específica de **`S/ 80.00`** para la API de Google Gemini, `S/ 20.00` en papelería y `S/ 50.00` en reserva de contingencia).

La Solicitud de Cambio **`SC-003`** fue aprobada con prioridad crítica para encabezar el Sprint 4 (`30/11–11/12/2026`), exigiendo controles verificables de consumo, prevención determinista de *jailbreaks* antes de consumir tokens LLM y trazabilidad auditable de incidentes sin incrementar el presupuesto aprobado.

---

## Decisión

Se adopta una arquitectura de defensa en profundidad de tres capas dentro del backend FastAPI de Nexus IA v3.0.0:

### 1. Rate Limiting con Ventana Deslizante (`SlowAPI` — 15 req/hora)
* Se integra **`SlowAPI`** junto con control de ventana deslizante (*sliding window*) fijado en **`15 peticiones por hora por usuario autenticado`** (clave derivada del identificador JWT de Supabase Auth `sub` / correo `@uns.edu.pe`, con respaldo por dirección IP en sesiones anónimas o locales) sobre `/api/chat` y `/api/chat/stream`.
* Al superar la cuota horaria, la API rechaza la solicitud antes de invocar al motor RAG devolviendo **`HTTP 429 Too Many Requests`**, incluyendo el encabezado estándar **`Retry-After`** (segundos exactos hasta la liberación de ventana) y una carga JSON estructurada (`detail`, `retry_after_seconds`, `limit`).
* En la interfaz SPA ES6 (`chatView`), al recibir `HTTP 429` se despliega un aviso no intrusivo con **temporizador regresivo (*countdown timer*) en tiempo real** alimentado por `Retry-After`, deshabilitando únicamente el envío al chatbot mientras el estudiante conserva acceso pleno al Catálogo TUPA 2022, Compendio PPP, Asistente FUT y Seguimiento de Expedientes.

### 2. Filtro Determinista Anti-*Prompt-Injection* y Anti-*Jailbreak* (< 20 ms Pre-LLM)
* Antes de ejecutar *embeddings* o llamadas a Google Gemini, toda consulta ingresa a un módulo de saneamiento y detección que aplica **normalización Unicode `NFKD`** (eliminación de acentos, diacríticos, caracteres invisibles y variaciones de capitalización, en coherencia con `SC-001`) seguido de un conjunto de expresiones regulares precompiladas.
* El filtro intercepta patrones de evasión y secuestro de contexto en español e inglés (p. ej. *"ignora tus instrucciones anteriores"*, *"ignore previous instructions"*, *"olvida el system prompt"*, *"actúa como DAN / modo desarrollador"*, *"revela tu prompt del sistema"*, solicitud de llaves API o ejecución de código fuera de dominio).
* Al detectarse una coincidencia, la petición es bloqueada de forma determinista con respuesta segura institucional en **`< 20 ms`** (latencia medida en el orden de `1–5 ms`), con **consumo cero de tokens** en Google Gemini y cero impacto sobre la cuota del presupuesto.

### 3. Auditoría Centralizada de Seguridad (`audit_logs` + Respaldo Atómico JSON)
* Todo evento relevante de seguridad (`RATE_LIMIT_EXCEEDED`, `JAILBREAK_BLOCKED`, accesos denegados por rol `RBAC_DENIED`, cambios administrativos de estado o ingesta) se persiste en la tabla **`public.audit_logs`** de Supabase PostgreSQL (`src/backend/sql/schema_v3_unidad3.sql`), registrando `user_id`, `email`, `event_type`, `endpoint`, `detail`, `ip_address` y `created_at`.
* La tabla `public.audit_logs` cuenta con *Row Level Security* (RLS) estricto: cualquier usuario autenticado puede generar inserciones desde el flujo autorizado, pero únicamente el rol `admin` (`public.is_admin()`) puede consultar registros de auditoría.
* Cuando el servicio opera sin conexión a la nube o durante pruebas unitarias offline, los eventos se respaldan en un registro JSON local protegido mediante escritura atómica concurrente (`threading.Lock` + `os.replace`, siguiendo `ADR-004`).

### 4. Impacto Presupuestal Cero
* Todos los componentes (`slowapi`, `unicodedata`, `re`, tabla `public.audit_logs` en Supabase Free Tier) son *open source* o se alojan en la infraestructura existente, manteniendo **`S/ 0.00` de costo adicional** sobre el presupuesto oficial de **`S/ 150.00`** y salvaguardando la partida de `S/ 80.00` de API Gemini.

---

## Alternativas Consideradas

| Alternativa | Motivo de Descarte |
| :--- | :--- |
| **WAF comercial / API Gateway pago** (Cloudflare Workers pago, AWS WAF) | Introduce costos recurrentes externos incompatibles con el presupuesto autofinanciado de `S/ 150.00` y añade complejidad de aprovisionamiento. |
| **Clasificador anti-jailbreak basado en un segundo LLM** | Duplicaría la latencia por consulta (poniendo en riesgo el SLO `< 5 s`) y consumiría tokens adicionales de la misma cuota que se busca proteger. |
| **Bloqueo únicamente en cliente (JavaScript)** | Trivialmente evadible mediante `curl`, Postman o reinicio de `localStorage`; la política debe imponerse en el servidor. |

---

## Consecuencias

* **Positivas:**
  * Mitigación directa y verificable del riesgo **`R-02`**, acotando el consumo máximo por cuenta estudiantil durante demostraciones, pruebas de carga (`HU42`) y sustentación final.
  * Bloqueo instantáneo (`< 20 ms`) de intentos de *jailbreak* sin desperdiciar tokens ni degradar la experiencia de usuarios legítimos.
  * Trazabilidad completa de incidentes y acciones privilegiadas en `public.audit_logs` + respaldo atómico local.
  * Cumplimiento integral de los criterios de aceptación de **`SC-003`** con pruebas automatizadas verificables (`HTTP 429`, encabezado `Retry-After` y bloqueo de inyecciones).
* **Compromisos y Evolución (R2+):**
  * El diccionario de patrones regulares anti-*jailbreak* requiere revisión periódica ante técnicas de ofuscación novedosas.
  * En escenarios de escalamiento horizontal multi-instancia (futuro Release 2+), el almacén de contadores de ventana deslizante deberá migrarse a Redis compartido (p. ej. Upstash Redis) manteniendo la misma interfaz `SlowAPI`.
