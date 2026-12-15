// Wyszukiwanie „na żywo” w Open Food Facts (Search-a-licious). Gdy lokalna baza nie zna frazy (np. marka „melvit”),
// dociągamy produkty z OFF, zapisujemy je u siebie (cache dla wszystkich użytkowników) i dopiero wtedy odpowiadamy.
import { config } from '../config.js';
import { normalizeOffProduct } from './off-client.js';
import { upsertOffProducts } from './off-store.js';
import { isValidEan } from '../../shared/nutrition-calc.js';

export const OFF_SEARCH_FIELDS = 'code,product_name,product_name_pl,generic_name,generic_name_pl,brands,nutriments,serving_size,serving_quantity,quantity,categories_tags,image_front_small_url,image_front_url';
const SEARCH_URL = 'https://search.openfoodfacts.org/search';
const TTL_MS = 6 * 3600_000;
const seen = new Map();      // fraza → timestamp ostatniego zapytania do OFF
const inflight = new Map();  // fraza → Promise (deduplikacja równoległych zapytań)
let windowStart = 0;
let windowCount = 0;

function allowed() {
  const now = Date.now();
  if (now - windowStart > 60_000) { windowStart = now; windowCount = 0; }
  return ++windowCount <= 30; // własny bezpiecznik: max 30 zapytań/min do OFF
}

/** Szuka frazy w OFF i zapisuje wyniki do bazy. Zwraca liczbę zapisanych produktów (0 przy błędzie/limicie). */
export async function searchOffAndStore(db, term, { fetchImpl = fetch, limit = 40, page = 1, force = false } = {}) {
  if (!config.offLiveSearch && !force) return 0;
  const key = term.trim().toLowerCase();
  if (!force) {
    if (seen.has(key) && Date.now() - seen.get(key) < TTL_MS) return 0;
    if (inflight.has(key)) return inflight.get(key);
    if (!allowed()) return 0;
  }

  const job = (async () => {
    try {
      const url = new URL(SEARCH_URL);
      url.searchParams.set('q', key);
      url.searchParams.set('page_size', String(limit));
      if (page > 1) url.searchParams.set('page', String(page));
      url.searchParams.set('langs', 'pl,en');
      url.searchParams.set('fields', OFF_SEARCH_FIELDS);
      const res = await fetchImpl(url, {
        headers: { 'User-Agent': config.offUserAgent, Accept: 'application/json' },
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { hits = [] } = await res.json();
      const products = [];
      const codes = new Set();
      for (const h of hits) {
        const code = String(h.code || '').replace(/\D/g, '');
        if (!isValidEan(code) || codes.has(code)) continue;
        const p = normalizeOffProduct(code, h);
        if (p) { codes.add(code); products.push(p); }
      }
      await upsertOffProducts(db, products);
      if (!force) seen.set(key, Date.now());
      return products.length;
    } catch (err) {
      console.warn('[off-search]', key, err.message);
      return 0;
    } finally {
      if (!force) inflight.delete(key);
    }
  })();
  if (!force) inflight.set(key, job);
  return job;
}
