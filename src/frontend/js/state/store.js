import { DEFAULT_USER, WELCOME_MESSAGE } from '../config/constants.js';
import { TUPA_DATA } from '../data/tupa.js';
import { INITIAL_EXPEDIENTES } from '../data/expedientes.js';

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export const state = {
  darkMode: localStorage.getItem("nexus_theme")
    ? localStorage.getItem("nexus_theme") === "dark"
    : true,
  user: loadJson("nexus_user", { ...DEFAULT_USER }),
  currentTab: "chat",
  messages: [
    {
      ...WELCOME_MESSAGE,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ],
  isChatLoading: false,
  backendStatus: "checking",
  regCategory: "Todos",
  regSearch: "",
  wizardStep: 1,
  tupaCatalog: [...TUPA_DATA],
  selectedTupa: TUPA_DATA.find(t => t.num === 18) || TUPA_DATA[0],
  futEmpresa: "Agroindustrias del Santa S.A.C.",
  futRepresentante: "Ing. Roberto Sánchez Paredes (Gerente de Planta)",
  futCustomJustif: "",
  isPdfGenerating: false,
  lastGeneratedPdfUrl: null,
  lastExpId: null,
  expedientes: loadJson("nexus_expedientes", structuredClone(INITIAL_EXPEDIENTES)),
  filterExpStatus: "TODOS",
  searchExp: "",
  isAuthModalOpen: false
};

export function hydrateTupaCatalog(items) {
  if (!Array.isArray(items) || items.length === 0) return;
  state.tupaCatalog = items;
  const currentNum = state.selectedTupa?.num || 18;
  state.selectedTupa = items.find(t => t.num === currentNum) || items[0];
}

export function persistTheme() {
  localStorage.setItem("nexus_theme", state.darkMode ? "dark" : "light");
}

export function persistUser() {
  localStorage.setItem("nexus_user", JSON.stringify(state.user));
}

export function persistExpedientes() {
  localStorage.setItem("nexus_expedientes", JSON.stringify(state.expedientes));
}
