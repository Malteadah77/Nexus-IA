import { state, hydrateTupaCatalog } from './state/store.js';
import { fetchTupaCatalog } from './api/tramitesApi.js';
import { initTheme } from './components/theme.js';
import {
  initNavigation,
  switchTab,
  startHealthPolling,
  syncRoleNavigation
} from './components/sidebar.js';
import {
  initProfileModal,
  openAuthModal,
  restoreSessionOnBoot
} from './components/profileModal.js';
import {
  initChatView,
  handleSendChat,
  syncChatAuthGate
} from './views/chatView.js';
import { initNormativaView, renderNormativaCards } from './views/normativaView.js';
import { initFutWizardView, renderWizard } from './views/futWizardView.js';
import {
  initSeguimientoView,
  renderSeguimiento,
  syncSeguimientoFromCloud
} from './views/seguimientoView.js';
import { initAdminView, renderAdminView } from './views/adminView.js';

function handleTabChange(tabId) {
  if (tabId === 'chat') syncChatAuthGate();
  if (tabId === 'normativa') renderNormativaCards();
  if (tabId === 'asistente_fut') renderWizard();
  if (tabId === 'seguimiento') {
    renderSeguimiento();
    if (state.isAuthenticated) syncSeguimientoFromCloud();
  }
  if (tabId === 'admin') renderAdminView();
}

function refreshCurrentViewAfterAuth(reason) {
  syncRoleNavigation();
  syncChatAuthGate();
  renderWizard();
  if (state.currentTab === 'seguimiento') {
    if (state.isAuthenticated) syncSeguimientoFromCloud();
    else renderSeguimiento();
  }
  if (state.currentTab === 'admin') {
    if (state.isAuthenticated && state.user?.rol === 'admin') {
      renderAdminView();
    } else {
      switchTab('chat');
    }
  }
  // If user just logged in while on normativa or elsewhere, keep current tab intact
  if (reason === 'login' || reason === 'register') {
    if (state.currentTab === 'seguimiento') syncSeguimientoFromCloud();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initNavigation(handleTabChange);

  initProfileModal((reason) => {
    refreshCurrentViewAfterAuth(reason);
  });

  window.addEventListener('nexus:require-login', () => {
    openAuthModal('login');
  });

  initChatView();

  initNormativaView({
    onAskArticle: (artNum, title) => {
      switchTab('chat');
      if (!state.isAuthenticated) {
        openAuthModal(
          'login',
          'Inicia sesión con tu cuenta @uns.edu.pe para consultar al asistente RAG.'
        );
        return;
      }
      handleSendChat(
        `¿Qué establece el Artículo ${artNum} (${title}) del Reglamento de Prácticas Preprofesionales?`
      );
    }
  });

  initFutWizardView();

  initSeguimientoView({
    onNewTramite: () => {
      state.wizardStep = 1;
      switchTab('asistente_fut');
    }
  });

  initAdminView();

  // Hidratar catálogo TUPA 2022 dinámicamente desde el backend (ADR-06)
  fetchTupaCatalog()
    .then((items) => {
      hydrateTupaCatalog(items);
      if (state.currentTab === 'asistente_fut') renderWizard();
    })
    .catch(() => {
      // Mantiene catálogo de respaldo local en modo offline
    });

  // Validar sesión almacenada en backend si existe JWT
  restoreSessionOnBoot();

  startHealthPolling();
  switchTab('chat');
});
