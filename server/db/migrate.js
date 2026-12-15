import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');

/** Uruchamia nowe migracje *.sql po kolei (każda w transakcji). `client` — pg.Pool lub pg.Client. */
export async function migrate(client, { log = console.log } = {}) {
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
  const done = new Set((await client.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  let applied = 0;
  for (const file of files) {
    if (done.has(file)) continue;
    const sql = await readFile(path.join(dir, file), 'utf8');
    log(`migracja: ${file}`);
    await client.query('BEGIN');
    try {
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations(name) VALUES ($1)', [file]);
      await client.query('COMMIT');
      applied++;
    } catch (err) {
      await client.query('ROLLBACK');
      throw new Error(`Migracja ${file} nie powiodła się: ${err.message}`);
    }
  }
  log(applied ? `Zastosowano migracji: ${applied}` : 'Baza jest aktualna');
}

// Uruchomienie z linii poleceń: `npm run migrate`
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { pool } = await import('./pool.js');
  try {
    await migrate(pool);
  } finally {
    await pool.end();
  }
}
