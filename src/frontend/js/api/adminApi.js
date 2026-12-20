import { authFetch } from './client.js';

export async function fetchKnowledgeStatus() {
  const res = await authFetch('/api/admin/knowledge/status', { method: 'GET' });
  return res.json();
}

export async function previewKnowledgeUpload(formData) {
  // multipart/form-data: authFetch intentionally omits Content-Type so the browser sets boundary
  const res = await authFetch('/api/admin/knowledge/preview', {
    method: 'POST',
    body: formData
  });
  return res.json();
}

export async function indexKnowledgeChunks(chunks) {
  const res = await authFetch('/api/admin/knowledge/index', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chunks })
  });
  return res.json();
}

export async function fetchAdminTramites(estado = '', q = '') {
  const params = new URLSearchParams();
  if (estado && estado !== 'TODOS') params.set('estado', estado);
  if (q && q.trim()) params.set('search', q.trim());
  const qs = params.toString();
  const res = await authFetch(`/api/admin/tramites${qs ? `?${qs}` : ''}`, { method: 'GET' });
  return res.json();
}

export async function updateAdminTramiteStatus(expId, payload) {
  const res = await authFetch(`/api/admin/tramites/${encodeURIComponent(expId)}/estado`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return res.json();
}

export async function fetchAdminAnalytics() {
  const res = await authFetch('/api/admin/analytics', { method: 'GET' });
  return res.json();
}

export async function fetchAdminUsers() {
  const res = await authFetch('/api/admin/users', { method: 'GET' });
  return res.json();
}

export async function updateAdminUserRole(userId, rol) {
  const res = await authFetch(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rol })
  });
  return res.json();
}
