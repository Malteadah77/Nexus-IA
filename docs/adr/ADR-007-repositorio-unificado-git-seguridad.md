# ADR-007: Unificación de Repositorio Técnico, Eliminación de `sys.path` Hacks y Control Git Seguro

* **Estado:** Aceptado e Implementado
* **Fecha:** Noviembre 2026
* **Responsables:** Abel Gonzales (SM), Erick Alejos (Dev)

## Contexto
El código ejecutable estaba fragmentado entre `Fase 1/`, `Fase 2/`, `Fase 4/` y `NexusIA-Web/` enlazados con `sys.path.append("../Fase 4")`; no existía repositorio Git, `.gitignore` ni `requirements.txt`, y el archivo `.env` con credenciales reales convivía junto a copias comprimidas `.rar`.

## Decisión
1. Consolidar el sistema ejecutable en un paquete limpio `src/backend/` (`app/paths.py`, `app/rag/`, `app/tramites/`, `sql/`, `tests/`) + `src/frontend/` + `data/` (`raw/`, `processed/`, `runtime/`).
2. Centralizar la documentación en `docs/` (incluyendo `docs/entregas_academicas/Sem1y2–Sem8` y `docs/adr/`) y archivar los prototipos obsoletos en `archive/`.
3. Crear `src/backend/requirements.txt` y `.gitignore` estricto excluyendo `.env`, `__pycache__/`, `*.log`, `*.rar`, `~$*` y `_backup_originales/`, inicializando Git con un commit limpio (`RNF-5`).

## Consecuencias
* **Positivas:** Código portable y listo para despliegue Cloud en Sprint 5 (Render + Supabase), credenciales protegidas y separación clara entre producto de software y entregables académicos.
