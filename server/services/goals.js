import { computePlan } from '../../shared/nutrition-calc.js';
import { camelize } from '../lib/mappers.js';

export async function getProfile(db, userId) {
  return (await db.query('SELECT * FROM profiles WHERE user_id = $1', [userId])).rows[0] || null;
}

export async function getLatestWeight(db, userId) {
  const { rows } = await db.query(
    'SELECT weight_kg, log_date FROM weight_logs WHERE user_id = $1 ORDER BY log_date DESC LIMIT 1', [userId]);
  return rows[0] || null;
}

/** Cel obowiązujący w danym dniu; dla dni sprzed pierwszego celu — najstarszy cel. */
export async function getGoalForDate(db, userId, date) {
  const { rows } = await db.query(
    `SELECT * FROM goals WHERE user_id = $1 AND valid_from <= $2
      ORDER BY valid_from DESC, id DESC LIMIT 1`, [userId, date]);
  if (rows[0]) return rows[0];
  return (await db.query(
    'SELECT * FROM goals WHERE user_id = $1 ORDER BY valid_from ASC, id ASC LIMIT 1', [userId])).rows[0] || null;
}

function planFor(profile, weightKg, goalLike, today, { manualMacros = true } = {}) {
  const plan = computePlan({
    sex: profile.sex,
    birthDate: profile.birth_date,
    heightCm: profile.height_cm,
    weightKg,
    bodyType: profile.body_type,
    activityLevel: profile.activity_level,
    goalType: goalLike.goalType,
    targetWeightKg: goalLike.targetWeightKg,
    paceKgWeek: goalLike.paceKgWeek,
    today,
  });
  // makro ustawione ręcznie przez użytkownika zastępują wyliczone (kalorie zostają z planu)
  const m = manualMacros ? profile.macro_override : null;
  if (m) return { ...plan, proteinG: m.proteinG, carbsG: m.carbsG, fatG: m.fatG, macroManual: true, autoMacros: { proteinG: plan.proteinG, carbsG: plan.carbsG, fatG: plan.fatG } };
  return { ...plan, macroManual: false };
}

/** Podgląd wyliczeń bez zapisu. */
export async function previewPlan(db, userId, today, overrides = {}) {
  const profile = await getProfile(db, userId);
  const w = await getLatestWeight(db, userId);
  const cur = await getGoalForDate(db, userId, today);
  const goalLike = {
    goalType: overrides.goalType ?? cur?.goal_type ?? 'maintain',
    targetWeightKg: overrides.targetWeightKg ?? cur?.target_weight_kg,
    paceKgWeek: overrides.paceKgWeek ?? cur?.pace_kg_week,
  };
  return planFor(profile, overrides.weightKg ?? w.weight_kg, goalLike, today, { manualMacros: false });
}

const same = (g, plan) =>
  g &&
  g.goal_type === plan.goalType &&
  Number(g.target_weight_kg) === Number(plan.targetWeightKg) &&
  Number(g.pace_kg_week) === Number(plan.paceKgWeek) &&
  g.kcal_target === plan.kcalTarget &&
  g.protein_g === plan.proteinG && g.carbs_g === plan.carbsG && g.fat_g === plan.fatG &&
  g.fiber_g === plan.fiberG;

/**
 * Przelicza cel (§3.6). Nowy wiersz w `goals` powstaje tylko, gdy coś się zmieniło
 * (waga, cel, tempo, aktywność, sylwetka, wiek…). `explicit` = użytkownik świadomie zmienia cel
 * (wtedy waga startowa = obecna waga).
 */
export async function recalcGoal(db, userId, today, overrides = {}, { explicit = false } = {}) {
  const profile = await getProfile(db, userId);
  const w = await getLatestWeight(db, userId);
  if (!profile || !w) return { goal: null, plan: null, changed: false };
  const cur = await getGoalForDate(db, userId, today);
  const goalLike = {
    goalType: overrides.goalType ?? cur?.goal_type ?? 'maintain',
    targetWeightKg: overrides.targetWeightKg ?? cur?.target_weight_kg ?? w.weight_kg,
    paceKgWeek: overrides.paceKgWeek ?? cur?.pace_kg_week ?? 0,
  };
  const plan = planFor(profile, w.weight_kg, goalLike, today);
  if (!explicit && same(cur, plan)) return { goal: cur, plan, changed: false };
  if (explicit && same(cur, plan) && cur.valid_from === today) return { goal: cur, plan, changed: false };

  const startWeight = explicit || !cur ? w.weight_kg : cur.start_weight_kg;
  await db.query('DELETE FROM goals WHERE user_id = $1 AND valid_from = $2', [userId, today]);
  const { rows } = await db.query(
    `INSERT INTO goals (user_id, valid_from, goal_type, start_weight_kg, target_weight_kg, pace_kg_week,
        kcal_target, protein_g, carbs_g, fat_g, fiber_g, bmr, tdee)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
    [userId, today, plan.goalType, startWeight, plan.targetWeightKg, plan.paceKgWeek,
      plan.kcalTarget, plan.proteinG, plan.carbsG, plan.fatG, plan.fiberG, plan.bmr, plan.tdee]);
  return { goal: rows[0], plan, changed: true };
}

/** Cel + bieżąca waga + plan (data, ograniczenia) — wspólna odpowiedź dla /me i /goals. */
export async function goalBundle(db, userId, today) {
  const profile = await getProfile(db, userId);
  const w = await getLatestWeight(db, userId);
  const goal = await getGoalForDate(db, userId, today);
  if (!profile || !goal || !w) return null;
  const plan = planFor(profile, w.weight_kg, {
    goalType: goal.goal_type, targetWeightKg: goal.target_weight_kg, paceKgWeek: goal.pace_kg_week,
  }, today);
  const total = goal.target_weight_kg - goal.start_weight_kg;
  const done = w.weight_kg - goal.start_weight_kg;
  const progress = goal.goal_type === 'maintain' || total === 0 ? null : Math.max(0, Math.min(1, done / total));
  const reached = goal.goal_type === 'lose' ? w.weight_kg <= goal.target_weight_kg
    : goal.goal_type === 'gain' ? w.weight_kg >= goal.target_weight_kg : false;
  return {
    goal: camelize({ ...goal, user_id: undefined, created_at: undefined }),
    plan,
    currentWeightKg: w.weight_kg,
    currentWeightDate: w.log_date,
    progress,
    reached,
  };
}
