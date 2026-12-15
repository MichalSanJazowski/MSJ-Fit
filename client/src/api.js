// Klient API: cookies, błędy, wykrywanie wolnego serwera (Render usypia), cache offline (stale-while-revalidate).
import { SLOW_API_MS, OFFLINE_DIARY_DAYS } from './config.js';
import { idb } from './db/idb.js';
import { store } from './store.js';
import { addDays, todayStr } from './lib/dates.js';

export class ApiError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields || {};
  }
}

/** Zdarzenia: 'slow' (serwer się budzi), 'fast' (odpowiedź przyszła), 'unauthorized'. */
export const apiEvents = new EventTarget();
const emit = (n) => apiEvents.dispatchEvent(new Event(n));

let inflight = 0;
async function request(method, path, body) {
  let timer;
  if (inflight++ === 0) timer = setTimeout(() => emit('slow'), SLOW_API_MS);
  try {
    let res;
    try {
      res = await fetch(`/api${path}`, {
        method,
        credentials: 'same-origin',
        headers: { 'X-Requested-With': 'fetch', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new ApiError(0, 'OFFLINE', 'Brak połączenia z serwerem');
    }
    let data = null;
    try { data = await res.json(); } catch { /* pusta odpowiedź */ }
    if (!res.ok) {
      const e = data?.error || {};
      if (res.status === 401 && !path.startsWith('/auth/')) emit('unauthorized');
      throw new ApiError(res.status, e.code || 'HTTP_ERROR', e.message || `Błąd ${res.status}`, e.fields);
    }
    return data;
  } finally {
    clearTimeout(timer);
    if (--inflight === 0) emit('fast');
  }
}

export const api = {
  get: (p) => request('GET', p),
  post: (p, b = {}) => request('POST', p, b),
  put: (p, b) => request('PUT', p, b),
  patch: (p, b) => request('PATCH', p, b),
  del: (p, b) => request('DELETE', p, b),
};

// ——— Cache offline (IndexedDB), osobny dla każdego użytkownika ———
export const cacheKey = (path) => `${store.user?.id ?? 'anon'}|${path}`;

export async function cacheRead(path) {
  return (await idb.get('cache', cacheKey(path)))?.value;
}
export async function cacheWrite(path, value) {
  await idb.put('cache', { key: cacheKey(path), value, at: Date.now() });
}

/**
 * Stale-while-revalidate: najpierw natychmiast oddaje dane z IndexedDB (jeśli są), potem świeże z serwera.
 * Offline → zostaje wersja z cache. Zwraca ostatecznie obowiązujące dane.
 */
export async function swr(path, onData) {
  const cached = await cacheRead(path);
  if (cached !== undefined) onData?.(cached, { stale: true });
  try {
    const fresh = await api.get(path);
    cacheWrite(path, fresh);
    onData?.(fresh, { stale: false });
    return fresh;
  } catch (err) {
    if (err.code === 'OFFLINE' && cached !== undefined) return cached;
    throw err;
  }
}

/** Usuwa z cache dzienniki starsze niż 14 dni (§12). */
export async function pruneCache() {
  const min = addDays(todayStr(), -OFFLINE_DIARY_DAYS);
  for (const key of await idb.keys('cache')) {
    const m = /\|\/diary\?date=(\d{4}-\d{2}-\d{2})$/.exec(key);
    if (m && m[1] < min) idb.del('cache', key);
  }
}

export const clearCache = () => idb.clear('cache');
