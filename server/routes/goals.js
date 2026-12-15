import { Router } from 'express';
import { query, tx } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { getProfile, goalBundle, previewPlan, recalcGoal, getLatestWeight } from '../services/goals.js';
import { todayIn } from '../lib/dates.js';
import { AppError } from '../lib/errors.js';
import { goalInput } from './schemas.js';

const router = Router();
router.use(requireAuth);

async function ctx(userId) {
  const profile = await getProfile({ query }, userId);
  if (!profile) throw new AppError(409, 'ONBOARDING_REQUIRED', 'Najpierw dokończ onboarding');
  return { profile, today: todayIn(profile.timezone) };
}

async function checkDirection(userId, g) {
  const w = await getLatestWeight({ query }, userId);
  if (g.goalType === 'lose' && g.targetWeightKg >= w.weight_kg) {
    throw new AppError(400, 'VALIDATION', 'Waga docelowa musi być niższa niż obecna', { targetWeightKg: 'Waga docelowa musi być niższa niż obecna' });
  }
  if (g.goalType === 'gain' && g.targetWeightKg <= w.weight_kg) {
    throw new AppError(400, 'VALIDATION', 'Waga docelowa musi być wyższa niż obecna', { targetWeightKg: 'Waga docelowa musi być wyższa niż obecna' });
  }
}

router.get('/goals/current', async (req, res) => {
  const { today } = await ctx(req.user.id);
  res.json(await goalBundle({ query }, req.user.id, today));
});

router.post('/goals/preview', async (req, res) => {
  const g = goalInput.parse(req.body);
  const { today } = await ctx(req.user.id);
  await checkDirection(req.user.id, g);
  res.json({ plan: await previewPlan({ query }, req.user.id, today, g) });
});

router.post('/goals', async (req, res) => {
  const g = goalInput.parse(req.body);
  const { today } = await ctx(req.user.id);
  await checkDirection(req.user.id, g);
  await tx((c) => recalcGoal(c, req.user.id, today, g, { explicit: true }));
  res.status(201).json(await goalBundle({ query }, req.user.id, today));
});

export default router;
