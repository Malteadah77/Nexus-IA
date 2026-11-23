import { API_BASE_URL } from '../config/constants.js';

export function apiUrl(path) {
  return `${API_BASE_URL}${path}`;
}

export async function checkBackendHealth() {
  const res = await fetch(apiUrl('/api/health'));
  if (!res.ok) throw new Error(`Health check failed: ${res.status}`);
  return res.json();
}
