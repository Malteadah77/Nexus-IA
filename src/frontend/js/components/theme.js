import { state, persistTheme } from '../state/store.js';
import { triggerLucide } from '../utils/dom.js';

export function applyTheme() {
  document.documentElement.classList.toggle('dark', state.darkMode);
  persistTheme();

  const themeIcon = document.getElementById('theme-toggle-icon');
  if (themeIcon) {
    themeIcon.setAttribute('data-lucide', state.darkMode ? 'sun' : 'moon');
  }
  triggerLucide();
  window.dispatchEvent(new CustomEvent('nexus:theme-changed', { detail: { darkMode: state.darkMode } }));
}

export function initTheme() {
  applyTheme();
  const themeBtn = document.getElementById('theme-toggle-btn');
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      state.darkMode = !state.darkMode;
      applyTheme();
    });
  }
}
