import { TABS } from '../config/constants.js';
import { state } from '../state/store.js';
import { checkBackendHealth } from '../api/client.js';
import { triggerLucide } from '../utils/dom.js';

const ACTIVE_NAV_CLASS =
  'w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer btn-uns-primary';
const INACTIVE_NAV_CLASS =
  'w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/70';

const ACTIVE_MOB_CLASS = 'px-2.5 py-1 text-[11px] rounded-lg bg-uns-burgundy text-white font-semibold cursor-pointer shadow-sm';
const INACTIVE_MOB_CLASS = 'px-2 py-1 text-[11px] rounded-lg text-slate-600 dark:text-slate-400 cursor-pointer hover:text-slate-900 dark:hover:text-white transition';

let onTabChangeCallback = null;

export function switchTab(tabId) {
  state.currentTab = tabId;

  TABS.forEach(({ id }) => {
    const viewEl = document.getElementById(`view-${id}`);
    const navBtn = document.getElementById(`nav-btn-${id}`);
    const mobBtn = document.getElementById(`mob-nav-btn-${id}`);
    const isActive = id === tabId;

    if (viewEl) viewEl.classList.toggle('hidden', !isActive);
    if (navBtn) navBtn.className = isActive ? ACTIVE_NAV_CLASS : INACTIVE_NAV_CLASS;
    if (mobBtn) mobBtn.className = isActive ? ACTIVE_MOB_CLASS : INACTIVE_MOB_CLASS;
  });

  const activeTab = TABS.find(t => t.id === tabId);
  const titleEl = document.getElementById('header-title');
  if (titleEl && activeTab) {
    titleEl.innerText = activeTab.title;
  }

  onTabChangeCallback?.(tabId);
  triggerLucide();
}

export function initNavigation(onTabChange) {
  onTabChangeCallback = onTabChange;

  document.querySelectorAll('[data-tab-target]').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-tab-target');
      if (target) switchTab(target);
    });
  });
}

export function startHealthPolling(intervalMs = 15000) {
  const poll = async () => {
    const statusText = document.getElementById('backend-status-text');
    const statusDot = document.getElementById('backend-status-dot');
    const chunksEl = document.getElementById('backend-chunks-count');
    try {
      const health = await checkBackendHealth();
      state.backendStatus = 'online';
      if (statusText) {
        statusText.innerText = 'En Línea';
        statusText.className = 'text-emerald-600 dark:text-emerald-400';
      }
      if (statusDot) {
        statusDot.className = 'w-2 h-2 rounded-full bg-emerald-500 animate-pulse';
      }
      if (chunksEl && typeof health?.chunks_indexed === 'number') {
        chunksEl.innerText = `${health.chunks_indexed} Chunks`;
      }
    } catch {
      state.backendStatus = 'offline';
      if (statusText) {
        statusText.innerText = 'Sin Conexión';
        statusText.className = 'text-rose-500';
      }
      if (statusDot) {
        statusDot.className = 'w-2 h-2 rounded-full bg-rose-500';
      }
    }
  };

  poll();
  setInterval(poll, intervalMs);
}
