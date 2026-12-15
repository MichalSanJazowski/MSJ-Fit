import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { getProfile, goalBundle, recalcGoal } from '../services/goals.js';
import { todayIn } from '../lib/dates.js';
import { AppError, notFound } from '../lib/errors.js';
import { camelize } from '../lib/mappers.js';
import { dateStr, weightKg } from './schemas.js';

const router = Router();
router.use(requireAuth);

router.get('/weights', async (req, res) => {
  const q = z.object({ from: dateStr.optional(), to: dateStr.optional() }).parse(req.query);
  const { rows } = await query(
    `SELECT id, log_date, weight_kg FROM weight_logs
      WHERE user_id = $1 AND ($2::date IS NULL OR log_date >= $2) AND ($3::date IS NULL OR log_date <= $3)
      ORDER BY log_date ASC`, [req.user.id, q.from ?? null, q.to ?? null]);
  res.json({ weights: rows.map(camelize) });
});

async function afterChange(userId) {
  const profile = await getProfile({ query }, userId);
  const today = todayIn(profile.timezone);
  const { changed } = await recalcGoal({ query }, userId, today);
  return { goalChanged: changed, ...(await goalBundle({ query }, userId, today)) };
}

router.post('/weights', async (req, res) => {
  const b = z.object({ logDate: dateStr, weightKg }).parse(req.body);
  const profile = await getProfile({ query }, req.user.id);
  if (!profile) throw new AppError(409, 'ONBOARDING_REQUIRED', 'Najpierw dokończ onboarding');
  if (b.logDate > todayIn(profile.timezone, new Date(Date.now() + 86_400_000))) {
    throw new AppError(400, 'VALIDATION', 'Data pomiaru nie może być z przyszłości', { logDate: 'Data nie może być z przyszłości' });
  }
  const { rows } = await query(
    `INSERT INTO weight_logs (user_id, log_date, weight_kg) VALUES ($1,$2,$3)
     ON CONFLICT (user_id, log_date) DO UPDATE SET weight_kg = EXCLUDED.weight_kg
     RETURNING id, log_date, weight_kg`, [req.user.id, b.logDate, b.weightKg]);
  res.status(201).json({ weight: camelize(rows[0]), ...(await afterChange(req.user.id)) });
});

router.delete('/weights/:id', async (req, res) => {
  const id = z.coerce.number().int().positive().parse(req.params.id);
  const count = (await query('SELECT count(*)::int AS n FROM weight_logs WHERE user_id = $1', [req.user.id])).rows[0].n;
  if (count <= 1) throw new AppError(409, 'LAST_WEIGHT', 'Nie można usunąć jedynego pomiaru wagi');
  const { rowCount } = await query('DELETE FROM weight_logs WHERE id = $1 AND user_id = $2', [id, req.user.id]);
  if (!rowCount) throw notFound('Nie znaleziono pomiaru');
  res.json(await afterChange(req.user.id));
});

export default router;
