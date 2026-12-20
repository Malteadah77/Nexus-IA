import { state, persistExpedientes } from '../state/store.js';
import { generateFutPdfBlob, registerTramite } from '../api/tramitesApi.js';
import { buildFutText, buildFutPdfPayload } from '../utils/futFormatter.js';
import {
  triggerLucide,
  escapeHtml,
  downloadBlobUrl,
  copyToClipboard,
  formatCurrentTimestamp
} from '../utils/dom.js';

const MIN_PPP_CREDITS = 140;

function showStep2Error(msg) {
  const box = document.getElementById('step2-error-banner');
  if (!box) return;
  box.innerHTML = `
    <div class="flex items-start gap-2.5">
      <i data-lucide="alert-octagon" class="w-4 h-4 text-rose-600 dark:text-rose-400 flex-shrink-0 mt-0.5"></i>
      <div class="text-xs leading-relaxed">${escapeHtml(msg)}</div>
    </div>
  `;
  box.classList.remove('hidden');
  triggerLucide();
}

function clearStep2Error() {
  const box = document.getElementById('step2-error-banner');
  if (box) {
    box.classList.add('hidden');
    box.innerHTML = '';
  }
}

function getCurrentJustification() {
  const p = state.selectedTupa;
  const justifInput = document.getElementById('step2-justificacion');
  return justifInput ? justifInput.value.trim() : (p?.fundamentacion_ejemplo || '');
}

function getFormattedFutText() {
  return buildFutText({
    procedure: state.selectedTupa,
    user: state.user,
    justificacion: getCurrentJustification(),
    empresa: state.futEmpresa,
    representante: state.futRepresentante,
    ruc: state.futRucEmpresa
  });
}

function renderTupaGrid() {
  const grid = document.getElementById('wizard-tupa-grid');
  if (!grid) return;

  grid.innerHTML = state.tupaCatalog.map((p, idx) => {
    const isSel = state.selectedTupa?.num === p.num;
    return `
      <div data-select-tupa="${p.num}" role="button" tabindex="0" class="p-4 rounded-2xl text-left flex flex-col justify-between gap-3 animate-fade-up stagger-${(idx % 4) + 1} ${
        isSel
          ? 'bento-card cursor-pointer bg-uns-burgundy/10 dark:bg-uns-burgundy/20 border-uns-burgundy ring-2 ring-uns-burgundy/40'
          : 'bento-card bento-card-interactive'
      }">
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[10px] font-bold px-2.5 py-0.5 rounded-md ${
              isSel
                ? 'bg-uns-burgundy text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }">
              N.° ${p.num} • ${escapeHtml(p.categoria)}
            </span>
            <span class="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 font-mono flex items-center gap-1">
              <i data-lucide="clock" class="w-3 h-3"></i>
              ${escapeHtml(p.dias)}
            </span>
          </div>
          <h4 class="font-bold text-sm text-slate-900 dark:text-white leading-snug">${escapeHtml(p.nombre)}</h4>
          <p class="text-[11px] text-uns-burgundy dark:text-rose-300 font-medium">${escapeHtml(p.autoridad)}</p>
          <p class="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">${escapeHtml(p.reqs)}</p>
        </div>
        <div class="pt-2.5 border-t border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between text-[11px]">
          <span class="font-medium text-slate-600 dark:text-slate-400 truncate pr-2">${escapeHtml(p.costo)}</span>
          <span class="font-bold flex items-center gap-1 flex-shrink-0 ${isSel ? 'text-uns-burgundy dark:text-rose-300' : 'text-slate-400'}">
            ${isSel
              ? '<i data-lucide="check-circle-2" class="w-3.5 h-3.5"></i><span>Seleccionado</span>'
              : '<span>Seleccionar</span><i data-lucide="arrow-right" class="w-3.5 h-3.5"></i>'}
          </span>
        </div>
      </div>
    `;
  }).join('');
  triggerLucide();
}

function renderCreditsNormativeGuard(procedure) {
  const guardEl = document.getElementById('step2-creditos-guard');
  const downloadBtn = document.getElementById('step2-download-btn');
  if (!guardEl) return;

  if (!procedure?.requiere_empresa) {
    guardEl.classList.add('hidden');
    guardEl.innerHTML = '';
    if (downloadBtn) downloadBtn.disabled = false;
    return;
  }

  const creditos = Number(state.user?.creditos_aprobados ?? 0);
  guardEl.classList.remove('hidden');

  if (creditos < MIN_PPP_CREDITS) {
    guardEl.innerHTML = `
      <div class="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/55 border-2 border-rose-400/70 dark:border-rose-700 space-y-2.5 animate-fade-up">
        <div class="flex items-start gap-2.5">
          <div class="w-8 h-8 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-300 flex items-center justify-center flex-shrink-0">
            <i data-lucide="shield-alert" class="w-4 h-4"></i>
          </div>
          <div class="space-y-1 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-xs font-extrabold text-rose-800 dark:text-rose-200">
                Bloqueo Normativo SC-002 (Art. 15 R.R. N.° 026-92-UNS)
              </span>
              <span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-rose-600 text-white">
                ${creditos} / 140 cr.
              </span>
            </div>
            <p class="text-xs text-rose-700 dark:text-rose-200/90 leading-relaxed">
              Declaras <strong>${creditos} créditos aprobados</strong>; el <strong>Art. 15 del Reglamento PPP</strong> exige un mínimo de <strong>140 créditos aprobados</strong> para solicitar la Carta de Presentación de Prácticas Preprofesionales.
            </p>
          </div>
        </div>
        <div class="flex justify-end">
          <button type="button" data-open-auth="profile" class="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition">
            <i data-lucide="user-cog" class="w-3.5 h-3.5"></i>
            <span>Actualizar mis créditos en Perfil</span>
          </button>
        </div>
      </div>
    `;
    if (downloadBtn) downloadBtn.disabled = true;
  } else {
    guardEl.innerHTML = `
      <div class="p-3.5 rounded-xl bg-emerald-500/10 dark:bg-emerald-500/15 border border-emerald-500/35 flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
          <i data-lucide="shield-check" class="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0"></i>
          <span>Apto para PPP: <strong>${creditos} créditos aprobados</strong> ≥ 140 cr. — Art. 15 verificado</span>
        </div>
        <span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
          SC-002 OK
        </span>
      </div>
    `;
    if (downloadBtn) downloadBtn.disabled = false;
  }
}

function renderWizardStep2() {
  const p = state.selectedTupa;
  if (!p) return;

  clearStep2Error();

  const headerProc = document.getElementById('step2-proc-header');
  if (headerProc) {
    headerProc.innerHTML = `
      <div class="min-w-0">
        <span class="text-[10px] font-bold text-uns-burgundy dark:text-rose-300 uppercase tracking-wider">Trámite Seleccionado</span>
        <h4 class="font-bold text-sm text-slate-900 dark:text-white">N.° ${p.num}: ${escapeHtml(p.nombre)}</h4>
        <p class="text-xs text-slate-500 dark:text-slate-400 truncate">Autoridad: <strong class="text-slate-700 dark:text-slate-200">${escapeHtml(p.autoridad)}</strong></p>
      </div>
      <span class="text-xs font-mono font-semibold px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex-shrink-0">${escapeHtml(p.dias)}</span>
    `;
  }

  document.getElementById('step2-empresa-box')?.classList.toggle('hidden', !p.requiere_empresa);

  const empInput = document.getElementById('step2-empresa');
  const repInput = document.getElementById('step2-rep');
  const rucInput = document.getElementById('step2-ruc');
  if (empInput && !empInput.value) empInput.value = state.futEmpresa;
  if (repInput && !repInput.value) repInput.value = state.futRepresentante;
  if (rucInput && !rucInput.value) rucInput.value = state.futRucEmpresa || '20531789421';

  renderCreditsNormativeGuard(p);

  const justifInput = document.getElementById('step2-justificacion');
  if (justifInput && !state.futCustomJustif) {
    justifInput.value = p.fundamentacion_ejemplo;
  }

  const creditos = Number(state.user?.creditos_aprobados ?? 0);
  const studentBox = document.getElementById('step2-student-preview');
  if (studentBox) {
    studentBox.innerHTML = `
      <div class="flex justify-between gap-2"><span>Alumno:</span><strong class="text-slate-900 dark:text-white text-right">${escapeHtml(state.user.nombres)} ${escapeHtml(state.user.apellidos)}</strong></div>
      <div class="flex justify-between gap-2"><span>Código:</span><strong class="font-mono text-slate-900 dark:text-white">${escapeHtml(state.user.codigo)}</strong></div>
      <div class="flex justify-between gap-2"><span>DNI:</span><strong class="font-mono text-slate-900 dark:text-white">${escapeHtml(state.user.dni || '73458921')}</strong></div>
      <div class="flex justify-between gap-2"><span>Correo:</span><strong class="text-slate-900 dark:text-white truncate">${escapeHtml(state.user.email || state.user.correo)}</strong></div>
      <div class="flex justify-between gap-2"><span>Ciclo / Escuela:</span><strong class="text-slate-900 dark:text-white">${escapeHtml(state.user.ciclo)} • Agroindustrial</strong></div>
      <div class="flex justify-between gap-2"><span>Créditos Aprobados:</span><strong class="font-mono ${creditos >= 140 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">${creditos} cr.</strong></div>
    `;
  }

  const reqsBox = document.getElementById('step2-reqs-preview');
  if (reqsBox) {
    reqsBox.innerHTML = p.reqs.split(';').map(req => `
      <div class="flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
        <i data-lucide="check-circle-2" class="w-3.5 h-3.5 text-emerald-500 mt-0.5 flex-shrink-0"></i>
        <span>${escapeHtml(req.trim())}</span>
      </div>
    `).join('');
  }
  triggerLucide();
}

function renderWizardStep3() {
  const previewBox = document.getElementById('step3-fut-text');
  if (previewBox) previewBox.innerText = getFormattedFutText();

  const badge = document.getElementById('step3-exp-badge');
  if (badge && state.lastExpId) badge.innerText = state.lastExpId;

  const iframe = document.getElementById('step3-pdf-frame');
  if (iframe && state.lastGeneratedPdfUrl) iframe.src = state.lastGeneratedPdfUrl;
}

export function renderWizard() {
  const gate = document.getElementById('fut-auth-gate');
  const content = document.getElementById('fut-authenticated-content');
  if (gate) gate.classList.toggle('hidden', state.isAuthenticated);
  if (content) content.classList.toggle('hidden', !state.isAuthenticated);

  if (!state.isAuthenticated) {
    triggerLucide();
    return;
  }

  const step1 = document.getElementById('wizard-step-1');
  const step2 = document.getElementById('wizard-step-2');
  const step3 = document.getElementById('wizard-step-3');
  if (!step1 || !step2 || !step3) return;

  step1.classList.toggle('hidden', state.wizardStep !== 1);
  step2.classList.toggle('hidden', state.wizardStep !== 2);
  step3.classList.toggle('hidden', state.wizardStep !== 3);

  for (let s = 1; s <= 3; s++) {
    const badge = document.getElementById(`step-indicator-${s}`);
    const label = document.getElementById(`step-label-${s}`);
    if (badge) {
      if (s < state.wizardStep) {
        badge.className = 'w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs bg-emerald-500 text-white shadow-sm transition-all';
        badge.innerHTML = '<i data-lucide="check" class="w-4 h-4"></i>';
      } else if (s === state.wizardStep) {
        badge.className = 'w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs bg-uns-burgundy text-white shadow-sm shadow-uns-burgundy/30 transition-all';
        badge.innerText = String(s);
      } else {
        badge.className = 'w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs bg-slate-200 dark:bg-slate-800 text-slate-500 transition-all';
        badge.innerText = String(s);
      }
    }
    if (label) {
      label.className = s === state.wizardStep
        ? 'text-xs font-bold text-uns-burgundy dark:text-rose-300 hidden sm:inline'
        : s < state.wizardStep
        ? 'text-xs font-semibold text-emerald-600 dark:text-emerald-400 hidden sm:inline'
        : 'text-xs font-semibold text-slate-500 hidden sm:inline';
    }
  }

  const conn1 = document.getElementById('step-connector-1');
  const conn2 = document.getElementById('step-connector-2');
  if (conn1) conn1.className = `h-0.5 flex-1 mx-3 rounded-full transition-colors ${state.wizardStep >= 2 ? 'bg-uns-burgundy' : 'bg-slate-200 dark:bg-slate-800'}`;
  if (conn2) conn2.className = `h-0.5 flex-1 mx-3 rounded-full transition-colors ${state.wizardStep >= 3 ? 'bg-uns-burgundy' : 'bg-slate-200 dark:bg-slate-800'}`;

  if (state.wizardStep === 1) renderTupaGrid();
  if (state.wizardStep === 2) renderWizardStep2();
  if (state.wizardStep === 3) renderWizardStep3();
  triggerLucide();
}

function switchStep3PreviewTab(tab) {
  const pdfContainer = document.getElementById('step3-pdf-container');
  const textContainer = document.getElementById('step3-text-container');
  const tabPdf = document.getElementById('step3-tab-pdf');
  const tabText = document.getElementById('step3-tab-text');

  const activeCls = 'px-3 py-1.5 rounded-lg text-xs font-semibold btn-uns-primary';
  const inactiveCls = 'px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition';

  const isPdf = tab === 'pdf';
  pdfContainer?.classList.toggle('hidden', !isPdf);
  textContainer?.classList.toggle('hidden', isPdf);
  if (tabPdf) tabPdf.className = isPdf ? activeCls : inactiveCls;
  if (tabText) tabText.className = isPdf ? inactiveCls : activeCls;
}

async function handleGenerateAndDownloadPdf() {
  if (!state.isAuthenticated) return;

  clearStep2Error();
  const p = state.selectedTupa;
  const creditos = Number(state.user?.creditos_aprobados ?? 0);

  const empInput = document.getElementById('step2-empresa');
  const repInput = document.getElementById('step2-rep');
  const rucInput = document.getElementById('step2-ruc');
  if (empInput) state.futEmpresa = empInput.value.trim();
  if (repInput) state.futRepresentante = repInput.value.trim();
  if (rucInput) state.futRucEmpresa = rucInput.value.trim();

  if (p.requiere_empresa) {
    if (creditos < MIN_PPP_CREDITS) {
      showStep2Error(
        `Bloqueo Normativo SC-002: Declaras ${creditos} créditos aprobados. El Art. 15 del Reglamento PPP exige mínimo 140 créditos aprobados.`
      );
      return;
    }
    if (!state.futEmpresa) {
      showStep2Error('Debes ingresar la razón social de la empresa receptora de prácticas.');
      return;
    }
    if (!/^\d{11}$/.test(state.futRucEmpresa)) {
      showStep2Error('El RUC de la empresa receptora debe tener exactamente 11 dígitos numéricos (ej. 20531789421).');
      return;
    }
  }

  state.isPdfGenerating = true;
  const btn = document.getElementById('step2-download-btn');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>Generando PDF Oficial...</span>';
  }
  triggerLucide();

  const justif = getCurrentJustification();
  let expId = `EXP-2026-AGRO-${Math.floor(1000 + Math.random() * 9000)}`;
  let registeredRecord = null;

  // 1. Register expediente first (enforces server-side SC-002 & returns authoritative expediente_id)
  try {
    registeredRecord = await registerTramite({
      numero_tupa: p.num,
      nombres_apellidos: `${state.user.nombres} ${state.user.apellidos}`,
      codigo_matricula: state.user.codigo,
      dni: state.user.dni || '73458921',
      correo_institucional: state.user.email || state.user.correo,
      ciclo: state.user.ciclo,
      telefono: state.user.telefono || '',
      creditos_aprobados: creditos,
      empresa_receptora: p.requiere_empresa ? state.futEmpresa : null,
      representante_empresa: p.requiere_empresa ? state.futRepresentante : null,
      ruc_empresa: p.requiere_empresa ? state.futRucEmpresa : null,
      fundamentacion_personalizada: justif
    });
    if (registeredRecord?.expediente_id) {
      expId = registeredRecord.expediente_id;
    }
  } catch (regErr) {
    // If backend rejected with 400 / 403 / 422 (e.g. SC-002 credits < 140 or invalid RUC), show error visibly & abort!
    if (regErr?.status === 400 || regErr?.status === 403 || regErr?.status === 422 || regErr?.status === 401) {
      showStep2Error(regErr.detail || regErr.message || 'El servidor rechazó la solicitud por validación normativa.');
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i data-lucide="file-down" class="w-4 h-4"></i><span>Generar y Descargar FUT en PDF</span>';
      }
      state.isPdfGenerating = false;
      triggerLucide();
      return;
    }
    // Otherwise offline/network error — continue to PDF step with local fallback
  }

  // 2. Generate official FUT PDF via ReportLab
  const payload = buildFutPdfPayload({
    expId,
    procedure: p,
    user: state.user,
    justificacion: justif,
    empresa: state.futEmpresa,
    representante: state.futRepresentante,
    ruc: state.futRucEmpresa
  });

  try {
    const blob = await generateFutPdfBlob(payload);
    const url = window.URL.createObjectURL(blob);
    state.lastGeneratedPdfUrl = url;
    state.lastExpId = expId;

    const iframe = document.getElementById('step3-pdf-frame');
    if (iframe) iframe.src = url;
    const expBadge = document.getElementById('step3-exp-badge');
    if (expBadge) expBadge.innerText = expId;

    downloadBlobUrl(url, `FUT_${expId}_${p.num}.pdf`);
  } catch (pdfErr) {
    if (pdfErr?.status === 400 || pdfErr?.status === 403 || pdfErr?.status === 422 || pdfErr?.status === 401) {
      showStep2Error(pdfErr.detail || pdfErr.message || 'No se pudo generar el PDF FUT.');
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i data-lucide="file-down" class="w-4 h-4"></i><span>Generar y Descargar FUT en PDF</span>';
      }
      state.isPdfGenerating = false;
      triggerLucide();
      return;
    }
    window.print();
  }

  // 3. Save/sync expediente in local list
  const timestamp = formatCurrentTimestamp();
  const localExp = registeredRecord || {
    expediente_id: expId,
    fecha_registro: timestamp,
    codigo_estudiante: state.user.codigo,
    nombres_apellidos: `${state.user.nombres} ${state.user.apellidos}`,
    numero_tupa: p.num,
    tramite_nombre: p.nombre,
    categoria: p.categoria || 'Trámites Académicos',
    autoridad_destinatario: p.autoridad,
    empresa_receptora: p.requiere_empresa ? state.futEmpresa : null,
    representante_empresa: p.requiere_empresa ? state.futRepresentante : null,
    ruc_empresa: p.requiere_empresa ? state.futRucEmpresa : null,
    creditos_declarados: creditos,
    plazo_resolucion: p.dias,
    tasa_tupa: p.costo,
    estado_actual: 'BORRADOR',
    historial_estados: [
      {
        estado: 'BORRADOR',
        fecha: timestamp,
        observacion: 'FUT generado y descargado en formato PDF oficial',
        autor: 'Estudiante'
      }
    ]
  };

  const existingIdx = state.expedientes.findIndex(e => e.expediente_id === localExp.expediente_id);
  if (existingIdx >= 0) state.expedientes[existingIdx] = localExp;
  else state.expedientes.unshift(localExp);
  persistExpedientes();

  if (btn) {
    btn.disabled = false;
    btn.innerHTML = '<i data-lucide="file-down" class="w-4 h-4"></i><span>Generar y Descargar FUT en PDF</span>';
  }
  state.isPdfGenerating = false;
  state.wizardStep = 3;
  renderWizard();
}

function copyStep3FutText() {
  copyToClipboard(getFormattedFutText());
  const btn = document.getElementById('step3-copy-btn');
  if (btn) {
    btn.innerHTML = '<i data-lucide="check" class="w-3.5 h-3.5"></i><span>¡Copiado!</span>';
    triggerLucide();
    setTimeout(() => {
      btn.innerHTML = '<i data-lucide="copy" class="w-3.5 h-3.5"></i><span>Copiar</span>';
      triggerLucide();
    }, 2000);
  }
}

export function initFutWizardView() {
  const selectCard = (el) => {
    const card = el?.closest('[data-select-tupa]');
    if (!card) return;
    const num = Number(card.getAttribute('data-select-tupa'));
    state.selectedTupa = state.tupaCatalog.find(t => t.num === num) || state.tupaCatalog[0];
    state.futCustomJustif = '';
    renderTupaGrid();
  };

  const tupaGrid = document.getElementById('wizard-tupa-grid');
  tupaGrid?.addEventListener('click', (e) => selectCard(e.target));
  tupaGrid?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      selectCard(e.target);
    }
  });

  document.querySelectorAll('[data-wizard-goto]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.wizardStep = Number(btn.getAttribute('data-wizard-goto'));
      renderWizard();
    });
  });

  document.querySelectorAll('[data-generate-fut-pdf]').forEach(btn => {
    btn.addEventListener('click', handleGenerateAndDownloadPdf);
  });

  document.getElementById('step3-tab-pdf')?.addEventListener('click', () => switchStep3PreviewTab('pdf'));
  document.getElementById('step3-tab-text')?.addEventListener('click', () => switchStep3PreviewTab('text'));
  document.getElementById('step3-copy-btn')?.addEventListener('click', copyStep3FutText);
}
