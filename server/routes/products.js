import { Router } from 'express';
import { z } from 'zod';
import { query, tx } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError, conflict, notFound } from '../lib/errors.js';
import { productDto } from '../lib/mappers.js';
import { isValidEan, macrosMatchKcal } from '../../shared/nutrition-calc.js';
import { fetchOffProduct } from '../services/off-client.js';
import { searchOffAndStore } from '../services/off-search.js';

const router = Router();
router.use(requireAuth);

const VISIBLE = `(p.visibility = 'public' OR p.created_by = $USER)`;
const FAV = `EXISTS (SELECT 1 FROM favorites f WHERE f.user_id = $USER AND f.product_id = p.id) AS is_favorite`;
const withUser = (sql, n) => sql.replaceAll('$USER', `$${n}`);

const SEARCH_SQL = withUser(`SELECT p.*, ${FAV},
        word_similarity(f_unaccent($1::text), f_unaccent(p.search_text)) AS score
       FROM products p
      WHERE ${VISIBLE}
        AND (f_unaccent(p.search_text) LIKE f_unaccent($3::text) OR f_unaccent($1::text) <% f_unaccent(p.search_text))
      ORDER BY (f_unaccent(p.search_text) LIKE f_unaccent($1::text) || '%') DESC, p.verified DESC, score DESC, length(p.name)
      LIMIT $4`, 2);

router.get('/products/search', async (req, res) => {
  const q = z.object({
    q: z.string().trim().max(80).default(''),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }).parse(req.query);
  const term = q.q.toLowerCase();
  if (term.replace(/\s/g, '').length < 2) return res.json({ products: [] });
  const like = `%${term.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
  const params = [term, req.user.id, like, q.limit];

  let rows = (await query(SEARCH_SQL, params)).rows;
  // Lokalna baza nie zna frazy (np. mniej popularna marka) → dociągamy z Open Food Facts i zapisujemy u siebie.
  if (rows.length < 8 && term.replace(/\s/g, '').length >= 3 && await searchOffAndStore({ query }, term)) {
    rows = (await query(SEARCH_SQL, params)).rows;
  }
  // Literówki (np. przestawione litery) często nie przechodzą domyślnego progu 0,6 — przy małej liczbie
  // wyników powtarzamy zapytanie z luźniejszym progiem (tylko dla tej transakcji).
  if (rows.length < 5 && term.length >= 4) {
    const fuzzy = await tx(async (c) => {
      await c.query("SELECT set_config('pg_trgm.word_similarity_threshold', '0.4', true)");
      return (await c.query(SEARCH_SQL, params)).rows;
    });
    const seen = new Set(rows.map((r) => r.id));
    rows = [...rows, ...fuzzy.filter((r) => !seen.has(r.id))].slice(0, q.limit);
  }
  res.json({ products: rows.map(({ score, ...p }) => productDto(p)) }); // eslint-disable-line no-unused-vars
});

router.get('/products/recent', async (req, res) => {
  const { rows } = await query(
    withUser(`SELECT p.*, ${FAV}, r.last_amount_g
       FROM (SELECT product_id, max(created_at) AS last_at,
                    (array_agg(amount_g ORDER BY created_at DESC))[1] AS last_amount_g
               FROM diary_entries
              WHERE user_id = $USER AND product_id IS NOT NULL AND entry_date >= (now() - interval '30 days')::date
              GROUP BY product_id ORDER BY last_at DESC LIMIT 30) r
       JOIN products p ON p.id = r.product_id
      WHERE ${VISIBLE}
      ORDER BY r.last_at DESC`, 1),
    [req.user.id]);
  res.json({ products: rows.map(productDto) });
});

router.get('/products/mine', async (req, res) => {
  const { rows } = await query(
    withUser(`SELECT p.*, ${FAV} FROM products p WHERE p.created_by = $USER ORDER BY p.updated_at DESC LIMIT 100`, 1),
    [req.user.id]);
  res.json({ products: rows.map(productDto) });
});

async function findByBarcodes(userId, codes) {
  const { rows } = await query(
    withUser(`SELECT p.*, ${FAV} FROM products p WHERE p.barcode = ANY($2::text[]) AND ${VISIBLE} LIMIT 1`, 1),
    [userId, codes]);
  return rows[0];
}

router.get('/products/barcode/:code', async (req, res) => {
  const code = String(req.params.code).replace(/\D/g, '');
  if (!isValidEan(code)) throw new AppError(400, 'INVALID_BARCODE', 'Nieprawidłowy kod kreskowy (błędna suma kontrolna)');
  const ean13 = code.length === 12 ? `0${code}` : code;
  const candidates = [...new Set([code, ean13, ...(ean13.startsWith('0') && code.length === 13 ? [ean13.slice(1)] : [])])];

  let product = await findByBarcodes(req.user.id, candidates);
  if (!product) {
    let off = null;
    try {
      off = await fetchOffProduct(ean13);
    } catch (err) {
      console.warn('[off]', err.message);
      throw new AppError(503, 'UPSTREAM', 'Nie udało się sprawdzić Open Food Facts. Spróbuj ponownie lub dodaj produkt ręcznie.');
    }
    if (off) {
      await query(
        `INSERT INTO products (barcode, name, brand, kcal, protein_g, carbs_g, sugars_g, fat_g, saturated_fat_g, fiber_g,
            salt_g, unit, serving_g, serving_label, image_url, source, source_id, verified)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
         ON CONFLICT (barcode) DO NOTHING`,
        [off.barcode, off.name, off.brand, off.kcal, off.protein_g, off.carbs_g, off.sugars_g, off.fat_g,
          off.saturated_fat_g, off.fiber_g, off.salt_g, off.unit, off.serving_g, off.serving_label, off.image_url,
          off.source, off.source_id, off.verified]);
      product = await findByBarcodes(req.user.id, candidates);
    }
  }
  if (!product) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Nie znaleziono produktu o tym kodzie');
  res.json({ product: productDto(product) });
});

const per100 = (max) => z.number().min(0).max(max);
const createSchema = z.object({
  name: z.string().trim().min(1, 'Podaj nazwę').max(120),
  brand: z.string().trim().max(80).nullish(),
  barcode: z.string().trim().regex(/^\d{8,13}$/, 'Kod kreskowy: 8–13 cyfr').nullish(),
  kcal: per100(900),
  proteinG: per100(100).default(0),
  carbsG: per100(100).default(0),
  sugarsG: per100(100).nullish(),
  fatG: per100(100).default(0),
  saturatedFatG: per100(100).nullish(),
  fiberG: per100(100).nullish(),
  saltG: per100(100).nullish(),
  unit: z.enum(['g', 'ml']).default('g'),
  servingG: z.number().positive().max(5000).nullish(),
  servingLabel: z.string().trim().max(60).nullish(),
});

router.post('/products', async (req, res) => {
  const b = createSchema.parse(req.body);
  if (b.barcode && !isValidEan(b.barcode)) {
    throw new AppError(400, 'VALIDATION', 'Nieprawidłowy kod kreskowy', { barcode: 'Błędna suma kontrolna kodu' });
  }
  try {
    const { rows } = await query(
      `INSERT INTO products (barcode, name, brand, kcal, protein_g, carbs_g, sugars_g, fat_g, saturated_fat_g, fiber_g,
          salt_g, unit, serving_g, serving_label, source, verified, visibility, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'user',false,'private',$15) RETURNING *`,
      [b.barcode || null, b.name, b.brand || null, b.kcal, b.proteinG, b.carbsG, b.sugarsG ?? null, b.fatG,
        b.saturatedFatG ?? null, b.fiberG ?? null, b.saltG ?? null, b.unit, b.servingG ?? null,
        b.servingLabel || null, req.user.id]);
    const warnings = macrosMatchKcal(b) ? [] : ['MACROS_MISMATCH'];
    res.status(201).json({ product: productDto({ ...rows[0], is_favorite: false }), warnings });
  } catch (err) {
    if (err.code === '23505') throw conflict('Produkt z tym kodem kreskowym już istnieje', 'BARCODE_EXISTS');
    throw err;
  }
});

router.get('/products/:id', async (req, res) => {
  const id = z.coerce.number().int().positive().parse(req.params.id);
  const { rows } = await query(
    withUser(`SELECT p.*, ${FAV},
        (SELECT amount_g FROM diary_entries d WHERE d.user_id = $USER AND d.product_id = p.id AND d.amount_g IS NOT NULL
          ORDER BY d.created_at DESC LIMIT 1) AS last_amount_g
       FROM products p WHERE p.id = $2 AND ${VISIBLE}`, 1),
    [req.user.id, id]);
  if (!rows[0]) throw notFound('Nie znaleziono produktu');
  res.json({ product: productDto(rows[0]) });
});

router.post('/products/:id/report', async (req, res) => {
  const id = z.coerce.number().int().positive().parse(req.params.id);
  const { message } = z.object({ message: z.string().trim().min(3, 'Opisz problem').max(1000) }).parse(req.body);
  const { rowCount } = await query('SELECT 1 FROM products WHERE id = $1', [id]);
  if (!rowCount) throw notFound('Nie znaleziono produktu');
  await query('INSERT INTO product_reports (product_id, user_id, message) VALUES ($1,$2,$3)', [id, req.user.id, message]);
  res.status(201).json({ ok: true });
});

router.get('/favorites', async (req, res) => {
  const { rows } = await query(
    withUser(`SELECT p.*, true AS is_favorite FROM favorites f JOIN products p ON p.id = f.product_id
      WHERE f.user_id = $USER AND ${VISIBLE} ORDER BY p.name`, 1), [req.user.id]);
  res.json({ products: rows.map(productDto) });
});

router.post('/favorites', async (req, res) => {
  const { productId } = z.object({ productId: z.number().int().positive() }).parse(req.body);
  const { rows } = await query(withUser(`SELECT 1 FROM products p WHERE p.id = $2 AND ${VISIBLE}`, 1), [req.user.id, productId]);
  if (!rows[0]) throw notFound('Nie znaleziono produktu');
  await query('INSERT INTO favorites (user_id, product_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.user.id, productId]);
  res.status(201).json({ ok: true });
});

router.delete('/favorites/:productId', async (req, res) => {
  const id = z.coerce.number().int().positive().parse(req.params.productId);
  await query('DELETE FROM favorites WHERE user_id = $1 AND product_id = $2', [req.user.id, id]);
  res.json({ ok: true });
});

export default router;
