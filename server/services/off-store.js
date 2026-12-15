// Zapis produktów Open Food Facts do tabeli products (wspólne dla importów i wyszukiwania na żywo).
export const OFF_COLS = ['barcode', 'name', 'brand', 'kcal', 'protein_g', 'carbs_g', 'sugars_g', 'fat_g', 'saturated_fat_g',
  'fiber_g', 'salt_g', 'unit', 'serving_g', 'serving_label', 'image_url', 'source', 'source_id', 'verified'];

const BAD_VALUE_CODES = ['22003', '22P02', '22001'];
const isBadValue = (e) => BAD_VALUE_CODES.includes(e?.code) || /overflow|out of range|invalid input/i.test(e?.message || '');

async function upsertBatch(db, batch) {
  const values = [];
  const params = [];
  for (const p of batch) {
    values.push(`(${OFF_COLS.map((c) => { params.push(p[c]); return `$${params.length}`; }).join(',')})`);
  }
  const { rowCount } = await db.query(
    `INSERT INTO products (${OFF_COLS.join(',')}) VALUES ${values.join(',')}
     ON CONFLICT (barcode) DO UPDATE SET name = EXCLUDED.name, brand = EXCLUDED.brand, kcal = EXCLUDED.kcal,
       protein_g = EXCLUDED.protein_g, carbs_g = EXCLUDED.carbs_g, sugars_g = EXCLUDED.sugars_g, fat_g = EXCLUDED.fat_g,
       saturated_fat_g = EXCLUDED.saturated_fat_g, fiber_g = EXCLUDED.fiber_g, salt_g = EXCLUDED.salt_g, unit = EXCLUDED.unit,
       serving_g = EXCLUDED.serving_g, serving_label = EXCLUDED.serving_label, image_url = EXCLUDED.image_url,
       verified = EXCLUDED.verified, updated_at = now()
     WHERE products.source = 'off'`, params);
  return rowCount;
}

/**
 * Upsert paczki produktów (znormalizowanych przez normalizeOffProduct). `db` — pool/klient z metodą query().
 * Jeden produkt z absurdalną wartością (np. przepełnione pole liczbowe) nie psuje całej paczki: wtedy zapisujemy pojedynczo
 * i pomijamy tylko wadliwe rekordy.
 */
export async function upsertOffProducts(db, batch) {
  if (!batch.length) return 0;
  try {
    return await upsertBatch(db, batch);
  } catch (err) {
    if (!isBadValue(err)) throw err;
    let n = 0;
    for (const p of batch) {
      try { n += await upsertBatch(db, [p]); } catch (e) { if (!isBadValue(e)) throw e; }
    }
    return n;
  }
}
