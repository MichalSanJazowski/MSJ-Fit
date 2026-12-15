import crypto from 'node:crypto';
import argon2 from 'argon2';
import { config } from '../config.js';

export const hashPassword = (password) => argon2.hash(password, { type: argon2.argon2id });
export const verifyPassword = (hash, password) => argon2.verify(hash, password).catch(() => false);

/** Losowy token (32 bajty, base64url) — trafia do ciasteczka. */
export const newToken = () => crypto.randomBytes(32).toString('base64url');

/** W bazie trzymamy tylko HMAC tokenu — wyciek bazy nie ujawnia aktywnych sesji. */
export const hashToken = (token) =>
  crypto.createHmac('sha256', config.sessionSecret).update(token).digest('hex');

export function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}
