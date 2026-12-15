// Import produktów podstawowych (USDA, polskie nazwy): `npm run import:basic` (z DATABASE_URL).
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../data/basic-foods.pl.json');

const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Wstawia/aktualizuje produkty podstawowe. `db` — cokolwiek z metodą query(sql, params). Zwraca liczbę pozycji. */
export async function importBasicFoods(db) {
  const data = JSON.parse(await readFile(file, 'utf8'));
  const col = Object.fromEntries(data.columns.map((c, i) => [c, i]));
  let n = 0;
  for (const row of data.items) {
    const v = (k) => row[col[k]] ?? null;
    await db.query(
      `INSERT INTO products (name, kcal, protein_g, carbs_g, sugars_g, fat_g, saturated_fat_g, fiber_g, unit, serving_g,
          serving_label, source, source_id, verified, visibility)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'usda',$12,true,'public')
       ON CONFLICT (source, source_id) WHERE source_id IS NOT NULL DO UPDATE SET
         name = EXCLUDED.name, kcal = EXCLUDED.kcal, protein_g = EXCLUDED.protein_g, carbs_g = EXCLUDED.carbs_g,
         sugars_g = EXCLUDED.sugars_g, fat_g = EXCLUDED.fat_g, saturated_fat_g = EXCLUDED.saturated_fat_g,
         fiber_g = EXCLUDED.fiber_g, unit = EXCLUDED.unit, serving_g = EXCLUDED.serving_g,
         serving_label = EXCLUDED.serving_label, updated_at = now()`,
      [v('name'), v('kcal'), v('proteinG') ?? 0, v('carbsG') ?? 0, v('sugarsG'), v('fatG') ?? 0, v('saturatedFatG'),
        v('fiberG'), v('unit') || 'g', v('servingG'), v('servingLabel'), `basic:${slug(v('name'))}`]);
    n++;
  }
  return n;
}

// Uruchomienie z linii poleceń
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { pool } = await import('../db/pool.js');
  try {
    const n = await importBasicFoods(pool);
    console.log(`Zaimportowano/zaktualizowano produktów podstawowych: ${n}`);
    const { rows } = await pool.query('SELECT pg_size_pretty(pg_database_size(current_database())) AS size');
    console.log(`Rozmiar bazy: ${rows[0].size}`);
  } finally {
    await pool.end();
  }
}
