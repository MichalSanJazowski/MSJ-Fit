import { config } from '../config.js';
import { query } from '../db/pool.js';
import { hashToken, newToken } from '../lib/security.js';
import { unauthorized } from '../lib/errors.js';

const DAY = 86_400_000;

export function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function setSessionCookie(res, token) {
  res.cookie(config.cookieName, token, {
    httpOnly: true,
    secure: config.isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: config.sessionDays * DAY,
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(config.cookieName, { httpOnly: true, secure: config.isProd, sameSite: 'lax', path: '/' });
}

export async function createSession(res, userId, userAgent) {
  const token = newToken();
  const expires = new Date(Date.now() + config.sessionDays * DAY);
  await query('INSERT INTO sessions (id, user_id, expires_at, user_agent) VALUES ($1,$2,$3,$4)', [
    hashToken(token), userId, expires, (userAgent || '').slice(0, 300),
  ]);
  setSessionCookie(res, token);
}

/** Wczytuje sesję z ciasteczka i odnawia ją przy aktywności (rolling, 30 dni). */
export async function loadSession(req, res, next) {
  try {
    const token = parseCookies(req.headers.cookie)[config.cookieName];
    if (!token) return next();
    const id = hashToken(token);
    const { rows } = await query(
      `SELECT s.expires_at, u.id, u.email, u.display_name, u.onboarding_step, u.health_consent_at
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.id = $1 AND s.expires_at > now()`, [id]);
    if (!rows[0]) {
      clearSessionCookie(res);
      return next();
    }
    const row = rows[0];
    req.user = row;
    req.sessionId = id;
    // Odnawiamy co najwyżej raz na dobę.
    if (new Date(row.expires_at).getTime() - Date.now() < (config.sessionDays - 1) * DAY) {
      const expires = new Date(Date.now() + config.sessionDays * DAY);
      await query('UPDATE sessions SET expires_at = $1 WHERE id = $2', [expires, id]);
      setSessionCookie(res, token);
    }
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAuth(req, res, next) {
  if (!req.user) return next(unauthorized());
  next();
}
