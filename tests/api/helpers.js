// Pomocnik testów API: PGlite jako serwer + prawdziwa aplikacja Express na losowym porcie.
import { startDevDb } from '../../tools/dev-db.js';

export async function startTestEnv({ port = 54329 } = {}) {
  const { server: dbServer, db, url } = await startDevDb({ dataDir: 'memory://', port });
  process.env.DATABASE_URL = url;
  process.env.DB_POOL_MAX = '1';
  process.env.NODE_ENV = 'test';
  process.env.OFF_LIVE_SEARCH = '0'; // testy nie wychodzą do internetu
  const { pool } = await import('../../server/db/pool.js');
  const { migrate } = await import('../../server/db/migrate.js');
  await migrate(pool, { log: () => {} });
  const { createApp } = await import('../../server/app.js');
  const app = createApp();
  const http = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const base = `http://127.0.0.1:${http.address().port}`;

  const client = () => {
    let cookie = '';
    const call = async (method, path, body) => {
      const res = await fetch(base + path, {
        method,
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch', ...(cookie ? { Cookie: cookie } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const set = res.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0];
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch { /* nie-JSON */ }
      return { status: res.status, body: json };
    };
    return { get: (p) => call('GET', p), post: (p, b) => call('POST', p, b ?? {}), put: (p, b) => call('PUT', p, b),
      patch: (p, b) => call('PATCH', p, b), del: (p, b) => call('DELETE', p, b), call, get cookie() { return cookie; } };
  };

  const stop = async () => {
    await new Promise((r) => http.close(r));
    await pool.end();
    await dbServer.stop();
    await db.close();
  };
  return { base, client, stop, pool };
}

export const ONBOARDING = {
  sex: 'male', birthDate: '1990-05-20', heightCm: 180, weightKg: 85, bodyType: 'average',
  activityLevel: 'moderate', goalType: 'lose', targetWeightKg: 75, paceKgWeek: 0.5,
  musicGenre: 'lofi', healthConsent: true, timezone: 'Europe/Warsaw',
};
