// Lokalna baza deweloperska bez Dockera: PGlite (prawdziwy PostgreSQL w WASM) wystawiony jako serwer.
// Dane trzymane w .pglite/ (poza gitem). Do produkcji używamy zwykłego Postgresa (Neon) — to tylko dev.
// Uruchom: `npm run dev:db`, potem w .env: DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/postgres, DB_POOL_MAX=1
import { PGlite } from '@electric-sql/pglite';
import { citext } from '@electric-sql/pglite/contrib/citext';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

export async function startDevDb({ dataDir = '.pglite', port = 5432, host = '127.0.0.1' } = {}) {
  const db = await PGlite.create({ dataDir, extensions: { citext, pg_trgm, unaccent, pgcrypto } });
  const server = new PGLiteSocketServer({ db, port, host });
  await server.start();
  return { db, server, url: `postgres://postgres:postgres@${host}:${port}/postgres` };
}

if (import.meta.url === `file:///${process.argv[1].replaceAll('\\', '/')}` || process.argv[1]?.endsWith('dev-db.js')) {
  // Na Windowsie zamknięcie połączenia przez klienta kończy się czasem ECONNRESET na gnieździe serwera —
  // bez tej obsługi cały proces bazy się wywracał (i API zwracało „Błąd serwera”).
  process.on('uncaughtException', (err) => {
    if (['ECONNRESET', 'EPIPE', 'ECONNABORTED'].includes(err?.code)) return console.warn('[dev-db] pominięto błąd gniazda:', err.code);
    console.error(err); process.exit(1);
  });
  process.on('unhandledRejection', (err) => console.warn('[dev-db] odrzucona obietnica:', err?.message || err));
  const { url, server, db } = await startDevDb({ port: Number(process.env.DEV_DB_PORT) || 5432 });
  console.log(`Dev baza (PGlite) działa: ${url}\nUstaw DB_POOL_MAX=1 dla backendu.`);
  // Automatycznie: migracje + produkty podstawowe (PGlite ma 1 połączenie, więc robimy to tu i zwalniamy je).
  try {
    process.env.DATABASE_URL = url;
    process.env.DB_POOL_MAX = '1';
    const { pool } = await import('../server/db/pool.js');
    const { migrate } = await import('../server/db/migrate.js');
    const { importBasicFoods } = await import('../server/scripts/import-basic-foods.js');
    await migrate(pool);
    const { rows } = await pool.query("SELECT count(*)::int AS n FROM products WHERE source = 'usda'");
    if (!rows[0].n) console.log(`Zaimportowano produktów podstawowych: ${await importBasicFoods(pool)}`);
    await pool.end();
  } catch (err) {
    console.error('Auto-migracja nie powiodła się:', err.message);
  }
  const stop = async () => { await server.stop(); await db.close(); process.exit(0); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
