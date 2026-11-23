import { state, persistExpedientes } from '../state/store.js';
import { generateFutPdfBlob, registerTramite } from '../api/tramitesApi.js';
import { buildFutText, buildFutPdfPayload } from '../utils/futFormatter.js';
import { triggerLucide, downloadBlobUrl, copyToClipboard, formatCurrentTimestamp } from '../utils/dom.js';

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
    representante: state.futRepresentante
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
              N.° ${p.num} • ${p.categoria}
            </span>
            <span class="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 font-mono flex items-center gap-1">
              <i data-lucide="clock" class="w-3 h-3"></i>
              ${p.dias}
            </span>
          </div>
          <h4 class="font-bold text-sm text-slate-900 dark:text-white leading-snug">${p.nombre}</h4>
          <p class="text-[11px] text-uns-burgundy dark:text-rose-300 font-medium">${p.autoridad}</p>
          <p class="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">${p.reqs}</p>
        </div>
        <div class="pt-2.5 border-t border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between text-[11px]">
          <span class="font-medium text-slate-600 dark:text-slate-400 truncate pr-2">${p.costo}</span>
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

function renderWizardStep2() {
  const p = state.selectedTupa;
  if (!p) return;

  const headerProc = document.getElementById('step2-proc-header');
  if (headerProc) {
    headerProc.innerHTML = `
      <div class="min-w-0">
        <span class="text-[10px] font-bold text-uns-burgundy dark:text-rose-300 uppercase tracking-wider">Trámite Seleccionado</span>
        <h4 class="font-bold text-sm text-slate-900 dark:text-white">N.° ${p.num}: ${p.nombre}</h4>
        <p class="text-xs text-slate-500 dark:text-slate-400 truncate">Autoridad: <strong class="text-slate-700 dark:text-slate-200">${p.autoridad}</strong></p>
      </div>
      <span class="text-xs font-mono font-semibold px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex-shrink-0">${p.dias}</span>
    `;
  }

  document.getElementById('step2-empresa-box')?.classList.toggle('hidden', !p.requiere_empresa);

  const justifInput = document.getElementById('step2-justificacion');
  if (justifInput && !state.futCustomJustif) {
    justifInput.value = p.fundamentacion_ejemplo;
  }

  const studentBox = document.getElementById('step2-student-preview');
  if (studentBox) {
    studentBox.innerHTML = `
      <div class="flex justify-between gap-2"><span>Alumno:</span><strong class="text-slate-900 dark:text-white text-right">${state.user.nombres} ${state.user.apellidos}</strong></div>
      <div class="flex justify-between gap-2"><span>Código:</span><strong class="font-mono text-slate-900 dark:text-white">${state.user.codigo}</strong></div>
      <div class="flex justify-between gap-2"><span>DNI:</span><strong class="font-mono text-slate-900 dark:text-white">${state.user.dni || '73458921'}</strong></div>
      <div class="flex justify-between gap-2"><span>Correo:</span><strong class="text-slate-900 dark:text-white truncate">${state.user.correo}</strong></div>
      <div class="flex justify-between gap-2"><span>Ciclo / Escuela:</span><strong class="text-slate-900 dark:text-white">${state.user.ciclo} • Agroindustrial</strong></div>
    `;
  }

  const reqsBox = document.getElementById('step2-reqs-preview');
  if (reqsBox) {
    reqsBox.innerHTML = p.reqs.split(';').map(req => `
      <div class="flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
        <i data-lucide="check-circle-2" class="w-3.5 h-3.5 text-emerald-500 mt-0.5 flex-shrink-0"></i>
        <span>${req.trim()}</span>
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
  state.isPdfGenerating = true;
  const btn = document.getElementById('step2-download-btn');
  if (btn) btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>Generando PDF Oficial...</span>`;
  triggerLucide();

  const p = state.selectedTupa;
  const expId = `EXP-2026-AGRO-${Math.floor(1000 + Math.random() * 9000)}`;
  const justif = getCurrentJustification();

  const empInput = document.getElementById('step2-empresa');
  const repInput = document.getElementById('step2-rep');
  if (empInput) state.futEmpresa = empInput.value;
  if (repInput) state.futRepresentante = repInput.value;

  const payload = buildFutPdfPayload({
    expId,
    procedure: p,
    user: state.user,
    justificacion: justif,
    empresa: state.futEmpresa,
    representante: state.futRepresentante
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
  } catch {
    window.print();
  }

  const timestamp = formatCurrentTimestamp();
  state.expedientes.unshift({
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
  });
  persistExpedientes();

  try {
    await registerTramite({
      numero_tupa: p.num,
      nombres_apellidos: `${state.user.nombres} ${state.user.apellidos}`,
      codigo_matricula: state.user.codigo,
      dni: state.user.dni || '73458921',
      correo_institucional: state.user.correo,
      ciclo: state.user.ciclo,
      empresa_receptora: p.requiere_empresa ? state.futEmpresa : null,
      representante_empresa: p.requiere_empresa ? state.futRepresentante : null,
      fundamentacion_personalizada: justif
    });
  } catch {
    // Offline fallback already saved in localStorage
  }

  if (btn) btn.innerHTML = `<i data-lucide="file-down" class="w-4 h-4"></i><span>Generar y Descargar FUT en PDF</span>`;
  state.isPdfGenerating = false;
  state.wizardStep = 3;
  renderWizard();
}

function copyStep3FutText() {
  copyToClipboard(getFormattedFutText());
  const btn = document.getElementById('step3-copy-btn');
  if (btn) {
    btn.innerHTML = `<i data-lucide="check" class="w-3.5 h-3.5"></i><span>¡Copiado!</span>`;
    triggerLucide();
    setTimeout(() => {
      btn.innerHTML = `<i data-lucide="copy" class="w-3.5 h-3.5"></i><span>Copiar</span>`;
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
