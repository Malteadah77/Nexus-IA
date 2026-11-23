# ADR-005: Adopción de Frontend Modular HTML5/CSS3/JS ES6 en Lugar de Next.js + Shadcn UI

* **Estado:** Aceptado e Implementado
* **Fecha:** Noviembre 2026
* **Responsables:** Equipo Scrum Grupo C5

## Contexto
Los documentos iniciales proyectaban Next.js + TypeScript + Shadcn UI y un primer prototipo en `Fase 3` empleó `@babel/standalone` en un único archivo HTML, generando bloqueos de renderizado y complejidad de compilación innecesaria para el entorno de demostración académica.

## Decisión
Adoptar una SPA modular en **HTML5 + CSS3 (Tailwind CSS + design tokens UNS `#943735`) + JavaScript ES6 nativo** (`src/frontend/`, separada en `api/`, `components/`, `views/`, `state/`, `utils/`) servida directamente por FastAPI, y actualizar toda la documentación académica (`Sem1y2`–`Sem8`) y el DoD para reflejar con total honestidad esta arquitectura.

## Consecuencias
* **Positivas:** Arranque en 1 clic (`iniciar_nexus.bat`) en un solo proceso, carga instantánea sin compilador en cliente y mantenimiento limpio por módulos.
* **Mitigación:** La ausencia de TypeScript se compensa con validación estricta Pydantic en FastAPI y aislamiento de capas API/Estado en ES6.
