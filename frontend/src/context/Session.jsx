import { createContext, useContext, useEffect, useState } from 'react';

const SessionContext = createContext(null);
const refreshKey = 'rc-flora:refresh';
let accessToken = '';
let refreshRequest;

async function jsonResponse(response) {
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    const detail = data?.detail ?? Object.values(data ?? {}).flat().find(value => typeof value === 'string');
    throw new Error(detail || 'The request could not be completed.');
  }
  return data;
}

async function exchange(path, payload) {
  return jsonResponse(await fetch(`/api/auth/${path}/`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }));
}

function saveTokens(tokens) {
  accessToken = tokens.access;
  if (tokens.refresh) sessionStorage.setItem(refreshKey, tokens.refresh);
}

function refreshAccess() {
  const refresh = sessionStorage.getItem(refreshKey);
  if (!refresh) return Promise.resolve(false);
  if (!refreshRequest) {
    refreshRequest = exchange('refresh', { refresh })
      .then(tokens => {
        if (sessionStorage.getItem(refreshKey) !== refresh) return false;
        saveTokens(tokens);
        return true;
      })
      .catch(() => false)
      .finally(() => { refreshRequest = null; });
  }
  return refreshRequest;
}

export async function accountRequest(path, { method = 'GET', payload, download = false } = {}) {
  const send = token => fetch(`/api${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(payload && !(payload instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
    },
    body: payload instanceof FormData ? payload : JSON.stringify(payload),
  });
  const read = response => download && response.ok ? response.blob() : jsonResponse(response);
  const token = accessToken;
  const response = await send(token);
  if (response.status === 401 && (accessToken !== token || await refreshAccess())) {
    return read(await send(accessToken));
  }
  return read(response);
}

export function SessionProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function restore() {
      try {
        if (sessionStorage.getItem(refreshKey)) {
          const profile = await accountRequest('/auth/profile/');
          if (active) setUser(profile);
        }
      } catch {
        if (active) {
          sessionStorage.removeItem(refreshKey);
          accessToken = '';
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    restore();
    return () => { active = false; };
  }, []);

  async function signIn(credentials) {
    const tokens = await exchange('login', credentials);
    saveTokens(tokens);
    setUser(tokens.user);
    return tokens.user;
  }

  async function signOut() {
    const refresh = sessionStorage.getItem(refreshKey);
    sessionStorage.removeItem(refreshKey);
    accessToken = '';
    setUser(null);
    if (refresh) await exchange('logout', { refresh }).catch(() => {});
  }

  async function openLocalAdmin() {
    const tokens = await exchange('local-admin', {});
    saveTokens(tokens);
    setUser(tokens.user);
    return tokens.user;
  }

  return <SessionContext.Provider value={{ user, loading, signIn, signOut, openLocalAdmin }}>{children}</SessionContext.Provider>;
}

export function useSession() {
  return useContext(SessionContext);
}
