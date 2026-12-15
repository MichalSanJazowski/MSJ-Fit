import { Router } from 'express';
import { z } from 'zod';
import { query, tx } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { getGoalForDate } from '../services/goals.js';
import { AppError, notFound } from '../lib/errors.js';
import { entryDto, goalDto } from '../lib/mappers.js';
import { scaleNutrients, sumNutrients } from '../../shared/nutrition-calc.js';
import { dateStr, mealKey } from './schemas.js';

const router = Router();
router.use(requireAuth);

const nutrientNum = (max) => z.number().min(0).max(max);
const quick = z.object({
  name: z.string().trim().max(80).optional(),
  kcal: nutrientNum(20000),
  proteinG: nutrientNum(2000).optional(),
  carbsG: nutrientNum(2000).optional(),
  fatG: nutrientNum(2000).optional(),
});

export const addEntrySchema = z.object({
  clientId: z.string().uuid().optional(),
  entryDate: dateStr,
  meal: mealKey,
  productId: z.number().int().positive().optional(),
  amountG: z.number().positive('Gramatura musi być większa od 0').max(10000).optional(),
  quick: quick.optional(),
}).refine((b) => (b.productId && b.amountG) || b.quick, 'Podaj produkt z gramaturą albo szybkie kalorie');

const SELECT_ENTRY = `SELECT d.*, p.serving_g, p.serving_label, p.unit FROM diary_entries d
  LEFT JOIN products p ON p.id = d.product_id`;

/** Dodaje wpis ze snapshotem wartości odżywczych. Idempotentne po clientId. */
export async function createEntry(db, userId, b) {
  let row;
  if (b.productId) {
    const { rows } = await db.query(
      'SELECT * FROM products WHERE id = $1 AND (visibility = \'public\' OR created_by = $2)', [b.productId, userId]);
    const p = rows[0];
    if (!p) throw notFound('Nie znaleziono produktu');
    const s = scaleNutrients({
      kcal: p.kcal, proteinG: p.protein_g, carbsG: p.carbs_g, sugarsG: p.sugars_g, fatG: p.fat_g,
      saturatedFatG: p.saturated_fat_g, fiberG: p.fiber_g, saltG: p.salt_g,
    }, b.amountG);
    row = { name: p.name, brand: p.brand, amount: b.amountG, productId: p.id, s };
  } else {
    const q = b.quick;
    row = {
      name: q.name || 'Szybkie kalorie', brand: null, amount: null, productId: null,
      s: { kcal: q.kcal, proteinG: q.proteinG ?? 0, carbsG: q.carbsG ?? 0, sugarsG: null, fatG: q.fatG ?? 0,
        saturatedFatG: null, fiberG: null, saltG: null },
    };
  }
  const { rows } = await db.query(
    `INSERT INTO diary_entries (user_id, entry_date, meal, product_id, name, brand, amount_g, kcal, protein_g,
        carbs_g, sugars_g, fat_g, saturated_fat_g, fiber_g, salt_g, client_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
     ON CONFLICT (client_id) DO NOTHING RETURNING id`,
    [userId, b.entryDate, b.meal, row.productId, row.name, row.brand, row.amount, row.s.kcal, row.s.proteinG,
      row.s.carbsG, row.s.sugarsG, row.s.fatG, row.s.saturatedFatG, row.s.fiberG, row.s.saltG, b.clientId ?? null]);
  const id = rows[0]?.id ?? (await db.query(
    'SELECT id FROM diary_entries WHERE client_id = $1 AND user_id = $2', [b.clientId, userId])).rows[0]?.id;
  if (!id) throw new AppError(409, 'CONFLICT', 'Konflikt identyfikatora wpisu');
  return (await db.query(`${SELECT_ENTRY} WHERE d.id = $1`, [id])).rows[0];
}

/** Zmiana gramatury skaluje snapshot proporcjonalnie (historia nie zależy od późniejszych zmian produktu). */
export async function updateEntry(db, userId, id, b) {
  const { rows } = await db.query('SELECT * FROM diary_entries WHERE id = $1 AND user_id = $2', [id, userId]);
  const e = rows[0];
  if (!e) throw notFound('Nie znaleziono wpisu');
  const sets = {};
  if (b.meal) sets.meal = b.meal;
  if (b.entryDate) sets.entry_date = b.entryDate;
  if (b.amountG !== undefined) {
    if (e.amount_g === null) throw new AppError(400, 'VALIDATION', 'Ten wpis nie ma gramatury');
    const f = b.amountG / e.amount_g;
    sets.amount_g = b.amountG;
    for (const col of ['kcal', 'protein_g', 'carbs_g', 'sugars_g', 'fat_g', 'saturated_fat_g', 'fiber_g', 'salt_g']) {
      if (e[col] !== null) sets[col] = Math.round(e[col] * f * 100) / 100;
    }
    sets.kcal = Math.round(e.kcal * f * 10) / 10;
  }
  if (e.amount_g === null) {
    if (b.kcal !== undefined) sets.kcal = b.kcal;
    if (b.proteinG !== undefined) sets.protein_g = b.proteinG;
    if (b.carbsG !== undefined) sets.carbs_g = b.carbsG;
    if (b.fatG !== undefined) sets.fat_g = b.fatG;
    if (b.name) sets.name = b.name;
  }
  const cols = Object.keys(sets);
  if (cols.length) {
    await db.query(
      `UPDATE diary_entries SET ${cols.map((c, i) => `${c} = $${i + 3}`).join(', ')} WHERE id = $1 AND user_id = $2`,
      [id, userId, ...cols.map((c) => sets[c])]);
  }
  return (await db.query(`${SELECT_ENTRY} WHERE d.id = $1`, [id])).rows[0];
}

const updateSchema = z.object({
  meal: mealKey.optional(),
  entryDate: dateStr.optional(),
  amountG: z.number().positive().max(10000).optional(),
  kcal: nutrientNum(20000).optional(),
  proteinG: nutrientNum(2000).optional(),
  carbsG: nutrientNum(2000).optional(),
  fatG: nutrientNum(2000).optional(),
  name: z.string().trim().min(1).max(80).optional(),
});

function dayPayload(date, rows, goalRow) {
  const entries = rows.map(entryDto);
  const byMeal = {};
  for (const e of entries) (byMeal[e.meal] ||= []).push(e);
  return {
    date,
    entries,
    totals: sumNutrients(entries),
    byMeal: Object.fromEntries(Object.entries(byMeal).map(([k, list]) => [k, { ...sumNutrients(list), count: list.length }])),
    goal: goalDto(goalRow),
  };
}

router.get('/diary', async (req, res) => {
  const { date } = z.object({ date: dateStr }).parse(req.query);
  const { rows } = await query(
    `${SELECT_ENTRY} WHERE d.user_id = $1 AND d.entry_date = $2 ORDER BY d.position, d.id`, [req.user.id, date]);
  res.json(dayPayload(date, rows, await getGoalForDate({ query }, req.user.id, date)));
});

router.post('/diary', async (req, res) => {
  const b = addEntrySchema.parse(req.body);
  const entry = await createEntry({ query }, req.user.id, b);
  res.status(201).json({ entry: entryDto(entry) });
});

router.patch('/diary/:id', async (req, res) => {
  const id = z.coerce.number().int().positive().parse(req.params.id);
  const entry = await updateEntry({ query }, req.user.id, id, updateSchema.parse(req.body));
  res.json({ entry: entryDto(entry) });
});

router.delete('/diary/:id', async (req, res) => {
  const id = z.coerce.number().int().positive().parse(req.params.id);
  const { rowCount } = await query('DELETE FROM diary_entries WHERE id = $1 AND user_id = $2', [id, req.user.id]);
  if (!rowCount) throw notFound('Nie znaleziono wpisu');
  res.json({ ok: true });
});

router.post('/diary/copy', async (req, res) => {
  const b = z.object({
    fromDate: dateStr, toDate: dateStr,
    fromMeal: mealKey.optional(), toMeal: mealKey.optional(),
  }).parse(req.body);
  const { rowCount } = await query(
    `INSERT INTO diary_entries (user_id, entry_date, meal, product_id, name, brand, amount_g, kcal, protein_g, carbs_g,
        sugars_g, fat_g, saturated_fat_g, fiber_g, salt_g)
     SELECT user_id, $3::date, COALESCE($5::text, meal), product_id, name, brand, amount_g, kcal, protein_g, carbs_g,
        sugars_g, fat_g, saturated_fat_g, fiber_g, salt_g
       FROM diary_entries WHERE user_id = $1 AND entry_date = $2 AND ($4::text IS NULL OR meal = $4)
       ORDER BY position, id`,
    [req.user.id, b.fromDate, b.toDate, b.fromMeal ?? null, b.toMeal ?? null]);
  res.status(201).json({ copied: rowCount });
});

// Kolejka offline z klienta: tablica operacji; każda niezależnie (jedna zła nie blokuje reszty).
const idOnly = z.object({ id: z.number().int().positive() });

router.post('/diary/sync', async (req, res) => {
  const { ops } = z.object({ ops: z.array(z.record(z.string(), z.any())).max(200) }).parse(req.body);
  const results = [];
  for (const raw of ops) {
    const key = raw.clientId ?? raw.id ?? null;
    try {
      const { op, ...rest } = raw;
      if (op === 'add') {
        const e = await tx((c) => createEntry(c, req.user.id, addEntrySchema.parse(rest)));
        results.push({ key, ok: true, entry: entryDto(e) });
      } else if (op === 'update') {
        const { id, ...b } = idOnly.extend(updateSchema.shape).parse(rest);
        results.push({ key, ok: true, entry: entryDto(await updateEntry({ query }, req.user.id, id, b)) });
      } else if (op === 'delete') {
        const { id } = idOnly.parse(rest);
        await query('DELETE FROM diary_entries WHERE id = $1 AND user_id = $2', [id, req.user.id]);
        results.push({ key, ok: true });
      } else {
        results.push({ key, ok: false, error: 'Nieznana operacja' });
      }
    } catch (err) {
      results.push({ key, ok: false, error: err.message });
    }
  }
  res.json({ results });
});

export default router;
