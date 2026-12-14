import { apiUrl } from '../config/api.js';

let accessToken = '';
export const setAccessToken = (token) => { accessToken = token || ''; };

function normalizeAssetPaths(value) {
  const configured = import.meta.env.VITE_API_BASE_URL || '';
  if (!configured || !/^https?:\/\//i.test(configured)) return value;
  const origin = new URL(configured).origin;
  if (Array.isArray(value)) return value.map(normalizeAssetPaths);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => {
    if ((key === 'image' || key === 'image_url') && typeof item === 'string' && item.startsWith('/')) {
      return [key, new URL(item, origin).href];
    }
    return [key, normalizeAssetPaths(item)];
  }));
}

export async function requestApi(endpoint, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = { Accept: 'application/json', ...(options.headers || {}) };
  const body = options.body;
  if (body && !(body instanceof FormData) && typeof body !== 'string') {
    headers['Content-Type'] = 'application/json';
    options = { ...options, body: JSON.stringify(body) };
  }
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), Number(import.meta.env.VITE_API_TIMEOUT_MS) || 12000);
  try {
    const response = await fetch(apiUrl(endpoint), {
      ...options, method, headers, signal: options.signal || controller.signal,
      credentials: import.meta.env.VITE_API_CREDENTIALS === 'include' ? 'include' : 'same-origin',
    });
    let data;
    try { data = await response.json(); } catch { data = {}; }
    if (!response.ok) {
      const problem = new Error(data.error || data.detail || `The server returned ${response.status}.`);
      problem.status = response.status;
      problem.errors = data.errors || null;
      if (response.status === 401) problem.message = 'Your session has expired or you need to sign in.';
      throw problem;
    }
    return normalizeAssetPaths(data);
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('The request timed out. Check your connection and try again.');
    if (error instanceof TypeError) throw new Error('Could not connect to the shop API. Check the backend URL and CORS settings.');
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
}
