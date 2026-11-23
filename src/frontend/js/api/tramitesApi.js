import { apiUrl } from './client.js';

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

export async function generateFutPdfBlob(payload) {
  const res = await fetch(apiUrl('/api/tramites/fut-pdf'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error(`Error generando PDF: ${res.status}`);
  return res.blob();
}

export async function registerTramite(payload) {
  const res = await fetch(apiUrl('/api/tramites/crear'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error(`Error creando trámite: ${res.status}`);
  return res.json();
}

export async function patchTramiteStatus(expId, { nuevo_estado, observacion, autor }) {
  const res = await fetch(apiUrl(`/api/tramites/${encodeURIComponent(expId)}/estado`), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nuevo_estado, observacion, autor })
  });
  if (!res.ok) throw new Error(`Error actualizando estado: ${res.status}`);
  return res.json();
}

export async function fetchExpedientePdfBlob(expId) {
  const res = await fetch(apiUrl(`/api/tramites/${encodeURIComponent(expId)}/pdf`));
  if (!res.ok) throw new Error(`Error descargando PDF: ${res.status}`);
  return res.blob();
}
