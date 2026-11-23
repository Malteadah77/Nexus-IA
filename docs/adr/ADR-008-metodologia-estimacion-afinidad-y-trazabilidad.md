# ADR-008: Adopción de Estimación por Afinidad y Trazabilidad de Métricas Scrum (SBOK 4.ª ed.)

- **Estado:** Aceptado
- **Fecha:** 2026-11-23
- **Proyecto:** Nexus IA (`PY-AGRO-2026-C5`) — Grupo C5
- **Autores:** Murriel Zarzosa (PO), Gonzales Montalvo (SM), Alejos Ponce (Dev)

## Contexto
La guía general del curso (*Guía de Estructura del Proyecto de Software Aplicando Scrum*, Semana 10/11) referencia *Planning Poker* como técnica ilustrativa de estimación. Sin embargo, el Equipo Scrum C5 (integrado por 3 miembros) ejecutó desde la Semana 5 (`FGAP050`) un proceso de **Estimación por Afinidad (*Affinity Estimation*)** mapeando tallas relativas (`S`, `M`, `L`, `XL`) a la serie modificada de Fibonacci (`3`, `5`, `8`, `13` Story Points) junto con una conversión de capacidad de equipo de `~3.1 horas-equipo / SP` verificada en los 3 *Burndown Charts* (`S1: 31 SP / 96 h`, `S2: 16 SP / 50 h`, `S3: 32 SP / 100 h`).

## Decisión
1. **Declarar oficialmente la Estimación por Afinidad** como única técnica de estimación ágil del proyecto en toda la documentación de Unidad II y III (Cap. II `2.6`, Cap. IV `4.4`, Anexo `H` y `FGAP110`), evitando declarar *Planning Poker* como técnica aplicada sin evidencia real.
2. **Establecer la escala de conversión única SP → Horas-equipo:** `S (3 SP) = 10 h`, `M (5 SP) = 16 h`, `L (8 SP) = 24 h`, `XL (13 SP) = 40 h`, manteniendo coherencia exacta entre `FGAP110` (EDT), `FGAP130` (Cronograma) y los 3 *Burndown Charts*.
3. **Estandarizar la referencia metodológica principal** en **SBOK® Guide (4.ª edición, 2022)** junto con **The Scrum Guide (Schwaber & Sutherland, 2020)**, y restringir el alcance del Informe de Unidad II (65 %) a las fases de Inicio, Planificación/Estimación e Implementación (excluyendo *Sprint Review* formal, Retrospectiva y Lanzamiento, reservados para la Unidad III).

## Consecuencias
- **Positivas:** 100 % de trazabilidad aritmética entre Product Backlog, EDT (`FGAP110`), Cronograma (`FGAP130`), Burndown Charts e Informe de Producto II Unidad; total honestidad metodológica ante la rúbrica de 20 puntos.
- **Compromisos:** Toda nueva historia o solicitud de cambio incorporada en los Sprints 4 y 5 (ej. `HU21`, `SC-003`, Panel Administrativo) deberá estimarse con la misma tabla `S/M/L/XL → SP → Horas`.
