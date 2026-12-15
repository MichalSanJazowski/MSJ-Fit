// Szyfrowanie sekretów w bazie (np. osobisty klucz API Garmin): AES-256-GCM, klucz z HKDF.
// Klucz pochodzi z ENCRYPTION_KEY (zalecane, osobny od SESSION_SECRET), a w razie braku z SESSION_SECRET.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { config } from '../config.js';

let cachedKey = null;
const key = () => (cachedKey ||= Buffer.from(hkdfSync('sha256', config.encryptionKey || config.sessionSecret, 'msj-fit', 'secrets-v1', 32)));

export function encryptSecret(plain) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
  return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), data.toString('base64url')].join('.');
}

export function decryptSecret(blob) {
  const [v, iv, tag, data] = String(blob).split('.');
  if (v !== 'v1') throw new Error('Nieznany format zaszyfrowanych danych');
  const d = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
  d.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([d.update(Buffer.from(data, 'base64url')), d.final()]).toString('utf8');
}
