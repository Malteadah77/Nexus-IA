export const API_BASE_URL = window.location.origin.startsWith("http")
  ? window.location.origin
  : "http://localhost:8000";

export const DEFAULT_USER = {
  nombres: "Kenneth Alessandro",
  apellidos: "Murriel Zarzosa",
  codigo: "0202314040",
  dni: "73458921",
  correo: "kmurrielz@uns.edu.pe",
  telefono: "943456789",
  direccion: "Urb. Bellamar Mz. E Lt. 12, Nuevo Chimbote",
  escuela: "Ingeniería Agroindustrial",
  facultad: "Facultad de Ingeniería",
  ciclo: "VIII Ciclo"
};

export const QUICK_QUESTIONS = [
  { text: "¿Cuántos créditos necesito para iniciar mis prácticas preprofesionales?", icon: "award", tag: "PPP" },
  { text: "¿Cuántas horas mínimas duran las prácticas preprofesionales?", icon: "clock", tag: "PPP" },
  { text: "¿Cuáles son los requisitos y plazo para reservar mi matrícula?", icon: "file-text", tag: "TUPA" },
  { text: "¿Cuál es el plazo máximo para presentar mi informe final de prácticas?", icon: "calendar", tag: "Reglamento" },
  { text: "¿Cómo tramitar la carta de presentación oficial para prácticas?", icon: "send", tag: "Trámites" },
  { text: "¿Quién autoriza la firma de la carta de presentación oficial?", icon: "shield-check", tag: "Reglamento" }
];

export const TABS = [
  { id: "chat", title: "Orientación Académica y Trámites con IA" },
  { id: "normativa", title: "Compendio Normativo de Prácticas Preprofesionales (R.R. N.° 026-92-UNS)" },
  { id: "asistente_fut", title: "Asistente Interactivo FUT y Generador de Solicitud Oficial en PDF" },
  { id: "seguimiento", title: "Módulo de Historial y Seguimiento del Estado de Trámites" }
];

export const WELCOME_MESSAGE = {
  id: 1,
  role: "assistant",
  content: "¡Hola! Soy **Nexus IA**, el asistente inteligente institucional de la **Escuela Profesional de Ingeniería Agroindustrial (UNS)**.\n\nPuedo orientarte con precisión sobre el plan de estudios, requisitos de **Prácticas Preprofesionales (PPP)** y trámites del **TUPA (como el FUT)** con sustento normativo oficial. ¿En qué te puedo ayudar hoy?",
  sources: [],
  confidence: 1.0
};
