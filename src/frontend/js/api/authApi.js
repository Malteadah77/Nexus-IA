import { apiUrl, authFetch, parseErrorResponse } from './client.js';

export async function registerAccount(payload) {
  const res = await fetch(apiUrl('/api/auth/register'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: payload.email,
      password: payload.password,
      nombres: payload.nombres,
      apellidos: payload.apellidos,
      codigo_estudiante: payload.codigo_estudiante,
      dni: payload.dni,
      ciclo: payload.ciclo,
      telefono: payload.telefono || '',
      creditos_aprobados: Number(payload.creditos_aprobados ?? 0)
    })
  });

  if (!res.ok) {
    const { data, detail } = await parseErrorResponse(res, 'No se pudo completar el registro institucional.');
    const err = new Error(detail);
    err.status = res.status;
    err.detail = detail;
    err.data = data;
    throw err;
  }

  return res.json();
}

export async function loginAccount(email, password) {
  const res = await fetch(apiUrl('/api/auth/login'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });

  if (!res.ok) {
    const { data, detail } = await parseErrorResponse(
      res,
      'Credenciales incorrectas o cuenta no verificada.'
    );
    const err = new Error(detail);
    err.status = res.status;
    err.detail = detail;
    err.data = data;
    throw err;
  }

  return res.json();
}

export async function fetchCurrentUser() {
  const res = await authFetch('/api/auth/me', { method: 'GET' });
  return res.json();
}

export async function updateProfileApi(payload) {
  const res = await authFetch('/api/auth/profile', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return res.json();
}
