import {
  EXPEDIENTE_SEQUENCE,
  EXPEDIENTE_STAGES,
  EXPEDIENTE_TRANSITION_NOTES
} from '../data/expedientes.js';
import { state, persistExpedientes } from '../state/store.js';
import {
  fetchUserTramites,
  patchTramiteStatus,
  fetchExpedientePdfBlob
} from '../api/tramitesApi.js';
import {
  triggerLucide,
  escapeHtml,
  downloadBlobUrl,
  formatCurrentTimestamp
} from '../utils/dom.js';

const ACTIVE_FILTER_CLASS = 'px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer btn-uns-primary';
const INACTIVE_FILTER_CLASS =
  'px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition';

function setSyncBadge(mode, text) {
  const el = document.getElementById('seguimiento-sync-badge');
  if (!el) return;
  if (mode === 'cloud') {
    el.className =
      'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25';
    el.innerHTML = `<i data-lucide="cloud-check" class="w-3 h-3"></i><span>${escapeHtml(text)}</span>`;
  } else if (mode === 'syncing') {
    el.className =
      'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-sky-500/12 text-sky-700 dark:text-sky-300 border border-sky-500/25';
    el.innerHTML = `<i data-lucide="loader-2" class="w-3 h-3 animate-spin"></i><span>${escapeHtml(text)}</span>`;
  } else {
    el.className =
      'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25';
    el.innerHTML = `<i data-lucide="hard-drive" class="w-3 h-3"></i><span>${escapeHtml(text)}</span>`;
  }
  triggerLucide();
}

function showSeguimientoToast(msg, isError = false) {
  const el = document.getElementById('seguimiento-alert-banner');
  if (!el) return;
  el.className = isError
    ? 'p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-xs font-medium'
    : 'p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-200 text-xs font-medium';
  el.innerText = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 5000);
}

function syncStatusFilterButtons() {
  document.querySelectorAll('[data-exp-status]').forEach(btn => {
    const status = btn.getAttribute('data-exp-status');
    btn.className = status === state.filterExpStatus ? ACTIVE_FILTER_CLASS : INACTIVE_FILTER_CLASS;
  });
}

function renderKpiSummary() {
  const kpiGrid = document.getElementById('seguimiento-kpi-grid');
  if (!kpiGrid) return;

  const total = state.expedientes.length;
  const inProgress = state.expedientes.filter(
    e => e.estado_actual !== 'APROBADO' && e.estado_actual !== 'OBSERVADO'
  ).length;
  const approved = state.expedientes.filter(e => e.estado_actual === 'APROBADO').length;

  kpiGrid.innerHTML = `
    <div class="p-4 rounded-2xl bento-card flex items-center gap-3.5">
      <div class="w-10 h-10 rounded-xl bg-uns-burgundy/12 dark:bg-uns-burgundy/25 text-uns-burgundy dark:text-rose-300 flex items-center justify-center flex-shrink-0">
        <i data-lucide="folder-kanban" class="w-5 h-5"></i>
      </div>
      <div>
        <div class="text-lg font-extrabold font-mono text-slate-900 dark:text-white leading-none">${total}</div>
        <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Expedientes Totales</div>
      </div>
    </div>

    <div class="p-4 rounded-2xl bento-card flex items-center gap-3.5">
      <div class="w-10 h-10 rounded-xl bg-amber-500/12 dark:bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center flex-shrink-0">
        <i data-lucide="hourglass" class="w-5 h-5"></i>
      </div>
      <div>
        <div class="text-lg font-extrabold font-mono text-slate-900 dark:text-white leading-none">${inProgress}</div>
        <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">En Curso / Evaluación</div>
      </div>
    </div>

    <div class="p-4 rounded-2xl bento-card flex items-center gap-3.5">
      <div class="w-10 h-10 rounded-xl bg-emerald-500/12 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 flex items-center justify-center flex-shrink-0">
        <i data-lucide="badge-check" class="w-5 h-5"></i>
      </div>
      <div>
        <div class="text-lg font-extrabold font-mono text-slate-900 dark:text-white leading-none">${approved}</div>
        <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Aprobados / Emitidos</div>
      </div>
    </div>
  `;
}

function renderStatusBadge(status) {
  switch (status) {
    case 'BORRADOR':
      return '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">Borrador</span>';
    case 'ENVIADO_MESA_PARTES':
      return '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/12 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300 border border-sky-500/20 inline-flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-sky-500"></span>Mesa de Partes</span>';
    case 'EN_EVALUACION':
      return '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/12 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300 border border-amber-500/20 inline-flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>En Evaluación</span>';
    case 'APROBADO':
      return '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 inline-flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>Aprobado</span>';
    case 'OBSERVADO':
      return '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/30 inline-flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-rose-500"></span>Observado</span>';
    default:
      return `<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">${escapeHtml(status)}</span>`;
  }
}

function canAdvanceExpediente(exp) {
  const rol = state.user?.rol || 'estudiante';
  if (exp.estado_actual === 'APROBADO') return false;
  if (rol === 'admin' || rol === 'docente_tutor') {
    return EXPEDIENTE_SEQUENCE.indexOf(exp.estado_actual) < EXPEDIENTE_SEQUENCE.length - 1;
  }
  // Estudiantes solo pueden enviar su BORRADOR a Mesa de Partes
  return exp.estado_actual === 'BORRADOR';
}

function getAdvanceButtonLabel(exp) {
  const rol = state.user?.rol || 'estudiante';
  if (rol === 'estudiante' && exp.estado_actual === 'BORRADOR') {
    return 'Enviar a Mesa de Partes';
  }
  return 'Avanzar Etapa';
}

export async function syncSeguimientoFromCloud() {
  if (!state.isAuthenticated) {
    renderSeguimiento();
    return;
  }

  setSyncBadge('syncing', 'Sincronizando con nube...');
  try {
    const data = await fetchUserTramites();
    const list = Array.isArray(data) ? data : (data?.items || data?.tramites || []);
    state.expedientes = list;
    persistExpedientes();
    setSyncBadge('cloud', `Sincronizado (${list.length} en nube)`);
  } catch (err) {
    setSyncBadge('offline', 'Caché local (sin conexión)');
    console.warn('No se pudo sincronizar expedientes desde la nube:', err);
  }
  renderSeguimiento();
}

export function renderSeguimiento() {
  const gate = document.getElementById('seguimiento-auth-gate');
  const content = document.getElementById('seguimiento-authenticated-content');
  if (gate) gate.classList.toggle('hidden', state.isAuthenticated);
  if (content) content.classList.toggle('hidden', !state.isAuthenticated);

  if (!state.isAuthenticated) {
    triggerLucide();
    return;
  }

  const listEl = document.getElementById('seguimiento-list');
  if (!listEl) return;

  renderKpiSummary();
  syncStatusFilterButtons();

  const filtered = state.expedientes.filter(exp => {
    const matchesStatus = state.filterExpStatus === 'TODOS' || exp.estado_actual === state.filterExpStatus;
    const s = state.searchExp.toLowerCase();
    const matchesSearch = !s ||
      (exp.expediente_id || '').toLowerCase().includes(s) ||
      (exp.tramite_nombre || '').toLowerCase().includes(s);
    return matchesStatus && matchesSearch;
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="p-10 text-center bento-card rounded-2xl space-y-2">
        <i data-lucide="folder-search" class="w-9 h-9 text-slate-400 mx-auto"></i>
        <h4 class="font-bold text-sm text-slate-900 dark:text-white">No se encontraron expedientes</h4>
        <p class="text-xs text-slate-500 dark:text-slate-400">No hay trámites registrados con los filtros seleccionados. Genera un nuevo FUT desde el Wizard.</p>
      </div>
    `;
    triggerLucide();
    return;
  }

  listEl.innerHTML = filtered.map((exp, idx) => {
    const historial = Array.isArray(exp.historial_estados) ? exp.historial_estados : [];
    const obsEvt = historial.slice().reverse().find(h => h.estado === 'OBSERVADO');
    const canAdv = canAdvanceExpediente(exp);

    return `
      <article class="bento-card rounded-2xl p-5 space-y-4 animate-fade-up stagger-${(idx % 4) + 1}">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200/70 dark:border-slate-800/80 pb-4">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-mono font-bold text-xs px-2 py-0.5 rounded-md bg-uns-burgundy/10 dark:bg-uns-burgundy/25 text-uns-burgundy dark:text-rose-300">${escapeHtml(exp.expediente_id)}</span>
              ${renderStatusBadge(exp.estado_actual)}
              ${exp.ruc_empresa ? `<span class="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">RUC ${escapeHtml(exp.ruc_empresa)}</span>` : ''}
            </div>
            <h4 class="font-bold text-sm sm:text-base text-slate-900 dark:text-white">${escapeHtml(exp.tramite_nombre)}</h4>
            <p class="text-xs text-slate-500 dark:text-slate-400">Dirigido a: ${escapeHtml(exp.autoridad_destinatario)} • Plazo: <span class="font-mono">${escapeHtml(exp.plazo_resolucion || 'Según TUPA')}</span></p>
          </div>
          <div class="flex items-center gap-2 flex-shrink-0">
            ${canAdv ? `
              <button data-advance-exp="${escapeHtml(exp.expediente_id)}" class="px-3.5 py-2 rounded-xl border border-uns-burgundy/40 text-uns-burgundy dark:text-rose-300 hover:bg-uns-burgundy/10 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition">
                <i data-lucide="send" class="w-3.5 h-3.5"></i>
                <span>${getAdvanceButtonLabel(exp)}</span>
              </button>
            ` : ''}
            <button data-download-exp="${escapeHtml(exp.expediente_id)}" class="px-3.5 py-2 rounded-xl btn-uns-primary text-xs font-semibold flex items-center gap-1.5">
              <i data-lucide="file-down" class="w-3.5 h-3.5"></i>
              <span>Descargar PDF</span>
            </button>
          </div>
        </div>

        ${exp.estado_actual === 'OBSERVADO' && obsEvt ? `
          <div class="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2">
            <i data-lucide="alert-triangle" class="w-4 h-4 text-rose-500 mt-0.5 flex-shrink-0"></i>
            <div>
              <strong>Observación Administrativa (${escapeHtml(obsEvt.fecha || '')}):</strong> ${escapeHtml(obsEvt.observacion || 'Subsanar documentación.')}
            </div>
          </div>
        ` : ''}

        <div class="pt-1">
          <span class="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest block mb-3">Línea de Tiempo del Expediente</span>
          <div class="grid grid-cols-1 md:grid-cols-4 gap-2.5">
            ${EXPEDIENTE_STAGES.map(st => {
              const stepEvt = historial.find(h => h.estado === st.key);
              const isPassed = !!stepEvt;
              const isCurrent = exp.estado_actual === st.key;
              return `
                <div class="p-3.5 rounded-xl border transition ${
                  isCurrent
                    ? 'bg-uns-burgundy/10 dark:bg-uns-burgundy/20 border-uns-burgundy ring-1 ring-uns-burgundy/50'
                    : isPassed
                    ? 'bg-slate-50/90 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300'
                    : 'bg-slate-50/40 dark:bg-slate-900/30 border-dashed border-slate-200 dark:border-slate-800 opacity-55'
                }">
                  <div class="flex items-center gap-2 mb-1.5">
                    <i data-lucide="${st.icon}" class="w-4 h-4 ${isCurrent ? 'text-uns-burgundy dark:text-rose-300' : isPassed ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}"></i>
                    <span class="text-xs font-bold ${isPassed ? 'text-slate-900 dark:text-white' : 'text-slate-400'}">${st.label}</span>
                  </div>
                  <p class="text-[10px] text-slate-500 dark:text-slate-400 font-mono">${stepEvt ? escapeHtml(stepEvt.fecha) : 'Pendiente'}</p>
                  ${stepEvt ? `<p class="text-[11px] text-slate-600 dark:text-slate-300 mt-1.5 line-clamp-2 leading-snug">${escapeHtml(stepEvt.observacion)}</p>` : ''}
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </article>
    `;
  }).join('');

  triggerLucide();
}

async function advanceExpStatus(expId) {
  const exp = state.expedientes.find(e => e.expediente_id === expId);
  if (!exp || !canAdvanceExpediente(exp)) return;

  const currentIndex = EXPEDIENTE_SEQUENCE.indexOf(exp.estado_actual);
  if (currentIndex === -1 || currentIndex >= EXPEDIENTE_SEQUENCE.length - 1) return;

  const nextStatus = EXPEDIENTE_SEQUENCE[currentIndex + 1];
  const meta = EXPEDIENTE_TRANSITION_NOTES[nextStatus] || {
    observacion: 'Avance de etapa en flujo administrativo',
    autor: state.user?.rol === 'estudiante' ? 'Estudiante' : 'Administración UNS'
  };

  try {
    const updated = await patchTramiteStatus(expId, {
      nuevo_estado: nextStatus,
      observacion: meta.observacion,
      autor: state.user?.rol === 'estudiante' ? 'Estudiante' : meta.autor
    });
    if (updated?.expediente_id) {
      const idx = state.expedientes.findIndex(e => e.expediente_id === expId);
      if (idx >= 0) state.expedientes[idx] = updated;
    } else {
      exp.estado_actual = nextStatus;
      exp.historial_estados = exp.historial_estados || [];
      exp.historial_estados.push({
        estado: nextStatus,
        fecha: formatCurrentTimestamp(),
        observacion: meta.observacion,
        autor: meta.autor
      });
    }
    persistExpedientes();
    renderSeguimiento();
    showSeguimientoToast(`Expediente ${expId} actualizado a ${nextStatus.replace(/_/g, ' ')}.`);
  } catch (err) {
    if (err?.status === 403 || err?.status === 400) {
      showSeguimientoToast(err.detail || err.message || 'No tienes permisos para esa transición de estado.', true);
      return;
    }
    // Offline fallback
    exp.estado_actual = nextStatus;
    exp.historial_estados = exp.historial_estados || [];
    exp.historial_estados.push({
      estado: nextStatus,
      fecha: formatCurrentTimestamp(),
      observacion: meta.observacion,
      autor: meta.autor
    });
    persistExpedientes();
    renderSeguimiento();
  }
}

async function downloadExistingExpPdf(expId) {
  try {
    const blob = await fetchExpedientePdfBlob(expId);
    const url = window.URL.createObjectURL(blob);
    downloadBlobUrl(url, `FUT_${expId}.pdf`);
  } catch (err) {
    showSeguimientoToast(err.detail || `No se pudo descargar el PDF del expediente ${expId}.`, true);
  }
}

export function initSeguimientoView({ onNewTramite }) {
  document.getElementById('expedientes-search-input')?.addEventListener('input', (e) => {
    state.searchExp = e.target.value;
    renderSeguimiento();
  });

  document.querySelectorAll('[data-exp-status]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.filterExpStatus = btn.getAttribute('data-exp-status') || 'TODOS';
      renderSeguimiento();
    });
  });

  document.getElementById('seguimiento-new-btn')?.addEventListener('click', () => {
    onNewTramite?.();
  });

  document.getElementById('seguimiento-refresh-btn')?.addEventListener('click', () => {
    syncSeguimientoFromCloud();
  });

  document.getElementById('seguimiento-list')?.addEventListener('click', (e) => {
    const advBtn = e.target.closest('[data-advance-exp]');
    if (advBtn) {
      advanceExpStatus(advBtn.getAttribute('data-advance-exp'));
      return;
    }
    const dlBtn = e.target.closest('[data-download-exp]');
    if (dlBtn) {
      downloadExistingExpPdf(dlBtn.getAttribute('data-download-exp'));
    }
  });
}
