import { state, hydrateTupaCatalog } from './state/store.js';
import { fetchTupaCatalog } from './api/tramitesApi.js';
import { initTheme } from './components/theme.js';
import { initNavigation, switchTab, startHealthPolling } from './components/sidebar.js';
import { initProfileModal } from './components/profileModal.js';
import { initChatView, handleSendChat } from './views/chatView.js';
import { initNormativaView, renderNormativaCards } from './views/normativaView.js';
import { initFutWizardView, renderWizard } from './views/futWizardView.js';
import { initSeguimientoView, renderSeguimiento } from './views/seguimientoView.js';

function handleTabChange(tabId) {
  if (tabId === 'normativa') renderNormativaCards();
  if (tabId === 'asistente_fut') renderWizard();
  if (tabId === 'seguimiento') renderSeguimiento();
}

window.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initNavigation(handleTabChange);

  initProfileModal(() => {
    if (state.currentTab === 'asistente_fut' && state.wizardStep === 2) {
      renderWizard();
    }
  });

  initChatView();

  initNormativaView({
    onAskArticle: (artNum, title) => {
      switchTab('chat');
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

  // Hidratar el catálogo TUPA 2022 dinámicamente desde la Fuente Única de Verdad del backend (ADR-06)
  fetchTupaCatalog()
    .then((items) => {
      hydrateTupaCatalog(items);
      if (state.currentTab === 'asistente_fut') renderWizard();
    })
    .catch(() => {
      // Mantiene el catálogo de respaldo local en modo offline
    });

  startHealthPolling();
  switchTab('chat');
});
