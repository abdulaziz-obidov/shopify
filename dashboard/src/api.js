export const API_BASE_URL = (
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? window.location.origin : 'http://localhost:4000')
).replace(/\/+$/, '');

const ADMIN_KEY_STORAGE = 'aura_admin_key';

export function getStoredAdminKey() {
  try {
    return window.sessionStorage.getItem(ADMIN_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function setStoredAdminKey(key) {
  try {
    const trimmed = String(key || '').trim();
    if (trimmed) {
      window.sessionStorage.setItem(ADMIN_KEY_STORAGE, trimmed);
    } else {
      window.sessionStorage.removeItem(ADMIN_KEY_STORAGE);
    }
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
}

async function request(path, options = {}) {
  const adminKey = getStoredAdminKey();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(adminKey ? { 'x-admin-key': adminKey } : {}),
      ...(options.headers || {}),
    },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return data;
}

export function getAuthStatus() {
  return request('/api/auth-status');
}

export function getProducts() {
  return request('/api/products');
}

export function syncProducts() {
  return request('/api/sync-products', { method: 'POST' });
}

export function getAnalytics() {
  return request('/api/analytics');
}

export function sendChatMessage({ sessionId, message }) {
  return request('/api/chat', {
    method: 'POST',
    body: JSON.stringify({ sessionId, message }),
  });
}
