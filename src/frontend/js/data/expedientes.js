export const EXPEDIENTE_SEQUENCE = [
  "BORRADOR",
  "ENVIADO_MESA_PARTES",
  "EN_EVALUACION",
  "APROBADO"
];

export const EXPEDIENTE_STAGES = [
  { key: "BORRADOR", label: "1. Borrador FUT", icon: "file-edit" },
  { key: "ENVIADO_MESA_PARTES", label: "2. Mesa de Partes", icon: "send" },
  { key: "EN_EVALUACION", label: "3. Evaluación Decanal", icon: "search" },
  { key: "APROBADO", label: "4. Aprobado / Emitido", icon: "check-circle" }
];

export const EXPEDIENTE_TRANSITION_NOTES = {
  ENVIADO_MESA_PARTES: {
    observacion: "Ingresado en Mesa de Partes Virtual UNS con firma digital del alumno",
    autor: "Mesa de Partes"
  },
  EN_EVALUACION: {
    observacion: "Expediente admitido a trámite. En revisión curricular por Comisión / Decanato",
    autor: "Comisión Académica"
  },
  APROBADO: {
    observacion: "Trámite resuelto favorablemente. Documento y proveído oficial emitido conforme.",
    autor: "Decanato"
  }
};

export const INITIAL_EXPEDIENTES = [
  {
    expediente_id: "EXP-2026-AGRO-0018",
    fecha_registro: "04/11/2026 10:15",
    codigo_estudiante: "0202114001",
    nombres_apellidos: "Murriel Zarzosa, Kenneth Alessandro",
    numero_tupa: 18,
    tramite_nombre: "Carta de Presentación para Prácticas Preprofesionales (PPP)",
    categoria: "Prácticas Preprofesionales",
    autoridad_destinatario: "Señor Presidente de la Comisión Permanente de PPP - Agroindustrial",
    empresa_receptora: "Agroindustrias del Santa S.A.C.",
    representante_empresa: "Ing. Roberto Sánchez Paredes (Gerente de Planta)",
    plazo_resolucion: "3 días hábiles",
    tasa_tupa: "Tasa Facultad según TUPA",
    estado_actual: "EN_EVALUACION",
    historial_estados: [
      { estado: "BORRADOR", fecha: "04/11/2026 10:15", observacion: "Generación de solicitud y borrador en Nexus IA", autor: "Estudiante" },
      { estado: "ENVIADO_MESA_PARTES", fecha: "04/11/2026 11:30", observacion: "Ingresado vía Mesa de Partes Virtual UNS con hoja de trámite", autor: "Mesa de Partes" },
      { estado: "EN_EVALUACION", fecha: "05/11/2026 09:00", observacion: "En revisión por la Comisión Permanente de PPP. Validación de 140 créditos conforme.", autor: "Comisión PPP" }
    ]
  },
  {
    expediente_id: "EXP-2026-AGRO-0016",
    fecha_registro: "28/10/2026 09:40",
    codigo_estudiante: "0202114001",
    nombres_apellidos: "Murriel Zarzosa, Kenneth Alessandro",
    numero_tupa: 16,
    tramite_nombre: "Certificado Oficial de Estudios y Récord Académico",
    categoria: "Certificados y Constancias",
    autoridad_destinatario: "Señor Decano de la Facultad de Ingeniería",
    plazo_resolucion: "7 días hábiles",
    tasa_tupa: "Tasa por ciclo según TUPA",
    estado_actual: "APROBADO",
    historial_estados: [
      { estado: "BORRADOR", fecha: "28/10/2026 09:40", observacion: "Generado en Nexus IA", autor: "Estudiante" },
      { estado: "ENVIADO_MESA_PARTES", fecha: "28/10/2026 10:20", observacion: "Recepción en ventanilla Decanato", autor: "Mesa de Partes" },
      { estado: "EN_EVALUACION", fecha: "29/10/2026 14:00", observacion: "Impresión de certificados oficiales en formato membretado", autor: "Dirección de Escuela" },
      { estado: "APROBADO", fecha: "02/11/2026 16:30", observacion: "Firmado por Decano. Documento entregado conforme.", autor: "Decanato FI" }
    ]
  }
];
