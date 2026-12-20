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

export function normalizeUserProfile(raw) {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_USER };
  const email = raw.email || raw.correo || raw.correo_institucional || '';
  const codigo = raw.codigo_estudiante || raw.codigo || raw.codigo_matricula || '0000000000';
  const creditosRaw = raw.creditos_aprobados ?? raw.creditos ?? DEFAULT_USER.creditos_aprobados;
  const creditos = Number.isFinite(Number(creditosRaw)) ? Number(creditosRaw) : DEFAULT_USER.creditos_aprobados;

  return {
    ...DEFAULT_USER,
    ...raw,
    id: raw.id || raw.user_id || null,
    nombres: raw.nombres || DEFAULT_USER.nombres,
    apellidos: raw.apellidos || DEFAULT_USER.apellidos,
    email,
    correo: email,
    codigo,
    codigo_estudiante: codigo,
    dni: raw.dni || DEFAULT_USER.dni,
    telefono: raw.telefono || '',
    ciclo: raw.ciclo || DEFAULT_USER.ciclo,
    creditos_aprobados: creditos,
    rol: raw.rol || raw.role || 'estudiante'
  };
}

const storedToken = localStorage.getItem('nexus_token') || null;
const storedUser = storedToken
  ? normalizeUserProfile(loadJson('nexus_user', DEFAULT_USER))
  : { ...DEFAULT_USER };

export const state = {
  darkMode: localStorage.getItem('nexus_theme')
    ? localStorage.getItem('nexus_theme') === 'dark'
    : true,
  authToken: storedToken,
  isAuthenticated: Boolean(storedToken),
  user: storedUser,
  tutorMode: Boolean(storedToken && storedUser.rol === 'docente_tutor'),
  rateLimitUntil: Number(localStorage.getItem('nexus_rate_limit_until') || 0),
  currentTab: 'chat',
  messages: [
    {
      ...WELCOME_MESSAGE,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ],
  isChatLoading: false,
  backendStatus: 'checking',
  regCategory: 'Todos',
  regSearch: '',
  wizardStep: 1,
  tupaCatalog: [...TUPA_DATA],
  selectedTupa: TUPA_DATA.find(t => t.num === 18) || TUPA_DATA[0],
  futEmpresa: 'Agroindustrias del Santa S.A.C.',
  futRepresentante: 'Ing. Roberto Sánchez Paredes (Gerente de Planta)',
  futRucEmpresa: '20531789421',
  futCustomJustif: '',
  isPdfGenerating: false,
  lastGeneratedPdfUrl: null,
  lastExpId: null,
  expedientes: loadJson('nexus_expedientes', structuredClone(INITIAL_EXPEDIENTES)),
  filterExpStatus: 'TODOS',
  searchExp: '',
  isAuthModalOpen: false,
  authModalTab: storedToken ? 'profile' : 'login',
  adminSubTab: 'knowledge',
  previewChunks: [],
  adminAnalyticsCache: null
};

export function hydrateTupaCatalog(items) {
  if (!Array.isArray(items) || items.length === 0) return;
  state.tupaCatalog = items;
  const currentNum = state.selectedTupa?.num || 18;
  state.selectedTupa = items.find(t => t.num === currentNum) || items[0];
}

export function persistTheme() {
  localStorage.setItem('nexus_theme', state.darkMode ? 'dark' : 'light');
}

export function persistUser() {
  localStorage.setItem('nexus_user', JSON.stringify(state.user));
}

export function resetSessionScopedState() {
  if (state.lastGeneratedPdfUrl && typeof state.lastGeneratedPdfUrl === 'string' && state.lastGeneratedPdfUrl.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(state.lastGeneratedPdfUrl);
    } catch {
      // Ignore revoke errors
    }
  }
  state.messages = [
    {
      ...WELCOME_MESSAGE,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ];
  state.isChatLoading = false;
  state.rateLimitUntil = 0;
  localStorage.removeItem('nexus_rate_limit_until');
  state.wizardStep = 1;
  state.futCustomJustif = '';
  state.lastGeneratedPdfUrl = null;
  state.lastExpId = null;
  state.expedientes = [];
  localStorage.removeItem('nexus_expedientes');
  state.previewChunks = [];
  state.adminAnalyticsCache = null;
  state.adminSubTab = 'knowledge';
}

export function setAuthSession(token, rawProfile) {
  const prevId = state.user?.id || null;
  const prevEmail = (state.user?.email || '').trim().toLowerCase();

  if (token) {
    state.authToken = token;
    localStorage.setItem('nexus_token', token);
  }
  state.isAuthenticated = Boolean(state.authToken);
  if (rawProfile) {
    const nextUser = normalizeUserProfile(rawProfile);
    const nextId = nextUser.id || null;
    const nextEmail = (nextUser.email || '').trim().toLowerCase();
    const isDifferentUser =
      (prevId && nextId && String(prevId) !== String(nextId)) ||
      (prevEmail && nextEmail && prevEmail !== nextEmail) ||
      (!prevId && !prevEmail && (nextId || nextEmail));

    if (isDifferentUser) {
      resetSessionScopedState();
    }

    state.user = nextUser;
    persistUser();
  }
  state.tutorMode = state.user.rol === 'docente_tutor';
  state.authModalTab = 'profile';
}

export function clearAuthSession() {
  state.authToken = null;
  state.isAuthenticated = false;
  state.tutorMode = false;
  state.user = { ...DEFAULT_USER };
  state.authModalTab = 'login';
  localStorage.removeItem('nexus_token');
  localStorage.removeItem('nexus_user');
  resetSessionScopedState();
}

export function persistExpedientes() {
  localStorage.setItem('nexus_expedientes', JSON.stringify(state.expedientes));
}

export function persistRateLimitUntil(timestampMs) {
  state.rateLimitUntil = Number(timestampMs) || 0;
  if (state.rateLimitUntil > Date.now()) {
    localStorage.setItem('nexus_rate_limit_until', String(state.rateLimitUntil));
  } else {
    localStorage.removeItem('nexus_rate_limit_until');
  }
}
