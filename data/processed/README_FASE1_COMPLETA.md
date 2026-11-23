# REPORTE DE CIERRE Y COMPLETITUD: FASE 1 (NEXUS IA)

**Proyecto:** Sistema Web Institucional con Chatbot IA y RAG para Ingeniería Agroindustrial  
**Institución:** Universidad Nacional del Santa (UNS) - Ciclo VIII (2026-II)  
**Ubicación de Fuentes:** `C:\Users\KENNETH\Documents\Universidad\VIII Octavo Ciclo\Ingenieria de Software II\Proyecto\Fase 1`  
**Directorio de Procesamiento:** `Fase 1\procesado`

---

## 1. Resumen Ejecutivo de la Fase 1

En estricto cumplimiento con el diagrama de arquitectura y flujo metodológico de Nexus IA, se ha completado al 100% el procesamiento, extracción OCR, normalización semántica, estructuración y etiquetado de metadatos de los documentos oficiales disponibles de la Escuela Profesional de Ingeniería Agroindustrial:

| Documento Fuente                                            | Formato Original         | Estado Procesamiento             | Resultado Estructurado                                   |
| :---------------------------------------------------------- | :----------------------- | :------------------------------- | :------------------------------------------------------- |
| **`fut_uns_2019.pdf`**                                      | PDF Digital (1 pág.)     | Parseo de campos y casillas      | `fut_catalog_schema.json` (35 trámites mapeados)         |
| **`Reglamento de Prácticas Preprofesionales de la FI.pdf`** | PDF Escaneado (7 págs.)  | OCR nativo WinRT + Normalización | `reglamento_ppp_clean.json` (19 artículos clave)         |
| **`tupa_2022.pdf`**                                         | PDF Escaneado (14 págs.) | OCR nativo WinRT + Clasificación | `tupa_2022_procedimientos.json` (15 trámites frecuentes) |

---

## 2. Artefactos Entregables Generados en `Fase 1\procesado\`

1. **`fut_catalog_schema.json`:**  
   Esquema JSON estandarizado con la estructura completa de campos que requiere el FUT (destinatario, datos de filiación, petitorio, fundamentación) y el catálogo categorizado de las 35 casillas de trámites para autocompletado en la **Fase 4**.
2. **`reglamento_ppp_clean.json`:**  
   Transcripción fidedigna y normalizada en español limpio de los artículos y capítulos del Reglamento de Prácticas Preprofesionales aprobado por R.R. N.° 026-92-UNS, detallando el requisito de los **140 créditos aprobados**, **360 horas mínimas**, el plazo de **30 días de entrega de informe** y la expedición de la **Carta de Presentación**.
3. **`tupa_2022_procedimientos.json`:**  
   Catálogo digital estructurado de los trámites estudiantiles más demandados (reserva de matrícula, reanudación, rectificación, constancia de egresado, certificados de estudios, convalidaciones, grados y títulos) con sus requisitos oficiales, costos, plazos en días hábiles y dependencias.
4. **`corpus_fase1_agroindustrial.json`:**  
   Corpus integral de **35 Chunks Semánticos** preformateados con metadatos (`carrera`: 'Ingeniería Agroindustrial', `tipo_documento`, `identificador_normativo`, `palabras_clave`, `tokens_estimados`). Este archivo es el insumo directo para generar los embeddings vectoriales en **Fase 2 (Supabase pgvector)**.

---

## 3. Estado de Alineación Técnica frente al Diagrama

- **OCR y Normalización (Escáner & Filtro):** COMPLETADO.
- **Limpieza de Caracteres y Conversión Digital:** COMPLETADO.
- **Fragmentación Semántica (Chunking):** COMPLETADO (35 fragmentos).
- **Etiquetado de Metadatos (Carrera, Ciclo, Tipo):** COMPLETADO.
