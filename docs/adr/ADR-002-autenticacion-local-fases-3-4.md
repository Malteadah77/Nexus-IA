# ADR-002: Esquema de Identidad Local Validada en Fases 3–4 hacia Supabase Auth en Fases 5–6

* **Estado:** Aceptado
* **Fecha:** Noviembre 2026
* **Responsables:** Kenneth Murriel (PO), Erick Alejos (Dev)

## Contexto
La integración directa con el directorio institucional LDAP/matrícula de la UNS se encuentra fuera del alcance académico del prototipo (Acta de Constitución v1.2, Sección 5). Sin embargo, el Asistente FUT requiere datos veraces y bien formateados del estudiante para autocompletar solicitudes.

## Decisión
En las Fases 3 y 4 se implementa un perfil estudiantil persistido localmente (`localStorage`) con validación estricta en cliente de código universitario UNS (10 dígitos), DNI (8 dígitos) y correo institucional (`@uns.edu.pe`), preparando la evolución hacia autenticación JWT/roles (`Supabase Auth`) en las Fases 5 y 6 (Sprints 4–5).

## Consecuencias
* **Positivas:** Demostración fluida sin dependencias externas de directorio universitario y autocompletado inmediato en el Wizard FUT.
* **Negativas:** No provee aislamiento multi-dispositivo aún; queda planificado bajo `EP01`/`EP09` para Unidad III.
