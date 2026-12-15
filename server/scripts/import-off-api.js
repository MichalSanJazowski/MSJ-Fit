// Hurtowy import produktów z Open Food Facts przez API (bez pobierania kilkugigabajtowego zrzutu).
//
//   npm run import:off-api                        # wszystkie produkty z Polski (~40 tys., ok. 40 min)
//   npm run import:off-api -- --country germany --max-pages 50
//   opcje: --country poland   --delay 6500 (ms między stronami; OFF zaleca ≤10 zapytań/min dla wyszukiwania)
//          --max-pages N      --restart (ignoruj zapamiętany postęp)
//
// Postęp jest zapisywany w data/off-dump/api-progress-<kraj>.json, więc przerwany import (Ctrl+C) można wznowić.
// Dane Open Food Facts: licencja ODbL (baza pochodna musi pozostać otwarta, z atrybucją).
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.DB_IDLE_MS ||= '1500'; // zwalniaj połączenie między stronami (lokalny PGlite ma tylko jedno)
const { pool } = await import('../db/pool.js');
const { normalizeOffProduct } = await import('../services/off-client.js');
const { upsertOffProducts } = await import('../services/off-store.js');
const { isValidEan } = await import('../../shared/nutrition-calc.js');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return def;
  const next = args[i + 1];
  return next === undefined || next.startsWith('--') ? true : next;
};
const country = String(opt('country', 'poland'));
const delay = Number(opt('delay', 6500));
const maxPages = Number(opt('max-pages', Infinity));
const UA = process.env.OFF_USER_AGENT || 'MSJFit/0.1';
const FIELDS = 'code,product_name,product_name_pl,generic_name,generic_name_pl,brands,nutriments,serving_size,serving_quantity,quantity,categories,image_front_small_url,image_front_url';
const PAGE_SIZE = 100;

const progressFile = path.join(root, 'data', 'off-dump', `api-progress-${country}.json`);
await mkdir(path.dirname(progressFile), { recursive: true });
let page = 1;
if (!opt('restart', false)) {
  try { page = JSON.parse(await readFile(progressFile, 'utf8')).nextPage || 1; } catch { /* pierwszy start */ }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchPage(p) {
  const url = `https://world.openfoodfacts.org/api/v2/search?countries_tags_en=${encodeURIComponent(country)}` +
    `&page_size=${PAGE_SIZE}&page=${p}&fields=${FIELDS}`;
  for (let attempt = 1; attempt <= 10; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(45_000) });
      if (res.ok) return await res.json();
      if (![401, 403, 408, 425, 429].includes(res.status) && res.status < 500) throw new Error(`HTTP ${res.status}`); // OFF chwilowo odrzuca nadmiar ruchu (503/401)
      console.warn(`  strona ${p}: HTTP ${res.status}, próba ${attempt}/10`);
    } catch (err) {
      if (/^HTTP 4/.test(err.message)) throw err;
      console.warn(`  strona ${p}: ${err.message}, próba ${attempt}/10`);
    }
    await sleep(Math.min(120_000, 3_000 * 2 ** (attempt - 1)));
  }
  throw new Error(`Nie udało się pobrać strony ${p}`);
}

let stop = false;
process.on('SIGINT', () => { stop = true; console.log('\nKończę po bieżącej stronie…'); });

console.log(`Import z Open Food Facts: kraj=${country}, start od strony ${page} (postęp: ${path.relative(root, progressFile)})`);
let total = 0;
let pages = 0;
while (!stop && pages < maxPages) {
  const data = await fetchPage(page);
  const items = data.products || [];
  if (!items.length) { console.log('Brak kolejnych stron — import zakończony.'); await writeFile(progressFile, JSON.stringify({ nextPage: page, done: true })); break; }
  const byCode = new Map();
  for (const raw of items) {
    const code = String(raw.code || '').replace(/\D/g, '');
    if (!isValidEan(code)) continue;
    const p = normalizeOffProduct(code, raw);
    if (p) byCode.set(code, p);
  }
  for (let attempt = 1; ; attempt++) { // baza dev (PGlite) bywa chwilowo zajęta przez API — ponawiamy
    try { total += await upsertOffProducts(pool, [...byCode.values()]); break; } catch (err) {
      if (attempt >= 10) throw err;
      console.warn(`  zapis do bazy: ${err.message}, próba ${attempt}/10`);
      await sleep(5000);
    }
  }
  pages++;
  page++;
  await writeFile(progressFile, JSON.stringify({ nextPage: page, updated: new Date().toISOString() }));
  const all = Math.ceil((data.count || 0) / PAGE_SIZE);
  console.log(`strona ${page - 1}/${all || '?'}: +${byCode.size} produktów (zapisano łącznie ${total})`);
  if (items.length < PAGE_SIZE) { await writeFile(progressFile, JSON.stringify({ nextPage: page, done: true })); console.log('To była ostatnia strona.'); break; }
  await sleep(delay);
}
const { rows } = await pool.query(
  "SELECT pg_size_pretty(pg_database_size(current_database())) AS size, (SELECT count(*) FROM products WHERE source = 'off') AS off");
console.log(`Gotowe. Produktów OFF w bazie: ${rows[0].off}, rozmiar bazy: ${rows[0].size}.`);
await pool.end();
