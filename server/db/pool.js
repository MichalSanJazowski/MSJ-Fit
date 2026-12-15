import pg from 'pg';
import { config } from '../config.js';

// numeric → number, bigint → number, date → 'YYYY-MM-DD' (bez przesunięć stref czasowych)
pg.types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));
pg.types.setTypeParser(20, (v) => (v === null ? null : Number(v)));
pg.types.setTypeParser(1082, (v) => v);

// Neon usypia bazę po 5 min — pierwsze połączenie bywa wolne (timeout 10 s + jedno ponowienie).
export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  max: Number(process.env.DB_POOL_MAX) || 5, // PGlite (dev/testy) obsługuje tylko 1 połączenie
  // PGlite (1 połączenie) musi szybko oddawać połączenie, inaczej blokuje skrypty importu
  idleTimeoutMillis: Number(process.env.DB_IDLE_MS) || (Number(process.env.DB_POOL_MAX) === 1 ? 1000 : 10_000),
  connectionTimeoutMillis: 10_000,
});
pool.on('error', (err) => console.error('[db] błąd bezczynnego połączenia:', err.message));

const TRANSIENT = /ECONNRESET|ETIMEDOUT|ECONNREFUSED|Connection terminated|timeout exceeded/i;

/** Zapytanie z jednym ponowieniem przy błędzie połączenia (np. wybudzanie Neona). */
export async function query(text, params) {
  try {
    return await pool.query(text, params);
  } catch (err) {
    if (TRANSIENT.test(err.message || '') || TRANSIENT.test(err.code || '')) {
      return pool.query(text, params);
    }
    throw err;
  }
}

/** Transakcja: fn dostaje klienta z metodą query(). */
export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch { /* ignoruj */ }
    throw err;
  } finally {
    client.release();
  }
}

export const db = { query };
