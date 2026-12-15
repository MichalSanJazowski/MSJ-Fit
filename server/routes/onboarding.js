import { Router } from 'express';
import { z } from 'zod';
import { tx, query } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { recalcGoal, getLatestWeight } from '../services/goals.js';
import { todayIn } from '../lib/dates.js';
import { AppError } from '../lib/errors.js';
import { computePlan } from '../../shared/nutrition-calc.js';
import {
  activityLevel, birthDate, bodyType, genre, goalInput, heightCm, sex, timezone, weightKg,
} from './schemas.js';

const router = Router();
router.use(requireAuth);

const schema = z.object({
  sex, birthDate, heightCm, weightKg, bodyType, activityLevel,
  musicGenre: genre.nullable(),
  healthConsent: z.literal(true, 'Wymagana zgoda na przetwarzanie danych o zdrowiu'),
  timezone: timezone.default('Europe/Warsaw'),
}).and(goalInput);

router.put('/onboarding', async (req, res) => {
  const b = schema.parse(req.body);
  const today = todayIn(b.timezone);
  const plan = computePlan({ ...b, today });
  if (b.goalType === 'lose' && b.targetWeightKg >= b.weightKg) {
    throw new AppError(400, 'VALIDATION', 'Waga docelowa musi być niższa niż obecna', { targetWeightKg: 'Waga docelowa musi być niższa niż obecna' });
  }
  if (b.goalType === 'gain' && b.targetWeightKg <= b.weightKg) {
    throw new AppError(400, 'VALIDATION', 'Waga docelowa musi być wyższa niż obecna', { targetWeightKg: 'Waga docelowa musi być wyższa niż obecna' });
  }

  await tx(async (c) => {
    await c.query(
      `INSERT INTO profiles (user_id, sex, birth_date, height_cm, body_type, activity_level, music_genre, music_enabled, timezone)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (user_id) DO UPDATE SET sex=$2, birth_date=$3, height_cm=$4, body_type=$5, activity_level=$6,
         music_genre=$7, music_enabled=$8, timezone=$9, updated_at=now()`,
      [req.user.id, b.sex, b.birthDate, b.heightCm, b.bodyType, b.activityLevel, b.musicGenre, b.musicGenre !== null, b.timezone]);
    await c.query(
      `INSERT INTO weight_logs (user_id, log_date, weight_kg) VALUES ($1,$2,$3)
       ON CONFLICT (user_id, log_date) DO UPDATE SET weight_kg = EXCLUDED.weight_kg`,
      [req.user.id, today, b.weightKg]);
    await recalcGoal(c, req.user.id, today, {
      goalType: b.goalType, targetWeightKg: plan.targetWeightKg, paceKgWeek: plan.paceKgWeek,
    }, { explicit: true });
    await c.query(
      `UPDATE users SET health_consent_at = COALESCE(health_consent_at, now()), onboarding_step = 7 WHERE id = $1`,
      [req.user.id]);
  });
  const w = await getLatestWeight({ query }, req.user.id);
  res.json({ ok: true, plan, currentWeightKg: w.weight_kg });
});

export default router;
