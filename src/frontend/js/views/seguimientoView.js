import {
  EXPEDIENTE_SEQUENCE,
  EXPEDIENTE_STAGES,
  EXPEDIENTE_TRANSITION_NOTES
} from '../data/expedientes.js';
import { state, persistExpedientes } from '../state/store.js';
import { patchTramiteStatus, fetchExpedientePdfBlob } from '../api/tramitesApi.js';
import { triggerLucide, downloadBlobUrl, formatCurrentTimestamp } from '../utils/dom.js';

const ACTIVE_FILTER_CLASS = 'px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer btn-uns-primary';
const INACTIVE_FILTER_CLASS = 'px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition';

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
  const inProgress = state.expedientes.filter(e => e.estado_actual !== 'APROBADO').length;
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
      return `<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">Borrador</span>`;
    case 'ENVIADO_MESA_PARTES':
      return `<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/12 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300 border border-sky-500/20 flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-sky-500"></span>Mesa de Partes</span>`;
    case 'EN_EVALUACION':
      return `<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/12 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300 border border-amber-500/20 flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>En Evaluación</span>`;
    case 'APROBADO':
      return `<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 border border-emerald-500/20 flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>Aprobado</span>`;
    default:
      return `<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">${status}</span>`;
  }
}

export function renderSeguimiento() {
  const listEl = document.getElementById('seguimiento-list');
  if (!listEl) return;

  renderKpiSummary();
  syncStatusFilterButtons();

  const filtered = state.expedientes.filter(exp => {
    const matchesStatus = state.filterExpStatus === 'TODOS' || exp.estado_actual === state.filterExpStatus;
    const s = state.searchExp.toLowerCase();
    const matchesSearch = !s ||
      exp.expediente_id.toLowerCase().includes(s) ||
      exp.tramite_nombre.toLowerCase().includes(s);
    return matchesStatus && matchesSearch;
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="p-10 text-center bento-card rounded-2xl space-y-2">
        <i data-lucide="folder-search" class="w-9 h-9 text-slate-400 mx-auto"></i>
        <h4 class="font-bold text-sm text-slate-900 dark:text-white">No se encontraron expedientes</h4>
        <p class="text-xs text-slate-500 dark:text-slate-400">No hay trámites registrados con los filtros seleccionados.</p>
      </div>
    `;
    triggerLucide();
    return;
  }

  listEl.innerHTML = filtered.map((exp, idx) => `
    <article class="bento-card rounded-2xl p-5 space-y-4 animate-fade-up stagger-${(idx % 4) + 1}">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200/70 dark:border-slate-800/80 pb-4">
        <div class="space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-mono font-bold text-xs px-2 py-0.5 rounded-md bg-uns-burgundy/10 dark:bg-uns-burgundy/25 text-uns-burgundy dark:text-rose-300">${exp.expediente_id}</span>
            ${renderStatusBadge(exp.estado_actual)}
          </div>
          <h4 class="font-bold text-sm sm:text-base text-slate-900 dark:text-white">${exp.tramite_nombre}</h4>
          <p class="text-xs text-slate-500 dark:text-slate-400">Dirigido a: ${exp.autoridad_destinatario} • Plazo: <span class="font-mono">${exp.plazo_resolucion}</span></p>
        </div>
        <div class="flex items-center gap-2 flex-shrink-0">
          ${exp.estado_actual !== 'APROBADO' ? `
            <button data-advance-exp="${exp.expediente_id}" class="px-3.5 py-2 rounded-xl border border-uns-burgundy/40 text-uns-burgundy dark:text-rose-300 hover:bg-uns-burgundy/10 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition" title="Simular avance administrativo">
              <i data-lucide="play" class="w-3.5 h-3.5"></i>
              <span>Avanzar Etapa</span>
            </button>
          ` : ''}
          <button data-download-exp="${exp.expediente_id}" class="px-3.5 py-2 rounded-xl btn-uns-primary text-xs font-semibold flex items-center gap-1.5">
            <i data-lucide="file-down" class="w-3.5 h-3.5"></i>
            <span>Descargar PDF</span>
          </button>
        </div>
      </div>

      <div class="pt-1">
        <span class="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest block mb-3">Línea de Tiempo del Expediente</span>
        <div class="grid grid-cols-1 md:grid-cols-4 gap-2.5">
          ${EXPEDIENTE_STAGES.map(st => {
            const stepEvt = exp.historial_estados?.find(h => h.estado === st.key);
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
                <p class="text-[10px] text-slate-500 dark:text-slate-400 font-mono">${stepEvt ? stepEvt.fecha : 'Pendiente'}</p>
                ${stepEvt ? `<p class="text-[11px] text-slate-600 dark:text-slate-300 mt-1.5 line-clamp-2 leading-snug">${stepEvt.observacion}</p>` : ''}
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </article>
  `).join('');

  triggerLucide();
}

async function advanceExpStatus(expId) {
  const exp = state.expedientes.find(e => e.expediente_id === expId);
  if (!exp) return;

  const currentIndex = EXPEDIENTE_SEQUENCE.indexOf(exp.estado_actual);
  if (currentIndex === -1 || currentIndex >= EXPEDIENTE_SEQUENCE.length - 1) return;

  const nextStatus = EXPEDIENTE_SEQUENCE[currentIndex + 1];
  const meta = EXPEDIENTE_TRANSITION_NOTES[nextStatus] || {
    observacion: 'Avance de etapa en flujo administrativo',
    autor: 'Decanato'
  };

  const newEvt = {
    estado: nextStatus,
    fecha: formatCurrentTimestamp(),
    observacion: meta.observacion,
    autor: meta.autor
  };

  exp.estado_actual = nextStatus;
  exp.historial_estados.push(newEvt);
  persistExpedientes();
  renderSeguimiento();

  try {
    await patchTramiteStatus(expId, {
      nuevo_estado: nextStatus,
      observacion: newEvt.observacion,
      autor: newEvt.autor
    });
  } catch {
    // Local state already persisted
  }
}

async function downloadExistingExpPdf(expId) {
  try {
    const blob = await fetchExpedientePdfBlob(expId);
    const url = window.URL.createObjectURL(blob);
    downloadBlobUrl(url, `FUT_${expId}.pdf`);
  } catch {
    alert(`Descargando copia del expediente ${expId}`);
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
