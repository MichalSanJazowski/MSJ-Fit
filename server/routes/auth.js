import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { AppError, conflict, unauthorized } from '../lib/errors.js';
import { hashPassword, verifyPassword, hashToken, newToken } from '../lib/security.js';
import { userDto } from '../lib/mappers.js';
import { clearSessionCookie, createSession } from '../middleware/auth.js';
import { createLimiter, tooMany } from '../middleware/security.js';
import { config } from '../config.js';
import { sendEmail, resetPasswordEmail } from '../services/email.js';
import { email, password } from './schemas.js';

export const loginLimiter = createLimiter({ windowMs: 15 * 60_000, max: 5 });
export const registerLimiter = createLimiter({ windowMs: 60 * 60_000, max: 20 });
const forgotLimiter = createLimiter({ windowMs: 60 * 60_000, max: 5 });

// Do wyrównania czasu odpowiedzi, gdy konto nie istnieje.
let dummyHash;
const getDummyHash = async () => (dummyHash ||= await hashPassword(crypto.randomUUID()));

const router = Router();

router.post('/register', async (req, res) => {
  const body = z.object({
    email, password,
    displayName: z.string().trim().min(1, 'Podaj imię').max(50),
  }).parse(req.body);
  const ip = req.ip;
  if (registerLimiter.isBlocked(ip)) throw tooMany();
  registerLimiter.hit(ip);

  const hash = await hashPassword(body.password);
  let user;
  try {
    const { rows } = await query(
      `INSERT INTO users (email, password_hash, display_name) VALUES ($1,$2,$3)
       RETURNING id, email, display_name, onboarding_step, health_consent_at`,
      [body.email, hash, body.displayName]);
    user = rows[0];
  } catch (err) {
    if (err.code === '23505') throw conflict('Konto z tym adresem e-mail już istnieje', 'EMAIL_TAKEN');
    throw err;
  }
  await createSession(res, user.id, req.get('user-agent'));
  res.status(201).json({ user: userDto(user) });
});

router.post('/login', async (req, res) => {
  const body = z.object({ email, password: z.string().min(1).max(200) }).parse(req.body);
  const key = `${req.ip}|${body.email}`;
  if (loginLimiter.isBlocked(key)) throw tooMany();

  const { rows } = await query(
    'SELECT id, email, display_name, onboarding_step, health_consent_at, password_hash FROM users WHERE email = $1',
    [body.email]);
  const user = rows[0];
  const ok = await verifyPassword(user ? user.password_hash : await getDummyHash(), body.password);
  if (!user || !ok) {
    loginLimiter.hit(key);
    throw unauthorized('Nieprawidłowy e-mail lub hasło');
  }
  loginLimiter.clear(key);
  await createSession(res, user.id, req.get('user-agent'));
  res.json({ user: userDto(user) });
});

router.post('/logout', async (req, res) => {
  if (req.sessionId) await query('DELETE FROM sessions WHERE id = $1', [req.sessionId]);
  clearSessionCookie(res);
  res.json({ ok: true });
});

// Reset hasła: odpowiedź zawsze taka sama (nie zdradzamy, czy konto istnieje).
router.post('/forgot-password', async (req, res) => {
  const body = z.object({ email }).parse(req.body);
  if (forgotLimiter.isBlocked(req.ip)) throw tooMany();
  forgotLimiter.hit(req.ip);
  const { rows } = await query('SELECT id FROM users WHERE email = $1', [body.email]);
  if (rows[0]) {
    const token = newToken();
    await query('INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES ($1,$2,now() + interval \'1 hour\')',
      [hashToken(token), rows[0].id]);
    const origin = config.appOrigin || `${req.protocol}://${req.get('x-forwarded-host') || req.get('host')}`;
    const mail = resetPasswordEmail(`${origin}/reset?token=${encodeURIComponent(token)}`);
    sendEmail({ to: body.email, ...mail }).catch((e) => console.error('[e-mail]', e.message));
  }
  res.status(202).json({ ok: true });
});

router.post('/reset-password', async (req, res) => {
  const body = z.object({ token: z.string().min(10).max(200), password }).parse(req.body);
  const { rows } = await query(
    `UPDATE password_resets SET used_at = now()
      WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now() RETURNING user_id`,
    [hashToken(body.token)]);
  if (!rows[0]) throw new AppError(400, 'INVALID_TOKEN', 'Link do resetu hasła jest nieprawidłowy lub wygasł');
  const hash = await hashPassword(body.password);
  await query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, rows[0].user_id]);
  await query('DELETE FROM sessions WHERE user_id = $1', [rows[0].user_id]);
  res.json({ ok: true });
});

export default router;
