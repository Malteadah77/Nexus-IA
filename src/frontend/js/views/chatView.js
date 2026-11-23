import { API_BASE_URL } from '../config/constants.js';
import { state } from '../state/store.js';
import { streamChatQuery, sendChatQuerySync, sendChatFeedback } from '../api/chatApi.js';
import { triggerLucide, formatMessageContent, copyToClipboard } from '../utils/dom.js';

function updateStreamingMessage(id, text) {
  const el = document.getElementById(`msg-text-${id}`);
  if (el) {
    el.innerHTML = formatMessageContent(text) + '<span class="cursor-blink"></span>';
  }
  const scrollArea = document.getElementById('chat-scroll-area');
  if (scrollArea) scrollArea.scrollTop = scrollArea.scrollHeight;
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
                  ${src.identificador_normativo || 'Norma UNS'}
                </span>
                ${pct !== null ? `<span class="text-[10px] font-mono font-semibold text-emerald-600 dark:text-emerald-400">${pct}% match</span>` : ''}
              </div>
              <div class="font-semibold text-slate-900 dark:text-white leading-snug">
                ${src.titulo || 'Referencia Normativa'}
              </div>
              <div class="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                Fuente: ${src.fuente || 'UNS'}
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
              <span class="font-mono">${m.timestamp}</span>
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
            ${state.user.nombres.charAt(0)}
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
  // Excluir el mensaje de bienvenida inicial (índice 0) y errores; enviar los últimos 6 turnos (HU19)
  return state.messages
    .slice(1)
    .filter(m => !m.isError && !m.isStreaming && m.content && m.content.trim().length > 0)
    .slice(-6)
    .map(m => ({ role: m.role, content: m.content }));
}

export async function handleSendChat(text) {
  const inputEl = document.getElementById('chat-input');
  const query = (text || (inputEl ? inputEl.value : '')).trim();
  if (!query || state.isChatLoading) return;

  // Capturar historial previo antes de agregar el turno actual (HU19)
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
    await streamChatQuery(query, {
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
    }, history);
    assistantMsg.isStreaming = false;
    renderMessages();
  } catch (streamErr) {
    console.warn('Fallo en streaming SSE, intentando fallback síncrono:', streamErr);
    try {
      const data = await sendChatQuerySync(query, history);
      assistantMsg.content = data.answer;
      assistantMsg.sources = data.sources || [];
      assistantMsg.confidence = data.confidence;
      assistantMsg.is_out_of_domain = data.is_out_of_domain;
      assistantMsg.latency_ms = data.latency_ms;
      assistantMsg.isStreaming = false;
      renderMessages();
    } catch {
      assistantMsg.content =
        `No se pudo comunicar con el servidor backend en ${API_BASE_URL}. Verifica que el servidor esté iniciado con iniciar_nexus.bat.`;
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
  renderMessages();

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

  document.querySelectorAll('[data-quick-question]').forEach(btn => {
    btn.addEventListener('click', () => {
      const q = btn.getAttribute('data-quick-question');
      if (q) handleSendChat(q);
    });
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
