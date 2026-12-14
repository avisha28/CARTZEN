import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { API, seedDataEnabled } from './config/api.js';
import { requestApi, setAccessToken } from './services/apiClient.js';
import { seedApi } from './services/seedApi.js';

const StoreContext = createContext(null);
const unsafe = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function StoreProvider({ children }) {
  const [session, setSession] = useState({ loading: true, user: null, cartCount: 0, wishlistIds: [], categories: [] });
  const [toast, setToast] = useState('');
  const csrfRef = useRef('');
  const toastTimer = useRef(null);

  const notify = useCallback((message) => {
    setToast(message || '');
    window.clearTimeout(toastTimer.current);
    if (message) toastTimer.current = window.setTimeout(() => setToast(''), 3200);
  }, []);

  const updateSession = useCallback((data) => {
    if (data.csrfToken) csrfRef.current = data.csrfToken;
    setSession((old) => ({ ...old, ...data, loading: false }));
  }, []);

  const api = useCallback(async (url, options = {}) => {
    const method = (options.method || 'GET').toUpperCase();
    const headers = { ...(options.headers || {}) };
    if (unsafe.has(method) && csrfRef.current && !seedDataEnabled) headers['X-CSRFToken'] = csrfRef.current;
    const data = seedDataEnabled
      ? await seedApi(url, { ...options, headers, method })
      : await requestApi(url, { ...options, headers, method });
    if (data.access_token || data.accessToken || data.token) setAccessToken(data.access_token || data.accessToken || data.token);
    if (url.includes('/auth/logout')) setAccessToken('');
    if (data.csrfToken || Object.hasOwn(data, 'user') || Object.hasOwn(data, 'cartCount') || data.wishlistIds) updateSession(data);
    if (Object.hasOwn(data, 'count')) setSession((old) => ({ ...old, cartCount: data.count }));
    return data;
  }, [updateSession]);

  const refreshSession = useCallback(async () => {
    try { updateSession(await api(API.session)); }
    catch (_) { setSession((old) => ({ ...old, loading: false })); }
  }, [api, updateSession]);

  useEffect(() => { refreshSession(); }, [refreshSession]);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const signOut = useCallback(async () => {
    const data = await api(API.logout, { method: 'POST' });
    updateSession({ user: null, cartCount: 0, wishlistIds: [], csrfToken: data.csrfToken });
  }, [api, updateSession]);

  const value = useMemo(() => ({ session, setSession, updateSession, refreshSession, api, notify, toast, signOut }),
    [session, updateSession, refreshSession, api, notify, toast, signOut]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const value = useContext(StoreContext);
  if (!value) throw new Error('useStore must be used inside StoreProvider');
  return value;
}
