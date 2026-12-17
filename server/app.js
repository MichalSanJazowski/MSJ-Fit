import express from 'express';
import { config } from './config.js';
import { query } from './db/pool.js';
import { errorHandler } from './lib/errors.js';
import { csrf, requireProxySecret } from './middleware/security.js';
import { loadSession } from './middleware/auth.js';
import authRoutes from './routes/auth.js';
import meRoutes from './routes/me.js';
import onboardingRoutes from './routes/onboarding.js';
import goalsRoutes from './routes/goals.js';
import weightsRoutes from './routes/weights.js';
import diaryRoutes from './routes/diary.js';
import productsRoutes from './routes/products.js';
import statsRoutes from './routes/stats.js';
import accountRoutes from './routes/account.js';
import activitiesRoutes from './routes/activities.js';
import achievementsRoutes from './routes/achievements.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true); // limit logowania liczymy po X-Forwarded-For (§19.1)

  // Backend nie serwuje frontendu — tylko /api/* i /healthz.
  app.get('/healthz', (req, res) => res.json({ ok: true }));
  app.use(requireProxySecret);
  app.get('/api/healthz', (req, res) => res.json({ ok: true })); // przez przekaźnik frontendu: sprawdza też zgodność PROXY_SECRET

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json({ limit: '200kb' }));

  const api = express.Router();
  api.use(csrf);
  api.use(loadSession);
  api.use('/auth', authRoutes);
  for (const r of [meRoutes, onboardingRoutes, goalsRoutes, weightsRoutes, diaryRoutes, productsRoutes, statsRoutes, accountRoutes, activitiesRoutes, achievementsRoutes]) {
    api.use(r);
  }
  api.use((req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Nie znaleziono' } }));
  app.use('/api', api);
  app.use((req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Nie znaleziono' } }));
  app.use(errorHandler);
  return app;
}

/** Ostrzeżenie, gdy baza zbliża się do limitu 1 GB planu Neon (§19.2). Sprawdzane raz dziennie. */
export function startDbSizeWatch() {
  const check = async () => {
    try {
      const { rows } = await query('SELECT pg_database_size(current_database()) AS bytes');
      const mb = rows[0].bytes / 1024 / 1024;
      if (mb > 850) console.warn(`[db] UWAGA: baza ma ${mb.toFixed(0)} MB — zbliża się limit 1 GB planu Neon`);
    } catch (err) {
      console.warn('[db] nie udało się sprawdzić rozmiaru bazy:', err.message);
    }
  };
  setTimeout(check, 30_000).unref();
  return setInterval(check, 24 * 3600_000).unref();
}

export { config };
