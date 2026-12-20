import { ROLE_LABELS } from '../config/constants.js';
import { state } from '../state/store.js';
import {
  fetchKnowledgeStatus,
  previewKnowledgeUpload,
  indexKnowledgeChunks,
  fetchAdminTramites,
  updateAdminTramiteStatus,
  fetchAdminAnalytics,
  fetchAdminUsers,
  updateAdminUserRole
} from '../api/adminApi.js';
import { fetchExpedientePdfBlob } from '../api/tramitesApi.js';
import { updateSidebarChunkCount } from '../components/sidebar.js';
import { triggerLucide, escapeHtml, downloadBlobUrl } from '../utils/dom.js';

let tupaChartInstance = null;
let ragChartInstance = null;

function showAdminBanner(containerId, msg, isError = false) {
  const el = document.getElementById(containerId);
  if (!el) return;
  el.className = isError
    ? 'p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-xs font-medium'
    : 'p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-200 text-xs font-medium';
  el.innerText = msg;
  el.classList.remove('hidden');
}

function hideAdminBanner(containerId) {
  const el = document.getElementById(containerId);
  if (el) el.classList.add('hidden');
}

function syncSubTabUI() {
  const subTabs = ['knowledge', 'tramites', 'analytics'];
  const activeCls = 'px-4 py-2 rounded-xl text-xs font-bold btn-uns-primary flex items-center gap-2';
  const inactiveCls =
    'px-4 py-2 rounded-xl text-xs font-semibold bento-card text-slate-600 dark:text-slate-300 hover:border-uns-burgundy/50 flex items-center gap-2 cursor-pointer transition';

  subTabs.forEach((tab) => {
    const btn = document.getElementById(`admin-subtab-btn-${tab}`);
    const panel = document.getElementById(`admin-panel-${tab}`);
    const isActive = state.adminSubTab === tab;
    if (btn) btn.className = isActive ? activeCls : inactiveCls;
    if (panel) panel.classList.toggle('hidden', !isActive);
  });
  triggerLucide();
}

/* ============================================================================
 * SUB-TAB 1: BASE DE CONOCIMIENTO (HU11, HU12, HU14)
 * ============================================================================ */

async function loadKnowledgeStatus() {
  const kpiBox = document.getElementById('admin-kb-kpis');
  const sourcesBox = document.getElementById('admin-kb-sources');
  if (!kpiBox) return;

  try {
    const data = await fetchKnowledgeStatus();
    const totalChunks = Number(data.total_chunks ?? data.chunks_indexed ?? 0);
    const connected = Boolean(data.connected_to_supabase ?? data.supabase_connected ?? false);
    const model = data.embeddings_model || 'gemini-embedding-001';
    const sourcesRaw = data.sources || data.by_source || data.fuentes || [];

    updateSidebarChunkCount(totalChunks);

    let sourcesList = [];
    if (Array.isArray(sourcesRaw)) {
      sourcesList = sourcesRaw.map(s => ({
        fuente: s.fuente || s.name || s.source || 'Normativa UNS',
        count: Number(s.count ?? s.chunks ?? 0)
      }));
    } else if (sourcesRaw && typeof sourcesRaw === 'object') {
      sourcesList = Object.entries(sourcesRaw).map(([fuente, count]) => ({
        fuente,
        count: Number(count || 0)
      }));
    }

    kpiBox.innerHTML = `
      <div class="p-4 rounded-2xl bento-card flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-uns-burgundy/12 dark:bg-uns-burgundy/25 text-uns-burgundy dark:text-rose-300 flex items-center justify-center flex-shrink-0">
          <i data-lucide="database" class="w-5 h-5"></i>
        </div>
        <div>
          <div class="text-lg font-extrabold font-mono text-slate-900 dark:text-white leading-none">${totalChunks}</div>
          <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Chunks Indexados</div>
        </div>
      </div>

      <div class="p-4 rounded-2xl bento-card flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl ${connected ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400' : 'bg-amber-500/12 text-amber-600 dark:text-amber-300'} flex items-center justify-center flex-shrink-0">
          <i data-lucide="cloud" class="w-5 h-5"></i>
        </div>
        <div>
          <div class="text-sm font-extrabold text-slate-900 dark:text-white leading-none">${connected ? 'pgvector Activo' : 'Memoria Local'}</div>
          <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Supabase Vector Store</div>
        </div>
      </div>

      <div class="p-4 rounded-2xl bento-card flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-300 flex items-center justify-center flex-shrink-0">
          <i data-lucide="cpu" class="w-5 h-5"></i>
        </div>
        <div class="min-w-0">
          <div class="text-xs font-extrabold font-mono text-slate-900 dark:text-white truncate">${escapeHtml(model)}</div>
          <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Modelo Embeddings (${data.embeddings_dimension || 768}d)</div>
        </div>
      </div>

      <div class="p-4 rounded-2xl bento-card flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-violet-500/12 text-violet-600 dark:text-violet-300 flex items-center justify-center flex-shrink-0">
          <i data-lucide="library" class="w-5 h-5"></i>
        </div>
        <div>
          <div class="text-lg font-extrabold font-mono text-slate-900 dark:text-white leading-none">${sourcesList.length}</div>
          <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Fuentes Normativas</div>
        </div>
      </div>
    `;

    if (sourcesBox) {
      if (sourcesList.length === 0) {
        sourcesBox.innerHTML = '<p class="text-xs text-slate-400">Sin desglose de fuentes disponible.</p>';
      } else {
        sourcesBox.innerHTML = sourcesList.map(s => `
          <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 text-xs">
            <span class="font-medium text-slate-700 dark:text-slate-200 truncate">${escapeHtml(s.fuente)}</span>
            <span class="font-mono font-bold text-[11px] px-2 py-0.5 rounded bg-uns-burgundy/10 dark:bg-uns-burgundy/25 text-uns-burgundy dark:text-rose-200 flex-shrink-0">${s.count ?? s.chunks_count ?? 0} chunks</span>
          </div>
        `).join('');
      }
    }
    triggerLucide();
  } catch (err) {
    showAdminBanner('admin-kb-alert', err.detail || err.message || 'Error consultando estado de la base vectorial.', true);
  }
}

function renderPreviewChunks() {
  const section = document.getElementById('admin-kb-preview-section');
  const listEl = document.getElementById('admin-kb-preview-list');
  const countEl = document.getElementById('admin-kb-preview-count');
  if (!section || !listEl) return;

  const chunks = state.previewChunks || [];
  section.classList.toggle('hidden', chunks.length === 0);
  if (countEl) countEl.innerText = `${chunks.length} fragmento(s)`;

  if (chunks.length === 0) {
    listEl.innerHTML = '';
    return;
  }

  listEl.innerHTML = chunks.map((c, idx) => {
    const keywords = Array.isArray(c.palabras_clave)
      ? c.palabras_clave.join(', ')
      : String(c.palabras_clave || '');
    return `
      <div data-chunk-idx="${idx}" class="p-4 rounded-xl bg-slate-50/90 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700/80 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-uns-burgundy/12 text-uns-burgundy dark:text-rose-200">
            Chunk #${idx + 1} • ${escapeHtml(c.chunk_id || `NEW-${idx + 1}`)}
          </span>
          <button type="button" data-remove-chunk="${idx}" class="text-[11px] text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1 cursor-pointer">
            <i data-lucide="trash-2" class="w-3 h-3"></i>
            <span>Quitar</span>
          </button>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div>
            <label class="block text-[10px] font-semibold text-slate-500 mb-1">Título</label>
            <input data-chunk-field="titulo" type="text" value="${escapeHtml(c.titulo || '')}" class="w-full uns-input bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white" />
          </div>
          <div>
            <label class="block text-[10px] font-semibold text-slate-500 mb-1">Identificador Normativo</label>
            <input data-chunk-field="identificador_normativo" type="text" value="${escapeHtml(c.identificador_normativo || '')}" class="w-full uns-input font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white" />
          </div>
        </div>
        <div class="text-xs">
          <label class="block text-[10px] font-semibold text-slate-500 mb-1">Contenido del Chunk</label>
          <textarea data-chunk-field="contenido" rows="3" class="w-full uns-input bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white leading-relaxed">${escapeHtml(c.contenido || '')}</textarea>
        </div>
        <div class="text-xs">
          <label class="block text-[10px] font-semibold text-slate-500 mb-1">Palabras Clave (separadas por coma)</label>
          <input data-chunk-field="palabras_clave" type="text" value="${escapeHtml(keywords)}" class="w-full uns-input bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white" />
        </div>
      </div>
    `;
  }).join('');

  triggerLucide();
}

function collectEditedPreviewChunks() {
  const cards = document.querySelectorAll('#admin-kb-preview-list [data-chunk-idx]');
  return Array.from(cards).map((card) => {
    const idx = Number(card.getAttribute('data-chunk-idx'));
    const orig = state.previewChunks[idx] || {};
    const titulo = card.querySelector('[data-chunk-field="titulo"]')?.value.trim() || orig.titulo || 'Fragmento Normativo';
    const identificador_normativo =
      card.querySelector('[data-chunk-field="identificador_normativo"]')?.value.trim() ||
      orig.identificador_normativo ||
      'Norma UNS';
    const contenido = card.querySelector('[data-chunk-field="contenido"]')?.value.trim() || orig.contenido || '';
    const kwRaw = card.querySelector('[data-chunk-field="palabras_clave"]')?.value || '';
    const palabras_clave = kwRaw
      .split(',')
      .map(k => k.trim())
      .filter(Boolean);

    return {
      ...orig,
      titulo,
      identificador_normativo,
      contenido,
      palabras_clave
    };
  }).filter(c => c.contenido.length > 0);
}

async function handlePreviewKnowledge(e) {
  e.preventDefault();
  hideAdminBanner('admin-kb-alert');

  const fileInput = document.getElementById('admin-kb-file');
  const rawText = document.getElementById('admin-kb-raw-text')?.value.trim() || '';
  const fuente = document.getElementById('admin-kb-fuente')?.value.trim() || 'Normativa Institucional UNS';
  const tipo_documento = document.getElementById('admin-kb-tipo')?.value || 'Reglamento';
  const identificador_normativo =
    document.getElementById('admin-kb-identificador')?.value.trim() || 'Directiva UNS 2026';
  const seccion = document.getElementById('admin-kb-seccion')?.value.trim() || 'Disposiciones Generales';

  const file = fileInput?.files?.[0] || null;
  if (!file && !rawText) {
    showAdminBanner('admin-kb-alert', 'Selecciona un archivo (PDF/TXT/MD) o pega texto normativo para previsualizar.', true);
    return;
  }

  const formData = new FormData();
  if (file) formData.append('file', file);
  if (rawText) formData.append('raw_text', rawText);
  formData.append('fuente', fuente);
  formData.append('tipo_documento', tipo_documento);
  formData.append('identificador_normativo', identificador_normativo);
  formData.append('seccion', seccion);

  const btn = document.getElementById('admin-kb-preview-btn');
  const origHtml = btn?.innerHTML;
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>Segmentando documento...</span>';
    triggerLucide();
  }

  try {
    const res = await previewKnowledgeUpload(formData);
    const rawChunks = Array.isArray(res) ? res : (res.chunks || res.preview_chunks || []);
    if (!rawChunks.length) {
      showAdminBanner('admin-kb-alert', 'No se extrajeron chunks válidos del documento proporcionado.', true);
      return;
    }
    const chunks = rawChunks.map((c) => ({
      ...c,
      identificador_normativo:
        identificador_normativo && /^Sección\s+\d+$/i.test(c.identificador_normativo || '')
          ? identificador_normativo
          : (c.identificador_normativo || identificador_normativo),
      seccion: seccion || c.seccion || 'General'
    }));
    state.previewChunks = chunks;
    renderPreviewChunks();
    showAdminBanner(
      'admin-kb-alert',
      `Se generaron ${chunks.length} chunk(s) listos para revisión (HU11). Revisa o edita los campos y pulsa "Vectorizar e Indexar en pgvector".`
    );
  } catch (err) {
    showAdminBanner('admin-kb-alert', err.detail || err.message || 'Error generando previsualización de chunks.', true);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = origHtml;
      triggerLucide();
    }
  }
}

async function handleIndexKnowledge() {
  hideAdminBanner('admin-kb-alert');
  const chunks = collectEditedPreviewChunks();
  if (!chunks.length) {
    showAdminBanner('admin-kb-alert', 'No hay chunks válidos para indexar.', true);
    return;
  }

  const btn = document.getElementById('admin-kb-index-btn');
  const origHtml = btn?.innerHTML;
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>Vectorizando en pgvector...</span>';
    triggerLucide();
  }

  try {
    const res = await indexKnowledgeChunks(chunks);
    const indexedCount = res.chunks_indexed ?? res.indexed_count ?? chunks.length;
    const totalCount = res.total_chunks;
    state.previewChunks = [];
    renderPreviewChunks();

    const fileInput = document.getElementById('admin-kb-file');
    const rawText = document.getElementById('admin-kb-raw-text');
    if (fileInput) fileInput.value = '';
    if (rawText) rawText.value = '';

    if (typeof totalCount === 'number') updateSidebarChunkCount(totalCount);
    await loadKnowledgeStatus();
    showAdminBanner(
      'admin-kb-alert',
      `Vectorización completada (HU12): ${indexedCount} chunk(s) indexados exitosamente en la base vectorial.`
    );
  } catch (err) {
    showAdminBanner('admin-kb-alert', err.detail || err.message || 'Error indexando chunks en pgvector.', true);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = origHtml;
      triggerLucide();
    }
  }
}

/* ============================================================================
 * SUB-TAB 2: BANDEJA DE EXPEDIENTES (HU34)
 * ============================================================================ */

function renderAdminStatusBadge(status) {
  const styles = {
    BORRADOR: 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
    ENVIADO_MESA_PARTES: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
    EN_EVALUACION: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    APROBADO: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    OBSERVADO: 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
  };
  const cls = styles[status] || styles.BORRADOR;
  return `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${cls}">${escapeHtml(status)}</span>`;
}

async function loadAdminTramites() {
  const listEl = document.getElementById('admin-tramites-list');
  if (!listEl) return;

  const estado = document.getElementById('admin-tramites-estado')?.value || '';
  const q = document.getElementById('admin-tramites-search')?.value || '';

  listEl.innerHTML = '<div class="p-6 text-center text-xs text-slate-400">Cargando bandeja global de expedientes...</div>';

  try {
    const data = await fetchAdminTramites(estado, q);
    const items = Array.isArray(data) ? data : (data.items || data.tramites || []);

    if (items.length === 0) {
      listEl.innerHTML = `
        <div class="p-8 text-center bento-card rounded-2xl text-xs text-slate-500 dark:text-slate-400">
          No hay expedientes que coincidan con los filtros actuales.
        </div>
      `;
      return;
    }

    listEl.innerHTML = items.map((exp) => {
      const id = exp.expediente_id;
      const selectableStatuses = ['ENVIADO_MESA_PARTES', 'EN_EVALUACION', 'APROBADO', 'OBSERVADO'];
      return `
        <div class="p-4 rounded-2xl bento-card space-y-3">
          <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 border-b border-slate-200/70 dark:border-slate-800/80 pb-3">
            <div class="space-y-1 min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-mono font-bold text-xs px-2 py-0.5 rounded bg-uns-burgundy/12 text-uns-burgundy dark:text-rose-200">${escapeHtml(id)}</span>
                ${renderAdminStatusBadge(exp.estado_actual)}
                <span class="text-[11px] font-mono text-slate-400">${escapeHtml(exp.fecha_registro || '')}</span>
              </div>
              <h4 class="font-bold text-sm text-slate-900 dark:text-white">${escapeHtml(exp.tramite_nombre)}</h4>
              <p class="text-xs text-slate-500 dark:text-slate-400">
                Solicitante: <strong class="text-slate-700 dark:text-slate-200">${escapeHtml(exp.nombres_apellidos)}</strong>
                • Cód: <span class="font-mono">${escapeHtml(exp.codigo_estudiante)}</span>
                ${exp.creditos_declarados != null ? `• <span class="font-mono">${exp.creditos_declarados} cr.</span>` : ''}
                ${exp.ruc_empresa ? `• RUC <span class="font-mono">${escapeHtml(exp.ruc_empresa)}</span>` : ''}
              </p>
            </div>
            <button type="button" data-admin-dl-pdf="${escapeHtml(id)}" class="px-3 py-1.5 rounded-xl bento-card hover:border-uns-burgundy/50 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 self-start lg:self-auto cursor-pointer">
              <i data-lucide="file-down" class="w-3.5 h-3.5 text-uns-burgundy dark:text-rose-300"></i>
              <span>PDF</span>
            </button>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center text-xs">
            <div class="md:col-span-3">
              <select data-admin-status-select="${escapeHtml(id)}" class="w-full uns-input bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-2 text-xs text-slate-900 dark:text-white">
                ${selectableStatuses.map(st => `<option value="${st}" ${exp.estado_actual === st ? 'selected' : ''}>${st}</option>`).join('')}
              </select>
            </div>
            <div class="md:col-span-6">
              <input data-admin-obs-input="${escapeHtml(id)}" type="text" placeholder="Observación administrativa obligatoria (ej. Documentación verificada conforme)..." class="w-full uns-input bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white" />
            </div>
            <div class="md:col-span-3">
              <button type="button" data-admin-save-status="${escapeHtml(id)}" class="w-full px-3 py-2 rounded-xl btn-uns-primary text-xs font-semibold flex items-center justify-center gap-1.5">
                <i data-lucide="save" class="w-3.5 h-3.5"></i>
                <span>Actualizar Estado</span>
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    triggerLucide();
  } catch (err) {
    showAdminBanner('admin-tramites-alert', err.detail || err.message || 'Error cargando expedientes.', true);
    listEl.innerHTML = '';
  }
}

async function handleAdminUpdateTramiteStatus(expId) {
  hideAdminBanner('admin-tramites-alert');
  const selectEl = document.querySelector(`[data-admin-status-select="${CSS.escape(expId)}"]`);
  const obsEl = document.querySelector(`[data-admin-obs-input="${CSS.escape(expId)}"]`);
  const nuevo_estado = selectEl?.value || 'EN_EVALUACION';
  const observacion = obsEl?.value.trim() || '';

  if (observacion.length < 4) {
    showAdminBanner('admin-tramites-alert', `Ingresa una observación administrativa obligatoria para actualizar ${expId}.`, true);
    obsEl?.focus();
    return;
  }

  try {
    await updateAdminTramiteStatus(expId, {
      nuevo_estado,
      observacion,
      autor: `${state.user?.nombres || 'Administrador'} (Admin UNS)`
    });
    showAdminBanner('admin-tramites-alert', `Expediente ${expId} actualizado a ${nuevo_estado} y registrado en auditoría.`);
    await loadAdminTramites();
  } catch (err) {
    showAdminBanner('admin-tramites-alert', err.detail || err.message || 'Error actualizando estado.', true);
  }
}

/* ============================================================================
 * SUB-TAB 3: ANALÍTICA, ROLES Y AUDITORÍA (HU35, HU36, HU04, SC-003)
 * ============================================================================ */

function getChartPalette() {
  const dark = state.darkMode;
  return {
    textColor: dark ? '#cbd5e1' : '#334155',
    gridColor: dark ? 'rgba(51, 65, 85, 0.45)' : 'rgba(203, 213, 225, 0.65)',
    burgundy: '#943735',
    burgundySoft: 'rgba(148, 55, 53, 0.8)',
    emerald: '#10b981',
    amber: '#f59e0b',
    sky: '#0ea5e9',
    rose: '#f43f5e'
  };
}

export function renderAdminCharts(analyticsData) {
  if (!analyticsData || typeof window.Chart === 'undefined') return;
  const palette = getChartPalette();

  // Chart 1: Trámites TUPA más solicitados (HU35)
  const tupaCanvas = document.getElementById('admin-chart-tupa');
  if (tupaCanvas) {
    if (tupaChartInstance) {
      tupaChartInstance.destroy();
      tupaChartInstance = null;
    }

    const rawTupa =
      analyticsData.tramites_mas_solicitados ||
      analyticsData.top_tramites ||
      analyticsData.tramites_by_tupa ||
      [];

    const labels = rawTupa.length
      ? rawTupa.map(item => {
          const name = item.tramite_nombre || item.nombre || item.label || `TUPA ${item.numero_tupa || ''}`;
          return name.length > 34 ? `${name.slice(0, 32)}…` : name;
        })
      : ['Carta PPP (N.° 18)', 'Certificado Estudios (N.° 16)', 'Reserva Matrícula (N.° 13)'];

    const values = rawTupa.length
      ? rawTupa.map(item => Number(item.count ?? item.total ?? 0))
      : [0, 0, 0];

    tupaChartInstance = new window.Chart(tupaCanvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Solicitudes',
            data: values,
            backgroundColor: palette.burgundySoft,
            borderColor: palette.burgundy,
            borderWidth: 1,
            borderRadius: 6
          }
        ]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false }
        },
        scales: {
          x: {
            beginAtZero: true,
            ticks: { color: palette.textColor, precision: 0 },
            grid: { color: palette.gridColor }
          },
          y: {
            ticks: { color: palette.textColor, font: { size: 11 } },
            grid: { display: false }
          }
        }
      }
    });
  }

  // Chart 2: Consultas Frecuentes y Satisfacción (HU36)
  const ragCanvas = document.getElementById('admin-chart-rag');
  if (ragCanvas) {
    if (ragChartInstance) {
      ragChartInstance.destroy();
      ragChartInstance = null;
    }

    const rawCats =
      analyticsData.consultas_frecuentes ||
      analyticsData.top_chat_categories ||
      analyticsData.consultas_por_categoria ||
      [];

    let labels = [];
    let values = [];
    if (rawCats.length > 0) {
      labels = rawCats.map(c => c.categoria || c.label || 'General');
      values = rawCats.map(c => Number(c.count ?? c.total ?? 0));
    } else {
      const fb = analyticsData.feedback_stats || analyticsData.feedback || {};
      const up = Number(fb.up ?? fb.positivos ?? analyticsData.feedback_up ?? 0);
      const down = Number(fb.down ?? fb.negativos ?? analyticsData.feedback_down ?? 0);
      labels = ['Respuestas Útiles (👍)', 'Reportadas (👎)'];
      values = [up, down];
    }

    ragChartInstance = new window.Chart(ragCanvas.getContext('2d'), {
      type: 'doughnut',
      data: {
        labels,
        datasets: [
          {
            data: values.some(v => v > 0) ? values : [1],
            backgroundColor: values.some(v => v > 0)
              ? [palette.burgundy, palette.emerald, palette.sky, palette.amber, palette.rose]
              : [palette.gridColor],
            borderWidth: 0
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '62%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              color: palette.textColor,
              boxWidth: 12,
              padding: 12,
              font: { size: 11 }
            }
          }
        }
      }
    });
  }
}

function renderAuditEventBadge(eventType) {
  const t = String(eventType || 'event');
  if (t.includes('rate_limit') || t.includes('injection') || t.includes('denied')) {
    return `<span class="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/25">${escapeHtml(t)}</span>`;
  }
  if (t.includes('corpus') || t.includes('ingest') || t.includes('role')) {
    return `<span class="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25">${escapeHtml(t)}</span>`;
  }
  return `<span class="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/25">${escapeHtml(t)}</span>`;
}

async function loadAnalyticsAndUsers() {
  const kpiBox = document.getElementById('admin-analytics-kpis');
  const usersBody = document.getElementById('admin-users-table-body');
  const auditBody = document.getElementById('admin-audit-table-body');

  try {
    const [analytics, usersData] = await Promise.all([
      fetchAdminAnalytics(),
      fetchAdminUsers()
    ]);

    state.adminAnalyticsCache = analytics;

    const kpis = analytics.kpis || {};
    const totalTramites = Number(kpis.total_tramites ?? analytics.total_tramites ?? 0);
    const totalQueries = Number(
      kpis.total_consultas_chat ??
      analytics.total_chat_queries ??
      analytics.total_queries ??
      0
    );
    const satisfactionPct = Number(
      kpis.satisfaccion_chat_pct ??
      analytics.feedback_stats?.tasa_satisfaccion_pct ??
      analytics.satisfaction_pct ??
      100
    );
    const secSum =
      Number(kpis.consultas_bloqueadas_seguridad ?? 0) +
      Number(kpis.rate_limit_eventos ?? 0);
    const securityEventsCount =
      secSum > 0
        ? secSum
        : Number(
            analytics.security_events_count ??
            (Array.isArray(analytics.audit_logs) ? analytics.audit_logs.length : 0)
          );

    if (kpiBox) {
      kpiBox.innerHTML = `
        <div class="p-4 rounded-2xl bento-card flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-uns-burgundy/12 dark:bg-uns-burgundy/25 text-uns-burgundy dark:text-rose-300 flex items-center justify-center">
            <i data-lucide="files" class="w-5 h-5"></i>
          </div>
          <div>
            <div class="text-lg font-extrabold font-mono text-slate-900 dark:text-white leading-none">${totalTramites}</div>
            <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Total Trámites (HU35)</div>
          </div>
        </div>

        <div class="p-4 rounded-2xl bento-card flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-300 flex items-center justify-center">
            <i data-lucide="messages-square" class="w-5 h-5"></i>
          </div>
          <div>
            <div class="text-lg font-extrabold font-mono text-slate-900 dark:text-white leading-none">${totalQueries}</div>
            <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Consultas RAG (HU36)</div>
          </div>
        </div>

        <div class="p-4 rounded-2xl bento-card flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <i data-lucide="thumbs-up" class="w-5 h-5"></i>
          </div>
          <div>
            <div class="text-lg font-extrabold font-mono text-slate-900 dark:text-white leading-none">${Math.round(satisfactionPct)}%</div>
            <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Satisfacción 👍 (HU20)</div>
          </div>
        </div>

        <div class="p-4 rounded-2xl bento-card flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <i data-lucide="shield-alert" class="w-5 h-5"></i>
          </div>
          <div>
            <div class="text-lg font-extrabold font-mono text-slate-900 dark:text-white leading-none">${securityEventsCount}</div>
            <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Eventos Seguridad (SC-003)</div>
          </div>
        </div>
      `;
    }

    renderAdminCharts(analytics);

    // Users table (HU04)
    const users = Array.isArray(usersData) ? usersData : (usersData.users || usersData.items || []);
    if (usersBody) {
      if (users.length === 0) {
        usersBody.innerHTML = '<tr><td colspan="5" class="py-4 text-center text-slate-400">No hay usuarios registrados.</td></tr>';
      } else {
        usersBody.innerHTML = users.map(u => {
          const uid = u.id || u.user_id;
          return `
            <tr class="border-t border-slate-200/60 dark:border-slate-800/80">
              <td class="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">${escapeHtml(u.nombres || '')} ${escapeHtml(u.apellidos || '')}</td>
              <td class="py-2.5 pr-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">${escapeHtml(u.email || u.correo || '')}</td>
              <td class="py-2.5 pr-3 font-mono text-[11px] text-slate-500">${escapeHtml(u.codigo_estudiante || u.codigo || '-')} • ${Number(u.creditos_aprobados ?? 0)} cr.</td>
              <td class="py-2.5 pr-3">
                <select data-user-role-select="${escapeHtml(uid)}" class="uns-input bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-900 dark:text-white">
                  <option value="estudiante" ${u.rol === 'estudiante' ? 'selected' : ''}>${ROLE_LABELS.estudiante}</option>
                  <option value="docente_tutor" ${u.rol === 'docente_tutor' ? 'selected' : ''}>${ROLE_LABELS.docente_tutor}</option>
                  <option value="admin" ${u.rol === 'admin' ? 'selected' : ''}>${ROLE_LABELS.admin}</option>
                </select>
              </td>
              <td class="py-2.5 text-right">
                <button type="button" data-save-user-role="${escapeHtml(uid)}" class="px-2.5 py-1 rounded-lg btn-uns-primary text-[11px] font-semibold">Guardar</button>
              </td>
            </tr>
          `;
        }).join('');
      }
    }

    // Security Audit Logs (SC-003)
    const auditLogs = analytics.audit_logs || analytics.recent_audit_logs || [];
    if (auditBody) {
      if (auditLogs.length === 0) {
        auditBody.innerHTML = '<tr><td colspan="5" class="py-4 text-center text-slate-400">Sin eventos registrados en auditoría.</td></tr>';
      } else {
        auditBody.innerHTML = auditLogs.slice(0, 30).map(ev => `
          <tr class="border-t border-slate-200/60 dark:border-slate-800/80">
            <td class="py-2 pr-3 font-mono text-[10px] text-slate-500 whitespace-nowrap">${escapeHtml((ev.created_at || ev.timestamp || '').replace('T', ' ').slice(0, 19))}</td>
            <td class="py-2 pr-3">${renderAuditEventBadge(ev.event_type)}</td>
            <td class="py-2 pr-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">${escapeHtml(ev.email || 'sistema')}</td>
            <td class="py-2 pr-3 font-mono text-[10px] text-slate-500">${escapeHtml(ev.endpoint || '-')}</td>
            <td class="py-2 text-[11px] text-slate-700 dark:text-slate-200">${escapeHtml(ev.detail || '')}</td>
          </tr>
        `).join('');
      }
    }

    triggerLucide();
  } catch (err) {
    showAdminBanner('admin-analytics-alert', err.detail || err.message || 'Error cargando analítica y usuarios.', true);
  }
}

async function handleSaveUserRole(userId) {
  hideAdminBanner('admin-analytics-alert');
  const selectEl = document.querySelector(`[data-user-role-select="${CSS.escape(userId)}"]`);
  const rol = selectEl?.value;
  if (!rol) return;

  try {
    await updateAdminUserRole(userId, rol);
    showAdminBanner('admin-analytics-alert', `Rol actualizado correctamente a "${ROLE_LABELS[rol] || rol}" (HU04).`);
    await loadAnalyticsAndUsers();
  } catch (err) {
    showAdminBanner('admin-analytics-alert', err.detail || err.message || 'No se pudo actualizar el rol.', true);
  }
}

/* ============================================================================
 * PUBLIC RENDER / INIT
 * ============================================================================ */

export function renderAdminView() {
  if (!(state.isAuthenticated && state.user?.rol === 'admin')) return;
  syncSubTabUI();

  if (state.adminSubTab === 'knowledge') {
    loadKnowledgeStatus();
    renderPreviewChunks();
  } else if (state.adminSubTab === 'tramites') {
    loadAdminTramites();
  } else if (state.adminSubTab === 'analytics') {
    loadAnalyticsAndUsers();
  }
}

export function initAdminView() {
  ['knowledge', 'tramites', 'analytics'].forEach((subTab) => {
    document.getElementById(`admin-subtab-btn-${subTab}`)?.addEventListener('click', () => {
      state.adminSubTab = subTab;
      renderAdminView();
    });
  });

  // Sub-tab 1: Knowledge
  document.getElementById('admin-kb-form')?.addEventListener('submit', handlePreviewKnowledge);
  document.getElementById('admin-kb-index-btn')?.addEventListener('click', handleIndexKnowledge);
  document.getElementById('admin-kb-clear-preview-btn')?.addEventListener('click', () => {
    state.previewChunks = [];
    renderPreviewChunks();
  });
  document.getElementById('admin-kb-preview-list')?.addEventListener('click', (e) => {
    const rmBtn = e.target.closest('[data-remove-chunk]');
    if (!rmBtn) return;
    const idx = Number(rmBtn.getAttribute('data-remove-chunk'));
    state.previewChunks.splice(idx, 1);
    renderPreviewChunks();
  });

  // Sub-tab 2: Tramites
  document.getElementById('admin-tramites-estado')?.addEventListener('change', loadAdminTramites);
  document.getElementById('admin-tramites-refresh')?.addEventListener('click', loadAdminTramites);
  let searchDebounce = null;
  document.getElementById('admin-tramites-search')?.addEventListener('input', () => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(loadAdminTramites, 300);
  });

  document.getElementById('admin-tramites-list')?.addEventListener('click', async (e) => {
    const saveBtn = e.target.closest('[data-admin-save-status]');
    if (saveBtn) {
      await handleAdminUpdateTramiteStatus(saveBtn.getAttribute('data-admin-save-status'));
      return;
    }
    const dlBtn = e.target.closest('[data-admin-dl-pdf]');
    if (dlBtn) {
      const expId = dlBtn.getAttribute('data-admin-dl-pdf');
      try {
        const blob = await fetchExpedientePdfBlob(expId);
        const url = window.URL.createObjectURL(blob);
        downloadBlobUrl(url, `FUT_${expId}.pdf`);
      } catch (err) {
        showAdminBanner('admin-tramites-alert', err.detail || `Error descargando PDF de ${expId}.`, true);
      }
    }
  });

  // Sub-tab 3: Users & Analytics
  document.getElementById('admin-analytics-refresh')?.addEventListener('click', loadAnalyticsAndUsers);
  document.getElementById('admin-users-table-body')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-save-user-role]');
    if (btn) handleSaveUserRole(btn.getAttribute('data-save-user-role'));
  });

  // Re-render charts on light/dark theme switch
  window.addEventListener('nexus:theme-changed', () => {
    if (state.currentTab === 'admin' && state.adminSubTab === 'analytics' && state.adminAnalyticsCache) {
      renderAdminCharts(state.adminAnalyticsCache);
    }
  });
}
