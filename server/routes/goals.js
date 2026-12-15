import { Router } from 'express';
import { query, tx } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { getProfile, goalBundle, previewPlan, recalcGoal, getLatestWeight } from '../services/goals.js';
import { todayIn } from '../lib/dates.js';
import { AppError } from '../lib/errors.js';
import { z } from 'zod';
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
  // nowy cel = nowe kalorie, więc wracamy do automatycznych makro
  await tx(async (c) => {
    await c.query('UPDATE profiles SET macro_override = NULL WHERE user_id = $1', [req.user.id]);
    return recalcGoal(c, req.user.id, today, g, { explicit: true });
  });
  res.status(201).json(await goalBundle({ query }, req.user.id, today));
});

const macroInput = z.object({
  proteinG: z.number().int('Białko: podaj liczbę całkowitą').min(0).max(600, 'Białko: maksymalnie 600 g'),
  carbsG: z.number().int('Węglowodany: podaj liczbę całkowitą').min(0).max(1500, 'Węglowodany: maksymalnie 1500 g'),
  fatG: z.number().int('Tłuszcz: podaj liczbę całkowitą').min(0).max(500, 'Tłuszcz: maksymalnie 500 g'),
}).superRefine((m, ctx) => {
  const kcal = 4 * m.proteinG + 4 * m.carbsG + 9 * m.fatG;
  if (kcal < 600) ctx.addIssue({ code: 'custom', path: ['proteinG'], message: 'Makro dają mniej niż 600 kcal — to zbyt mało.' });
});

/** Ręczne ustawienie dziennych makro (g). Kalorie celu zostają bez zmian. */
router.put('/goals/macros', async (req, res) => {
  const m = macroInput.parse(req.body);
  const { today } = await ctx(req.user.id);
  await tx(async (c) => {
    await c.query('UPDATE profiles SET macro_override = $2, updated_at = now() WHERE user_id = $1', [req.user.id, JSON.stringify(m)]);
    return recalcGoal(c, req.user.id, today);
  });
  res.json(await goalBundle({ query }, req.user.id, today));
});

/** Powrót do makro liczonych automatycznie. */
router.delete('/goals/macros', async (req, res) => {
  const { today } = await ctx(req.user.id);
  await tx(async (c) => {
    await c.query('UPDATE profiles SET macro_override = NULL, updated_at = now() WHERE user_id = $1', [req.user.id]);
    return recalcGoal(c, req.user.id, today);
  });
  res.json(await goalBundle({ query }, req.user.id, today));
});

export default router;
