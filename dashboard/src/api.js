export const API_BASE_URL = (
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? window.location.origin : 'http://localhost:4000')
).replace(/\/+$/, '');

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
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
