import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { getProfile } from '../services/goals.js';
import { addDays, eachDay, monthRange, todayIn, weekStart } from '../lib/dates.js';
import { camelize } from '../lib/mappers.js';
import { NUTRIENT_KEYS } from '../../shared/nutrition-calc.js';
import { dateStr } from './schemas.js';

const router = Router();
router.use(requireAuth);

const round1 = (x) => Math.round(x * 10) / 10;

router.get('/stats', async (req, res) => {
  const q = z.object({ range: z.enum(['day', 'week', 'month']).default('week'), date: dateStr.optional() }).parse(req.query);
  const profile = await getProfile({ query }, req.user.id);
  const date = q.date ?? todayIn(profile?.timezone);

  let from = date;
  let to = date;
  if (q.range === 'week') { from = weekStart(date); to = addDays(from, 6); }
  if (q.range === 'month') ({ from, to } = monthRange(date));

  const [daily, meals, goals] = await Promise.all([
    query(
      `SELECT entry_date, count(*)::int AS entries, sum(kcal) AS kcal, sum(protein_g) AS protein_g, sum(carbs_g) AS carbs_g,
              sum(sugars_g) AS sugars_g, sum(fat_g) AS fat_g, sum(saturated_fat_g) AS saturated_fat_g,
              sum(fiber_g) AS fiber_g, sum(salt_g) AS salt_g
         FROM diary_entries WHERE user_id = $1 AND entry_date BETWEEN $2 AND $3 GROUP BY entry_date`,
      [req.user.id, from, to]),
    query(
      `SELECT meal, sum(kcal) AS kcal, sum(protein_g) AS protein_g, sum(carbs_g) AS carbs_g, sum(fat_g) AS fat_g
         FROM diary_entries WHERE user_id = $1 AND entry_date BETWEEN $2 AND $3 GROUP BY meal`,
      [req.user.id, from, to]),
    query('SELECT * FROM goals WHERE user_id = $1 ORDER BY valid_from ASC, id ASC', [req.user.id]),
  ]);

  const goalFor = (d) => {
    let g = null;
    for (const row of goals.rows) { if (row.valid_from <= d) g = row; else break; }
    return g || goals.rows[0] || null;
  };
  const byDate = new Map(daily.rows.map((r) => [r.entry_date, camelize(r)]));

  const days = eachDay(from, to).map((d) => {
    const r = byDate.get(d);
    const g = goalFor(d);
    const out = { date: d, entries: r?.entries ?? 0 };
    for (const k of NUTRIENT_KEYS) out[k] = r ? round1(r[k] ?? 0) : 0;
    out.goal = g ? { kcalTarget: g.kcal_target, proteinG: g.protein_g, carbsG: g.carbs_g, fatG: g.fat_g, fiberG: g.fiber_g } : null;
    return out;
  });

  const logged = days.filter((d) => d.entries > 0);
  const n = logged.length || 1;
  const avg = {};
  for (const k of NUTRIENT_KEYS) avg[k] = round1(logged.reduce((s, d) => s + d[k], 0) / n);
  const kcalFromMacros = avg.proteinG * 4 + avg.carbsG * 4 + avg.fatG * 9;
  const pct = (x) => (kcalFromMacros ? Math.round((x / kcalFromMacros) * 100) : 0);
  const lastGoal = goalFor(to);
  const goalKcalMacros = lastGoal ? lastGoal.protein_g * 4 + lastGoal.carbs_g * 4 + lastGoal.fat_g * 9 : 0;
  const gpct = (x) => (goalKcalMacros ? Math.round((x / goalKcalMacros) * 100) : 0);

  const body = {
    range: q.range, date, from, to, days,
    summary: {
      loggedDays: logged.length,
      avg,
      daysOnTarget: logged.filter((d) => d.goal && d.kcal <= d.goal.kcalTarget * 1.05).length,
      macroPct: { proteinG: pct(avg.proteinG * 4), carbsG: pct(avg.carbsG * 4), fatG: pct(avg.fatG * 9) },
      goalMacroPct: lastGoal
        ? { proteinG: gpct(lastGoal.protein_g * 4), carbsG: gpct(lastGoal.carbs_g * 4), fatG: gpct(lastGoal.fat_g * 9) }
        : null,
    },
    byMeal: Object.fromEntries(meals.rows.map((r) => [r.meal, {
      kcal: round1(r.kcal), proteinG: round1(r.protein_g), carbsG: round1(r.carbs_g), fatG: round1(r.fat_g),
    }])),
    goal: lastGoal ? camelize({ ...lastGoal, user_id: undefined, created_at: undefined }) : null,
  };

  if (q.range === 'month') {
    const [top, heavy, weights] = await Promise.all([
      query(
        `SELECT max(name) AS name, max(brand) AS brand, count(*)::int AS count, sum(kcal) AS kcal
           FROM diary_entries WHERE user_id = $1 AND entry_date BETWEEN $2 AND $3
          GROUP BY COALESCE(product_id::text, name) ORDER BY count DESC, kcal DESC LIMIT 10`,
        [req.user.id, from, to]),
      query(
        `SELECT max(name) AS name, max(brand) AS brand, count(*)::int AS count, sum(kcal) AS kcal
           FROM diary_entries WHERE user_id = $1 AND entry_date BETWEEN $2 AND $3
          GROUP BY COALESCE(product_id::text, name) ORDER BY kcal DESC LIMIT 10`,
        [req.user.id, from, to]),
      query('SELECT log_date, weight_kg FROM weight_logs WHERE user_id = $1 AND log_date BETWEEN $2 AND $3 ORDER BY log_date',
        [req.user.id, from, to]),
    ]);
    body.topProducts = top.rows.map((r) => ({ ...camelize(r), kcal: round1(r.kcal) }));
    body.topCalories = heavy.rows.map((r) => ({ ...camelize(r), kcal: round1(r.kcal) }));
    body.weights = weights.rows.map(camelize);
  }
  res.json(body);
});

export default router;
