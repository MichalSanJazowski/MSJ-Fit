import { config } from '../config.js';

const num = (v) => {
  const n = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : v;
  return Number.isFinite(n) ? n : null;
};

// brands: string "A, B" (API v2 / zrzut) albo tablica z prefiksami języka "xx:Melvit" (Search-a-licious)
const brandOf = (b) => {
  const first = Array.isArray(b) ? b[0] : String(b || '').split(',')[0];
  return String(first || '').replace(/^[a-z]{2}:/i, '').trim().slice(0, 100) || null;
};

/** Zamienia odpowiedź OFF na pola tabeli products. Zwraca null, jeśli brak kalorii/nazwy. */
export function normalizeOffProduct(code, p) {
  if (!p) return null;
  const n = p.nutriments || {};
  let kcal = num(n['energy-kcal_100g']);
  if (kcal === null) {
    const kj = num(n['energy_100g']);
    if (kj !== null) kcal = Math.round((kj / 4.184) * 10) / 10;
  }
  const name = (p.product_name_pl || p.product_name || p.generic_name_pl || p.generic_name || '').trim();
  if (kcal === null || !name) return null;

  const protein = num(n.proteins_100g);
  const carbs = num(n.carbohydrates_100g);
  const fat = num(n.fat_100g);
  const complete = protein !== null && carbs !== null && fat !== null;
  const unit = /^(l|ml)$/i.test((p.quantity || '').replace(/[\d.,\s]/g, '')) || /liquid|beverage|drink|napoj/i.test(Array.isArray(p.categories_tags) ? p.categories_tags.join(' ') : p.categories || '') ? 'ml' : 'g';
  const serving = num(p.serving_quantity);
  return {
    barcode: String(code),
    name: name.slice(0, 200),
    brand: brandOf(p.brands),
    kcal: Math.min(kcal, 9999),
    protein_g: protein ?? 0,
    carbs_g: carbs ?? 0,
    sugars_g: num(n.sugars_100g),
    fat_g: fat ?? 0,
    saturated_fat_g: num(n['saturated-fat_100g']),
    fiber_g: num(n.fiber_100g),
    salt_g: num(n.salt_100g),
    unit,
    serving_g: serving && serving > 0 && serving < 5000 ? serving : null,
    serving_label: p.serving_size ? String(p.serving_size).slice(0, 60) : null,
    image_url: p.image_front_small_url || p.image_front_url || p.image_url || null,
    source: 'off',
    source_id: String(code),
    verified: complete,
  };
}

/** Pobiera produkt z Open Food Facts API v2 (limit: 100 zapytań/min — używamy tylko dla nieznanych kodów). */
export async function fetchOffProduct(code) {
  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json` +
    '?fields=product_name,product_name_pl,generic_name,generic_name_pl,brands,nutriments,serving_size,serving_quantity,quantity,categories,image_front_small_url,image_front_url,image_url';
  const res = await fetch(url, {
    headers: { 'User-Agent': config.offUserAgent, Accept: 'application/json' },
    signal: AbortSignal.timeout(6000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Open Food Facts: HTTP ${res.status}`);
  const data = await res.json();
  if (data.status !== 1 || !data.product) return null;
  return normalizeOffProduct(code, data.product);
}
