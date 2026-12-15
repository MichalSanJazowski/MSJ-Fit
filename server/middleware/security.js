import { config } from '../config.js';
import { AppError } from '../lib/errors.js';
import { safeEqual } from '../lib/security.js';

/** Backend przyjmuje zapytania tylko z przekaźnika Cloudflare (nagłówek X-Proxy-Secret). Wyjątek: /healthz. */
export function requireProxySecret(req, res, next) {
  if (!config.proxySecret || req.path === '/healthz') return next();
  const got = req.get('x-proxy-secret') || '';
  if (!safeEqual(got, config.proxySecret)) {
    return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Brak dostępu' } });
  }
  next();
}

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

/** CSRF: SameSite=Lax + wymagany nagłówek X-Requested-With: fetch dla metod zmieniających dane. */
export function csrf(req, res, next) {
  if (SAFE.has(req.method)) return next();
  if (req.get('x-requested-with') !== 'fetch') {
    return next(new AppError(403, 'CSRF', 'Brak nagłówka X-Requested-With'));
  }
  const origin = req.get('origin');
  if (config.isProd && config.appOrigin && origin && origin !== config.appOrigin) {
    return next(new AppError(403, 'CSRF', 'Niedozwolone źródło zapytania'));
  }
  next();
}

/** Prosty limiter w pamięci: `max` prób w oknie `windowMs` na klucz. */
export function createLimiter({ windowMs, max }) {
  const hits = new Map();
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
  }, windowMs).unref();
  return {
    timer,
    /** Zwraca true, gdy limit jest już wyczerpany (bez zwiększania licznika). */
    isBlocked(key) {
      const v = hits.get(key);
      return Boolean(v && v.reset > Date.now() && v.count >= max);
    },
    hit(key) {
      const now = Date.now();
      const v = hits.get(key);
      if (!v || v.reset <= now) hits.set(key, { count: 1, reset: now + windowMs });
      else v.count += 1;
    },
    clear(key) { hits.delete(key); },
    reset() { hits.clear(); },
  };
}

export function tooMany() {
  return new AppError(429, 'RATE_LIMITED', 'Zbyt wiele prób. Spróbuj ponownie później.');
}
