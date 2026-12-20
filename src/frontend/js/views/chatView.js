import { API_BASE_URL, TUTOR_QUICK_QUESTIONS } from '../config/constants.js';
import { state, persistRateLimitUntil } from '../state/store.js';
import { streamChatQuery, sendChatQuerySync, sendChatFeedback } from '../api/chatApi.js';
import {
  triggerLucide,
  escapeHtml,
  formatMessageContent,
  copyToClipboard,
  formatCountdownMMSS
} from '../utils/dom.js';

let rateLimitTimerId = null;

function updateStreamingMessage(id, text) {
  const el = document.getElementById(`msg-text-${id}`);
  if (el) {
    el.innerHTML = formatMessageContent(text) + '<span class="cursor-blink"></span>';
  }
  const scrollArea = document.getElementById('chat-scroll-area');
  if (scrollArea) scrollArea.scrollTop = scrollArea.scrollHeight;
}

export function syncChatAuthGate() {
  const gate = document.getElementById('chat-auth-gate');
  const content = document.getElementById('chat-authenticated-content');
  if (gate) gate.classList.toggle('hidden', state.isAuthenticated);
  if (content) content.classList.toggle('hidden', !state.isAuthenticated);

  if (state.isAuthenticated) {
    renderTutorBanner();
    syncRateLimitCountdownUI();
    renderMessages();
  }
  triggerLucide();
}

export function renderTutorBanner() {
  const banner = document.getElementById('chat-tutor-banner');
  if (!banner) return;

  const canUseTutor =
    state.isAuthenticated &&
    (state.user?.rol === 'docente_tutor' || state.user?.rol === 'admin');

  if (!canUseTutor) {
    banner.classList.add('hidden');
    return;
  }

  // Auto-enable for docente_tutor
  if (state.user.rol === 'docente_tutor') {
    state.tutorMode = true;
  }

  banner.classList.remove('hidden');
  const isAdmin = state.user.rol === 'admin';
  const active = Boolean(state.tutorMode);

  banner.innerHTML = `
    <div class="max-w-4xl mx-auto p-3.5 rounded-2xl border ${
      active
        ? 'bg-amber-500/10 dark:bg-amber-500/15 border-amber-500/35'
        : 'bg-slate-100/80 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
    } space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="w-7 h-7 rounded-lg ${
            active
              ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
              : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
          } flex items-center justify-center flex-shrink-0">
            <i data-lucide="graduation-cap" class="w-4 h-4"></i>
          </span>
          <div>
            <p class="text-xs font-bold ${
              active
                ? 'text-amber-900 dark:text-amber-200'
                : 'text-slate-700 dark:text-slate-300'
            }">
              ${
                active
                  ? 'Modo Docente Tutor Activo — Orientación Normativa para Tutoría y Supervisión PPP'
                  : 'Modo Docente Tutor Disponible (HU21)'
              }
            </p>
            <p class="text-[11px] text-slate-600 dark:text-slate-400">
              Las respuestas priorizan criterios de evaluación, seguimiento de tutorados y plazos de la R.R. N.° 026-92-UNS.
            </p>
          </div>
        </div>
        ${
          isAdmin
            ? `
          <button id="chat-tutor-toggle-btn" type="button" class="px-3 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
            active
              ? 'bg-amber-600 text-white border-amber-700 hover:bg-amber-700'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-amber-500'
          }">
            ${active ? 'Desactivar Modo Tutor' : 'Activar Modo Tutor'}
          </button>
        `
            : `
          <span class="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-uns-burgundy/15 text-uns-burgundy dark:text-rose-200 border border-uns-burgundy/25">
            HU21 Activo
          </span>
        `
        }
      </div>
      ${
        active
          ? `
        <div class="grid grid-cols-1 md:grid-cols-3 gap-2 pt-0.5">
          ${TUTOR_QUICK_QUESTIONS.map(
            (q) => `
            <button type="button" data-quick-question="${escapeHtml(q.text)}" class="p-2.5 text-left rounded-xl bg-white/85 dark:bg-slate-900/75 border border-amber-500/25 hover:border-uns-burgundy/50 transition cursor-pointer group">
              <div class="flex items-center justify-between mb-1">
                <span class="text-[9px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">${escapeHtml(q.tag)}</span>
                <i data-lucide="arrow-up-right" class="w-3 h-3 text-slate-400 group-hover:text-uns-burgundy dark:group-hover:text-rose-300"></i>
              </div>
              <p class="text-[11px] font-semibold text-slate-800 dark:text-slate-100 leading-snug">${escapeHtml(q.text)}</p>
            </button>
          `
          ).join('')}
        </div>
      `
          : ''
      }
    </div>
  `;

  document.getElementById('chat-tutor-toggle-btn')?.addEventListener('click', () => {
    state.tutorMode = !state.tutorMode;
    renderTutorBanner();
  });

  triggerLucide();
}

export function startRateLimitCountdown(retryAfterSeconds = 3600, customMessage = null) {
  const seconds = Math.max(1, Number(retryAfterSeconds) || 3600);
  persistRateLimitUntil(Date.now() + seconds * 1000);
  syncRateLimitCountdownUI(customMessage);
}

export function syncRateLimitCountdownUI(customMessage = null) {
  const banner = document.getElementById('chat-rate-limit-banner');
  const countdownEl = document.getElementById('chat-rate-limit-countdown');
  const msgEl = document.getElementById('chat-rate-limit-text');
  const inputEl = document.getElementById('chat-input');
  const sendBtn = document.getElementById('chat-send-btn');

  if (rateLimitTimerId) {
    clearInterval(rateLimitTimerId);
    rateLimitTimerId = null;
  }

  const updateTick = () => {
    const remainingSec = Math.ceil((state.rateLimitUntil - Date.now()) / 1000);
    if (remainingSec <= 0) {
      persistRateLimitUntil(0);
      if (banner) banner.classList.add('hidden');
      if (inputEl) inputEl.disabled = false;
      if (sendBtn) sendBtn.disabled = false;
      if (rateLimitTimerId) {
        clearInterval(rateLimitTimerId);
        rateLimitTimerId = null;
      }
      return;
    }

    if (banner) banner.classList.remove('hidden');
    if (countdownEl) countdownEl.innerText = formatCountdownMMSS(remainingSec);
    if (msgEl && customMessage) {
      msgEl.innerText = customMessage;
    }
    if (inputEl) inputEl.disabled = true;
    if (sendBtn) sendBtn.disabled = true;
  };

  updateTick();
  if (state.rateLimitUntil > Date.now()) {
    rateLimitTimerId = setInterval(updateTick, 1000);
  }
}

function renderSourcesBlock(m) {
  if (!m.sources || m.sources.length === 0) return '';

  return `
    <div class="p-3.5 rounded-2xl bento-card text-[11px] space-y-2.5 animate-fade-up">
      <div class="flex items-center justify-between gap-2">
        <span class="flex items-center gap-1.5 font-bold text-uns-burgundy dark:text-rose-300">
          <i data-lucide="shield-check" class="w-3.5 h-3.5 text-emerald-500"></i>
          Sustento Normativo Oficial (Cero Alucinaciones)
        </span>
        ${m.latency_ms ? `<span class="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-mono">${m.latency_ms} ms</span>` : ''}
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        ${m.sources.map(src => {
          const pct = src.similarity ? Math.round(src.similarity * 100) : null;
          return `
            <div class="p-2.5 rounded-xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 space-y-1.5">
              <div class="flex items-start justify-between gap-2">
                <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-uns-burgundy/10 dark:bg-uns-burgundy/25 text-uns-burgundy dark:text-rose-200 font-mono">
                  ${escapeHtml(src.identificador_normativo || 'Norma UNS')}
                </span>
                ${pct !== null ? `<span class="text-[10px] font-mono font-semibold text-emerald-600 dark:text-emerald-400">${pct}% match</span>` : ''}
              </div>
              <div class="font-semibold text-slate-900 dark:text-white leading-snug">
                ${escapeHtml(src.titulo || 'Referencia Normativa')}
              </div>
              <div class="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                Fuente: ${escapeHtml(src.fuente || 'UNS')}
              </div>
              ${pct !== null ? `
                <div class="w-full h-1 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div class="h-full rounded-full bg-gradient-to-r from-uns-burgundy to-emerald-500" style="width: ${Math.min(100, Math.max(15, pct))}%"></div>
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

export function renderMessages() {
  const container = document.getElementById('chat-messages-container');
  if (!container) return;

  const quickArea = document.getElementById('chat-quick-cards');
  if (quickArea) {
    quickArea.classList.toggle('hidden', state.messages.length > 1);
  }

  const userInitial = escapeHtml((state.user?.nombres || 'U').charAt(0).toUpperCase());
  let html = '';
  state.messages.forEach((m, idx) => {
    const isUser = m.role === 'user';
    const showFeedback = !isUser && !m.isError && !m.isStreaming && idx > 0;
    const upActive = m.feedback === 'up'
      ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/12 border-emerald-500/30'
      : 'hover:text-emerald-600 dark:hover:text-emerald-400 border-transparent';
    const downActive = m.feedback === 'down'
      ? 'text-rose-600 dark:text-rose-400 bg-rose-500/12 border-rose-500/30'
      : 'hover:text-rose-600 dark:hover:text-rose-400 border-transparent';

    html += `
      <div class="flex gap-3 ${isUser ? 'justify-end' : 'justify-start'} animate-fade-up">
        ${!isUser ? `
          <div class="w-8 h-8 rounded-xl bg-gradient-to-br from-[#a8403e] to-[#6e2423] text-white flex-shrink-0 flex items-center justify-center font-extrabold text-xs shadow-md shadow-uns-burgundy/25 ring-1 ring-white/20">
            N
          </div>
        ` : ''}
        <div class="max-w-[88%] sm:max-w-[80%] space-y-2.5">
          <div class="p-4 rounded-2xl text-xs sm:text-sm leading-relaxed ${
            isUser
              ? 'bg-gradient-to-br from-[#a33e3c] to-[#7c2927] text-white rounded-br-sm shadow-lg shadow-uns-burgundy/25'
              : m.isError
              ? 'bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 rounded-bl-sm'
              : 'bento-card text-slate-800 dark:text-slate-100 rounded-bl-sm'
          }">
            <div id="msg-text-${m.id}" class="whitespace-pre-line">${formatMessageContent(m.content)}${m.isStreaming ? '<span class="cursor-blink"></span>' : ''}</div>
            <div class="mt-3 pt-2 border-t ${isUser ? 'border-white/15 text-rose-100/80' : 'border-slate-200/60 dark:border-slate-800/80 text-slate-400 dark:text-slate-500'} flex items-center justify-between gap-2 text-[10px]">
              <span class="font-mono">${escapeHtml(m.timestamp)}</span>
              ${!isUser && !m.isError ? `
                <div class="flex items-center gap-2">
                  ${showFeedback ? `
                    <div class="flex items-center gap-1" role="group" aria-label="Valorar respuesta">
                      <button data-feedback-msg="${m.id}" data-feedback-val="up" class="px-1.5 py-0.5 rounded-md border flex items-center gap-1 cursor-pointer transition ${upActive}" title="Respuesta útil">
                        <i data-lucide="thumbs-up" class="w-3 h-3"></i>
                        <span>${m.feedback === 'up' ? 'Útil' : ''}</span>
                      </button>
                      <button data-feedback-msg="${m.id}" data-feedback-val="down" class="px-1.5 py-0.5 rounded-md border flex items-center gap-1 cursor-pointer transition ${downActive}" title="Respuesta no útil">
                        <i data-lucide="thumbs-down" class="w-3 h-3"></i>
                        <span>${m.feedback === 'down' ? 'Reportado' : ''}</span>
                      </button>
                    </div>
                  ` : ''}
                  <button data-copy-msg="${m.id}" class="hover:text-uns-burgundy dark:hover:text-rose-300 flex items-center gap-1 cursor-pointer transition font-medium" aria-label="Copiar respuesta">
                    <i data-lucide="copy" class="w-3 h-3"></i>
                    <span id="copy-label-${m.id}">Copiar</span>
                  </button>
                </div>
              ` : ''}
            </div>
          </div>
          ${renderSourcesBlock(m)}
        </div>
        ${isUser ? `
          <div class="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300/60 dark:border-slate-700 flex-shrink-0 flex items-center justify-center font-bold text-xs">
            ${userInitial}
          </div>
        ` : ''}
      </div>
    `;
  });

  if (state.isChatLoading) {
    html += `
      <div class="flex gap-3 items-center animate-fade-up">
        <div class="w-8 h-8 rounded-xl bg-uns-burgundy text-white flex items-center justify-center font-bold text-xs animate-pulse">
          N
        </div>
        <div class="p-3.5 rounded-2xl bento-card flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-300">
          <i data-lucide="loader-2" class="w-4 h-4 animate-spin text-uns-burgundy dark:text-rose-400"></i>
          <span>Consultando base normativa RAG de Ingeniería Agroindustrial...</span>
        </div>
      </div>
    `;
  }

  container.innerHTML = html;
  const scrollArea = document.getElementById('chat-scroll-area');
  if (scrollArea) scrollArea.scrollTop = scrollArea.scrollHeight;
  triggerLucide();
}

function buildConversationHistory() {
  return state.messages
    .slice(1)
    .filter(m => !m.isError && !m.isStreaming && m.content && m.content.trim().length > 0)
    .slice(-6)
    .map(m => ({ role: m.role, content: m.content }));
}

export async function handleSendChat(text) {
  if (!state.isAuthenticated) {
    window.dispatchEvent(new CustomEvent('nexus:require-login'));
    return;
  }

  if (state.rateLimitUntil > Date.now()) {
    syncRateLimitCountdownUI();
    return;
  }

  const inputEl = document.getElementById('chat-input');
  const query = (text || (inputEl ? inputEl.value : '')).trim();
  if (!query || state.isChatLoading) return;

  const history = buildConversationHistory();

  if (inputEl) inputEl.value = '';
  const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  state.messages.push({ id: Date.now(), role: 'user', content: query, timestamp: now });

  const assistantMsgId = Date.now() + 1;
  const assistantMsg = {
    id: assistantMsgId,
    role: 'assistant',
    question: query,
    content: '',
    sources: [],
    confidence: 1.0,
    feedback: null,
    isStreaming: true,
    timestamp: now
  };
  state.messages.push(assistantMsg);
  state.isChatLoading = false;
  renderMessages();

  try {
    await streamChatQuery(
      query,
      {
        onToken: (chunk) => {
          assistantMsg.content += chunk;
          updateStreamingMessage(assistantMsgId, assistantMsg.content);
        },
        onSources: (sources, confidence) => {
          assistantMsg.sources = sources;
          assistantMsg.confidence = confidence;
        },
        onDone: (latency_ms, confidence) => {
          assistantMsg.latency_ms = latency_ms;
          assistantMsg.confidence = confidence;
        },
        onError: (message) => {
          assistantMsg.content += `\nError del servidor: ${message}`;
          assistantMsg.isError = true;
        }
      },
      history,
      state.tutorMode
    );
    assistantMsg.isStreaming = false;
    renderMessages();
  } catch (streamErr) {
    // Handle HTTP 429 Rate Limit (SC-003 CA02) directly without fallback
    if (streamErr?.status === 429) {
      const retryAfter = streamErr.retryAfter || 3600;
      const limit = streamErr.limit || 15;
      assistantMsg.content =
        streamErr.detail ||
        `Has alcanzado el límite institucional de ${limit} consultas/hora (SC-003). Espera a que finalice el temporizador.`;
      assistantMsg.isError = true;
      assistantMsg.isStreaming = false;
      startRateLimitCountdown(
        retryAfter,
        `Has alcanzado el límite de ${limit} consultas/hora.`
      );
      renderMessages();
      return;
    }

    // Handle 401/403/400 directly without sync fallback
    if (streamErr?.status === 401 || streamErr?.status === 403 || streamErr?.status === 400) {
      assistantMsg.content = streamErr.detail || streamErr.message || 'Acceso denegado o consulta inválida.';
      assistantMsg.isError = true;
      assistantMsg.isStreaming = false;
      renderMessages();
      return;
    }

    console.warn('Fallo en streaming SSE, intentando fallback síncrono:', streamErr);
    try {
      const data = await sendChatQuerySync(query, history, state.tutorMode);
      assistantMsg.content = data.answer;
      assistantMsg.sources = data.sources || [];
      assistantMsg.confidence = data.confidence;
      assistantMsg.is_out_of_domain = data.is_out_of_domain;
      assistantMsg.latency_ms = data.latency_ms;
      assistantMsg.isStreaming = false;
      renderMessages();
    } catch (syncErr) {
      if (syncErr?.status === 429) {
        const retryAfter = syncErr.retryAfter || 3600;
        const limit = syncErr.limit || 15;
        assistantMsg.content =
          syncErr.detail ||
          `Has alcanzado el límite institucional de ${limit} consultas/hora (SC-003).`;
        assistantMsg.isError = true;
        assistantMsg.isStreaming = false;
        startRateLimitCountdown(retryAfter, `Has alcanzado el límite de ${limit} consultas/hora.`);
        renderMessages();
        return;
      }
      assistantMsg.content =
        syncErr?.detail ||
        `No se pudo comunicar con el servidor backend en ${API_BASE_URL}. Verifica que el servidor esté iniciado.`;
      assistantMsg.sources = [];
      assistantMsg.isError = true;
      assistantMsg.isStreaming = false;
      renderMessages();
    }
  }
}

async function handleFeedbackClick(id, rating) {
  const m = state.messages.find(msg => msg.id === id);
  if (!m) return;
  m.feedback = rating;
  renderMessages();
  try {
    await sendChatFeedback({
      message_id: String(m.id),
      rating,
      question: m.question || '',
      answer_preview: (m.content || '').slice(0, 300)
    });
  } catch (err) {
    console.warn('No se pudo persistir feedback en backend:', err);
  }
}

function copyChatText(id) {
  const m = state.messages.find(msg => msg.id === id);
  if (!m) return;
  copyToClipboard(m.content);
  const lbl = document.getElementById(`copy-label-${id}`);
  if (lbl) {
    lbl.innerText = '¡Copiado!';
    setTimeout(() => { lbl.innerText = 'Copiar'; }, 2000);
  }
}

function clearChat() {
  state.messages = state.messages.slice(0, 1);
  renderMessages();
}

export function initChatView() {
  syncChatAuthGate();

  const sendBtn = document.getElementById('chat-send-btn');
  const inputEl = document.getElementById('chat-input');
  sendBtn?.addEventListener('click', () => handleSendChat());
  inputEl?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendChat();
    }
  });

  document.getElementById('chat-clear-btn')?.addEventListener('click', clearChat);

  // Delegated click listener so dynamic Tutor quick-prompts also trigger chat
  document.getElementById('view-chat')?.addEventListener('click', (e) => {
    const qBtn = e.target.closest('[data-quick-question]');
    if (qBtn) {
      const q = qBtn.getAttribute('data-quick-question');
      if (q) handleSendChat(q);
    }
  });

  document.getElementById('chat-messages-container')?.addEventListener('click', (e) => {
    const fbBtn = e.target.closest('[data-feedback-msg]');
    if (fbBtn) {
      const id = Number(fbBtn.getAttribute('data-feedback-msg'));
      const val = fbBtn.getAttribute('data-feedback-val');
      if (val === 'up' || val === 'down') handleFeedbackClick(id, val);
      return;
    }
    const copyBtn = e.target.closest('[data-copy-msg]');
    if (!copyBtn) return;
    const id = Number(copyBtn.getAttribute('data-copy-msg'));
    copyChatText(id);
  });
}
