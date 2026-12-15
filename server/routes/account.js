import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { requireAuth, clearSessionCookie } from '../middleware/auth.js';
import { AppError } from '../lib/errors.js';
import { verifyPassword } from '../lib/security.js';
import { camelize } from '../lib/mappers.js';

const router = Router();
router.use(requireAuth);

/** Eksport wszystkich danych użytkownika (RODO art. 20). */
router.get('/account/export', async (req, res) => {
  const id = req.user.id;
  const one = async (sql) => (await query(sql, [id])).rows.map(camelize);
  const [user] = await one('SELECT id, email, display_name, created_at, health_consent_at, onboarding_step FROM users WHERE id = $1');
  const data = {
    exportedAt: new Date().toISOString(),
    user,
    profile: (await one('SELECT * FROM profiles WHERE user_id = $1'))[0] ?? null,
    goals: await one('SELECT * FROM goals WHERE user_id = $1 ORDER BY valid_from'),
    weights: await one('SELECT log_date, weight_kg FROM weight_logs WHERE user_id = $1 ORDER BY log_date'),
    diary: await one('SELECT * FROM diary_entries WHERE user_id = $1 ORDER BY entry_date, id'),
    favorites: await one('SELECT product_id FROM favorites WHERE user_id = $1'),
    customProducts: await one('SELECT * FROM products WHERE created_by = $1'),
    activities: await one('SELECT source, external_id, activity_date, started_at, type, name, duration_s, distance_m, calories_kcal, avg_hr, max_hr, elevation_gain_m, steps, avg_speed_ms, aerobic_te FROM activities WHERE user_id = $1 ORDER BY activity_date, id'),
    awards: await one('SELECT award_key, earned_on, stars, data FROM user_awards WHERE user_id = $1 ORDER BY earned_on'),
    dailyActivity: await one('SELECT day, steps, step_goal, active_kcal, resting_kcal, distance_m, resting_hr, intensity_min, stress_avg, body_battery, floors, vo2max, source FROM daily_activity WHERE user_id = $1 ORDER BY day'),
    garmin: (await one('SELECT key_expires_at, last_sync_at, created_at FROM garmin_connections WHERE user_id = $1'))[0] ?? null, // bez klucza API
    productReports: await one('SELECT product_id, message, created_at FROM product_reports WHERE user_id = $1'),
  };
  res.setHeader('Content-Disposition', 'attachment; filename="msj-fit-dane.json"');
  res.json(data);
});

/** Usunięcie konta wraz z wszystkimi danymi (kaskadowo). Wymaga hasła. */
router.delete('/account', async (req, res) => {
  const { password } = z.object({ password: z.string().min(1) }).parse(req.body);
  const { rows } = await query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
  if (!rows[0] || !(await verifyPassword(rows[0].password_hash, password))) {
    throw new AppError(403, 'WRONG_PASSWORD', 'Nieprawidłowe hasło');
  }
  // Produkty użytkownika zostają jako anonimowe tylko, jeśli były publiczne; prywatne usuwamy.
  await query("DELETE FROM products WHERE created_by = $1 AND visibility = 'private'", [req.user.id]);
  await query('DELETE FROM users WHERE id = $1', [req.user.id]);
  clearSessionCookie(res);
  res.json({ ok: true });
});

export default router;
