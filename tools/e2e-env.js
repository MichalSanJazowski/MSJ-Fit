// Środowisko E2E: PGlite + migracje + produkty podstawowe + API na :3100 (frontend: `vite preview` z proxy).
import { startDevDb } from './dev-db.js';

const { url } = await startDevDb({ dataDir: 'memory://', port: 54331 });
process.env.DATABASE_URL = url;
process.env.DB_POOL_MAX = '1';
process.env.NODE_ENV = 'development';
process.env.OFF_LIVE_SEARCH = '0';
const { pool } = await import('../server/db/pool.js');
const { migrate } = await import('../server/db/migrate.js');
const { importBasicFoods } = await import('../server/scripts/import-basic-foods.js');
await migrate(pool, { log: () => {} });
console.log('produkty:', await importBasicFoods(pool));
const { createApp } = await import('../server/app.js');
createApp().listen(3100, '127.0.0.1', () => console.log('E2E API gotowe na :3100'));
