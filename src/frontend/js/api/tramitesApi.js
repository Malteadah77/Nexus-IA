import { apiUrl, authFetch } from './client.js';

export async function fetchTupaCatalog() {
  const res = await fetch(apiUrl('/api/tramites/catalogo'));
  if (!res.ok) throw new Error(`Error cargando catálogo TUPA: ${res.status}`);
  const items = await res.json();
  return items.map((p) => ({
    num: p.numero_tupa,
    autoridad: p.autoridad_destinatario,
    nombre: p.nombre,
    categoria: p.categoria,
    dias: p.plazo_resolucion,
    costo: p.tasa_tupa,
    calificacion: p.calificacion,
    requiere_empresa: Boolean(p.requiere_empresa),
    reqs: Array.isArray(p.requisitos) ? p.requisitos.join('; ') : String(p.requisitos || ''),
    fundamentacion_ejemplo: p.fundamentacion_plantilla || ''
  }));
}

export async function fetchUserTramites(codigo = null) {
  const qs = codigo ? `?codigo=${encodeURIComponent(codigo)}` : '';
  const res = await authFetch(`/api/tramites${qs}`, { method: 'GET' });
  return res.json();
}

export async function generateFutPdfBlob(payload) {
  const res = await authFetch('/api/tramites/fut-pdf', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return res.blob();
}

export async function registerTramite(payload) {
  const res = await authFetch('/api/tramites/crear', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return res.json();
}

export async function patchTramiteStatus(expId, { nuevo_estado, observacion, autor }) {
  const res = await authFetch(`/api/tramites/${encodeURIComponent(expId)}/estado`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nuevo_estado, observacion, autor })
  });
  return res.json();
}

export async function fetchExpedientePdfBlob(expId) {
  const res = await authFetch(`/api/tramites/${encodeURIComponent(expId)}/pdf`, {
    method: 'GET'
  });
  return res.blob();
}
