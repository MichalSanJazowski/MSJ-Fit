// Import produktów z oficjalnego zrzutu Open Food Facts (dane: ODbL).
//
//   npm run import:off -- --download                 pobiera zrzut do data/off-dump/ i importuje
//   npm run import:off -- --file data/off-dump/openfoodfacts-products.jsonl.gz
//   opcje: --countries en:poland,en:germany   --since 1700000000 (tylko last_modified_t > …)   --limit 100000
//
// Zapisujemy tylko kolumny tabeli `products` (bez surowego JSON-a) — limit 1 GB na Neonie (§19.2).
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, stat } from 'node:fs/promises';
import { createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../db/pool.js';
import { normalizeOffProduct } from '../services/off-client.js';
import { upsertOffProducts } from '../services/off-store.js';
import { isValidEan } from '../../shared/nutrition-calc.js';

const DUMP_URL = 'https://static.openfoodfacts.org/data/openfoodfacts-products.jsonl.gz';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return def;
  const next = args[i + 1];
  return next === undefined || next.startsWith('--') ? true : next;
};
const countries = String(opt('countries', 'en:poland')).split(',').map((s) => s.trim());
const since = Number(opt('since', 0));
const limit = Number(opt('limit', Infinity));
let file = opt('file', null);

if (opt('download', false)) {
  const dir = path.join(root, 'data', 'off-dump');
  await mkdir(dir, { recursive: true });
  file = path.join(dir, 'openfoodfacts-products.jsonl.gz');
  console.log(`Pobieram ${DUMP_URL} → ${file} (kilka GB, to potrwa)…`);
  const res = await fetch(DUMP_URL, { headers: { 'User-Agent': process.env.OFF_USER_AGENT || 'MSJFit/0.1' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(file));
}
if (!file || file === true) {
  console.error('Podaj --file <plik.jsonl.gz> albo --download');
  process.exit(1);
}
file = path.resolve(file);
await stat(file);

const flush = (batch) => upsertOffProducts(pool, batch);

console.log(`Import z ${file}\nKraje: ${countries.join(', ')}${since ? `, zmienione po ${since}` : ''}`);
const rl = createInterface({ input: createReadStream(file).pipe(createGunzip()), crlfDelay: Infinity });
let seen = 0;
let kept = 0;
let written = 0;
let batch = [];
const seenCodes = new Set();
for await (const line of rl) {
  if (!line) continue;
  seen++;
  if (seen % 500_000 === 0) console.log(`  przejrzano ${seen}, wybrano ${kept}, zapisano ${written}`);
  let p;
  try { p = JSON.parse(line); } catch { continue; }
  if (!p.countries_tags?.some((c) => countries.includes(c))) continue;
  if (since && !(p.last_modified_t > since)) continue;
  const code = String(p.code || '').replace(/\D/g, '');
  if (!isValidEan(code) || seenCodes.has(code)) continue;
  const prod = normalizeOffProduct(code, p);
  if (!prod) continue;
  seenCodes.add(code);
  batch.push(prod);
  kept++;
  if (batch.length >= 500) { written += await flush(batch); batch = []; }
  if (kept >= limit) break;
}
written += await flush(batch);
console.log(`Gotowe. Przejrzano ${seen} rekordów, wybrano ${kept}, zapisano/zaktualizowano ${written}.`);
const { rows } = await pool.query(
  'SELECT pg_size_pretty(pg_database_size(current_database())) AS size, (SELECT count(*) FROM products) AS products');
console.log(`Rozmiar bazy: ${rows[0].size} (produktów: ${rows[0].products}). Cel: produkty + indeksy < 600 MB.`);
console.log('Pamiętaj: dane Open Food Facts są na licencji ODbL — baza pochodna musi pozostać otwarta.');
await pool.end();
