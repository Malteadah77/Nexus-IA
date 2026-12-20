import { API_BASE_URL } from '../config/constants.js';
import { state, clearAuthSession } from '../state/store.js';

export function apiUrl(path) {
  return `${API_BASE_URL}${path}`;
}

export function getAuthHeaders() {
  const token = state.authToken || localStorage.getItem('nexus_token');
  if (!token) return {};
  return { Authorization: `Bearer ${token}` };
}

export async function parseErrorResponse(res, fallbackMsg) {
  let data = null;
  let detail = fallbackMsg || `Error HTTP ${res.status}`;

  try {
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await res.json();
      if (typeof data?.detail === 'string') {
        detail = data.detail;
      } else if (Array.isArray(data?.detail) && data.detail.length > 0) {
        detail = data.detail.map(d => d.msg || String(d)).join(' | ');
      } else if (typeof data?.detail === 'object' && data.detail?.message) {
        detail = data.detail.message;
      } else if (typeof data?.message === 'string') {
        detail = data.message;
      }
    } else {
      const text = (await res.text()).trim();
      if (text) detail = text.slice(0, 300);
    }
  } catch {
    // Keep fallback detail
  }

  return { data, detail };
}

export async function authFetch(path, options = {}) {
  const { skipAuthRedirect = false, headers: customHeaders = {}, ...restOptions } = options;
  const isFormData = restOptions.body instanceof FormData;

  const headers = {
    ...getAuthHeaders(),
    ...customHeaders
  };

  // Never set Content-Type manually for multipart/form-data (browser sets boundary)
  if (isFormData) {
    delete headers['Content-Type'];
    delete headers['content-type'];
  }

  const res = await fetch(apiUrl(path), {
    ...restOptions,
    headers
  });

  if (res.status === 401) {
    const { data, detail } = await parseErrorResponse(
      res,
      'Tu sesión institucional ha expirado o no es válida. Inicia sesión nuevamente.'
    );
    if (!skipAuthRedirect) {
      clearAuthSession();
      window.dispatchEvent(
        new CustomEvent('nexus:auth-expired', { detail: { message: detail } })
      );
    }
    const err = new Error(detail);
    err.status = 401;
    err.detail = detail;
    err.data = data;
    throw err;
  }

  if (res.status === 429) {
    const { data, detail } = await parseErrorResponse(
      res,
      'Has superado el límite de consultas por hora.'
    );
    const retryAfter =
      Number(data?.retry_after_seconds) ||
      Number(data?.detail?.retry_after_seconds) ||
      Number(res.headers.get('Retry-After')) ||
      3600;
    const err = new Error(detail);
    err.status = 429;
    err.retryAfter = retryAfter;
    err.limit = Number(data?.limit) || 15;
    err.detail = detail;
    err.data = data;
    throw err;
  }

  if (!res.ok) {
    const { data, detail } = await parseErrorResponse(res, `Error en servidor (${res.status})`);
    const err = new Error(detail);
    err.status = res.status;
    err.detail = detail;
    err.data = data;
    throw err;
  }

  return res;
}

export async function checkBackendHealth() {
  const res = await fetch(apiUrl('/api/health'));
  if (!res.ok) throw new Error(`Health check failed: ${res.status}`);
  return res.json();
}
