import { authFetch } from './client.js';

export async function streamChatQuery(question, handlers, history = [], tutorMode = false) {
  const res = await authFetch('/api/chat/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question,
      history,
      tutor_mode: Boolean(tutorMode)
    })
  });

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop();

    for (const part of parts) {
      const line = part.trim();
      if (!line.startsWith('data: ')) continue;

      try {
        const data = JSON.parse(line.slice(6));
        if (data.type === 'token') handlers.onToken?.(data.text);
        else if (data.type === 'sources') handlers.onSources?.(data.sources || [], data.confidence);
        else if (data.type === 'done') handlers.onDone?.(data.latency_ms, data.confidence);
        else if (data.type === 'error') handlers.onError?.(data.message);
      } catch (err) {
        console.warn('Error procesando chunk SSE:', err);
      }
    }
  }
}

export async function sendChatQuerySync(question, history = [], tutorMode = false) {
  const res = await authFetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question,
      history,
      tutor_mode: Boolean(tutorMode)
    })
  });
  return res.json();
}

export async function sendChatFeedback({ message_id, rating, question = '', answer_preview = '' }) {
  const res = await authFetch('/api/chat/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message_id: String(message_id),
      rating,
      question,
      answer_preview
    })
  });
  return res.json();
}
