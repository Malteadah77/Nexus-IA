export const API_BASE_URL = window.location.origin.startsWith("http")
  ? window.location.origin
  : "http://localhost:8000";

export const DEFAULT_USER = {
  id: null,
  nombres: "Invitado",
  apellidos: "UNS",
  codigo: "0000000000",
  codigo_estudiante: "0000000000",
  dni: "00000000",
  email: "",
  correo: "",
  telefono: "",
  direccion: "Nuevo Chimbote, Áncash",
  escuela: "Ingeniería Agroindustrial",
  facultad: "Facultad de Ingeniería",
  ciclo: "VIII Ciclo",
  creditos_aprobados: 145,
  rol: "estudiante"
};

export const ROLE_LABELS = {
  estudiante: "Estudiante",
  docente_tutor: "Docente Tutor",
  admin: "Administrador"
};

export const DEMO_ACCOUNTS = [
  {
    key: "estudiante",
    label: "Estudiante",
    email: "estudiante@uns.edu.pe",
    password: "NexusUNS2026!",
    badgeClass: "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25"
  },
  {
    key: "docente_tutor",
    label: "Docente Tutor",
    email: "tutor@uns.edu.pe",
    password: "NexusUNS2026!",
    badgeClass: "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25"
  },
  {
    key: "admin",
    label: "Administrador",
    email: "admin@uns.edu.pe",
    password: "NexusUNS2026!",
    badgeClass: "bg-uns-burgundy/12 text-uns-burgundy dark:text-rose-200 border-uns-burgundy/30"
  }
];

export const QUICK_QUESTIONS = [
  { text: "¿Cuántos créditos necesito para iniciar mis prácticas preprofesionales?", icon: "award", tag: "PPP" },
  { text: "¿Cuántas horas mínimas duran las prácticas preprofesionales?", icon: "clock", tag: "PPP" },
  { text: "¿Cuáles son los requisitos y plazo para reservar mi matrícula?", icon: "file-text", tag: "TUPA" },
  { text: "¿Cuál es el plazo máximo para presentar mi informe final de prácticas?", icon: "calendar", tag: "Reglamento" },
  { text: "¿Cómo tramitar la carta de presentación oficial para prácticas?", icon: "send", tag: "Trámites" },
  { text: "¿Quién autoriza la firma de la carta de presentación oficial?", icon: "shield-check", tag: "Reglamento" }
];

export const TUTOR_QUICK_QUESTIONS = [
  {
    tag: "Tutoría • Art. 15",
    text: "¿Qué requisitos debe acreditar mi tutorado para iniciar sus prácticas preprofesionales (PPP)?"
  },
  {
    tag: "Supervisión • Art. 18",
    text: "¿Cuál es la sanción si un estudiante entrega su informe PPP fuera de plazo?"
  },
  {
    tag: "TUPA • Matrícula",
    text: "¿Cuál es el procedimiento TUPA para rectificación de matrícula con anuencia del tutor?"
  }
];

export const TABS = [
  { id: "chat", title: "Orientación Académica y Trámites con IA" },
  { id: "normativa", title: "Compendio Normativo de Prácticas Preprofesionales (R.R. N.° 026-92-UNS)" },
  { id: "asistente_fut", title: "Asistente Interactivo FUT y Generador de Solicitud Oficial en PDF" },
  { id: "seguimiento", title: "Módulo de Historial y Seguimiento del Estado de Trámites" },
  { id: "admin", title: "Panel Administrativo — Base Vectorial, Expedientes y Analítica" }
];

export const PROTECTED_TABS = ["chat", "asistente_fut", "seguimiento", "admin"];

export const WELCOME_MESSAGE = {
  id: 1,
  role: "assistant",
  content: "¡Hola! Soy **Nexus IA v3.0**, el asistente inteligente institucional de la **Escuela Profesional de Ingeniería Agroindustrial (UNS)**.\n\nPuedo orientarte con precisión sobre el plan de estudios, requisitos de **Prácticas Preprofesionales (PPP)** y trámites del **TUPA 2022 (como el FUT)** con sustento normativo oficial. ¿En qué te puedo ayudar hoy?",
  sources: [],
  confidence: 1.0
};
