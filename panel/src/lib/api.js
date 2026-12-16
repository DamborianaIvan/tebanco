const baseUrl = (import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? 'http://localhost:5000' : '')).replace(/\/+$/, '');
const tokenKey = 'tebanco-token';
let token;

try {
  token = sessionStorage.getItem(tokenKey);
} catch {
  token = null;
}

function setToken(value) {
  token = value;
  try {
    if (value) sessionStorage.setItem(tokenKey, value);
    else sessionStorage.removeItem(tokenKey);
  } catch {
    // Access remains available in memory when browser storage is disabled.
  }
}

async function request(path, { method = 'GET', body } = {}) {
  if (!baseUrl) throw new Error('Falta configurar la URL de la API en el despliegue del panel.');
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch(baseUrl + '/api' + path, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(90_000)
    });
  } catch (error) {
    const message = error.name === 'TimeoutError'
      ? 'La API tardó demasiado en responder. Si estabas guardando, actualizá la banca para verificar el resultado.'
      : 'No hay conexión con la API. Revisá tu conexión y volvé a intentar.';
    throw new Error(message);
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const error = new Error(data?.error ?? 'La API no está disponible. Volvé a intentar.');
    error.status = response.status;
    throw error;
  }
  return data;
}

export const hasAccess = () => Boolean(token);
export const logout = () => setToken(null);

export async function login(password) {
  const { token: newToken } = await request('/auth/login', { method: 'POST', body: { password } });
  setToken(newToken);
}

export const loadLedger = () => request('/ledger');
export const saveLedger = (revision, ledger) => request('/ledger', { method: 'PUT', body: { revision, ledger } });
