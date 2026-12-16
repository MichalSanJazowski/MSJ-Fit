// Treść komunikatów czytanych lektorem. Czyste funkcje (bez przeglądarki) — używa ich klient (odczyt) oraz tools/generate-voice.js
// (lista wszystkich zdań do nagrania). Komunikat to ciąg ZDAŃ ze skończonego zbioru (allSentences), dzięki czemu
// każde zdanie może mieć gotowe nagranie studyjne (AI), a brakujące czyta głos przeglądarki.
import { catalog, LEVEL_TITLES } from './achievements.js';
import { ALL_PRAISE_TO_MAN, ALL_PRAISE_TO_WOMAN } from './praise.js';

/** Polska odmiana: plural(1,'gwiazdkę','gwiazdki','gwiazdek'). */
export function plural(n, one, few, many) {
  const a = Math.abs(n), m10 = a % 10, m100 = a % 100;
  if (a === 1) return one;
  if (m10 >= 2 && m10 <= 4 && !(m100 >= 12 && m100 <= 14)) return few;
  return many;
}

/** Dzieli tekst na zdania (po . ! ? …). Ten sam podział stosuje klient i generator nagrań. */
export const splitSentences = (t) => String(t ?? '').split(/(?<=[.!?…])\s+/).filter(Boolean);

const clean = (s) => String(s ?? '').replace(/[⭐✋🎉]/gu, '').replace(/\s+/g, ' ').trim();
const MAX_NAMED = 3, MAX_MORE = 30, MAX_STARS = 40, MAX_LEVEL = 30;

// Liczby słowami z poprawną odmianą (lektor czytałby cyfry w złym rodzaju: „dwa gwiazdki” zamiast „dwie gwiazdki”).
const ONES = ['', 'jeden', 'dwa', 'trzy', 'cztery', 'pięć', 'sześć', 'siedem', 'osiem', 'dziewięć', 'dziesięć', 'jedenaście', 'dwanaście', 'trzynaście', 'czternaście', 'piętnaście', 'szesnaście', 'siedemnaście', 'osiemnaście', 'dziewiętnaście'];
const TENS = ['', '', 'dwadzieścia', 'trzydzieści', 'czterdzieści'];
/** Liczebnik główny 1–49 w rodzaju żeńskim (1 → „jedna/jedną”, 2 → „dwie”); od 21 końcówka „-jeden” zostaje męska. */
export function numberWords(n, { fem = true, accusative = false } = {}) {
  const unit = n % 10;
  const w = (u) => (fem && u === 1 && n < 20 ? (accusative ? 'jedną' : 'jedna') : fem && u === 2 ? 'dwie' : ONES[u]);
  if (n < 20) return w(n);
  return [TENS[Math.floor(n / 10)], unit ? w(unit) : ''].filter(Boolean).join(' ');
}
const ORDINALS = ['', 'pierwszy', 'drugi', 'trzeci', 'czwarty', 'piąty', 'szósty', 'siódmy', 'ósmy', 'dziewiąty', 'dziesiąty', 'jedenasty', 'dwunasty', 'trzynasty', 'czternasty', 'piętnasty', 'szesnasty', 'siedemnasty', 'osiemnasty', 'dziewiętnasty', 'dwudziesty'];
/** Liczebnik porządkowy (męski) 1–30: „czwarty”, „dwudziesty pierwszy”, „trzydziesty”. */
export const ordinalWords = (n) => (n <= 20 ? ORDINALS[n] : n === 30 ? 'trzydziesty' : `dwudziesty ${ORDINALS[n - 20]}`);

const STARS = (n) => `Zdobywasz ${numberWords(n, { accusative: true })} ${plural(n, 'gwiazdkę', 'gwiazdki', 'gwiazdek')}.`;
const MORE = (n) => `I jeszcze ${numberWords(n)} ${plural(n, 'odznaka', 'odznaki', 'odznak')}.`;
const LEVEL_UP = (level, title) => `Awans! Masz teraz poziom ${ordinalWords(level)}, ${title}.`;
export const levelTitle = (level) => [...LEVEL_TITLES].reverse().find(([l]) => level >= l)[1];

/** Nazwa odznaki do wypowiedzenia — zmienne tytuły (np. „Bieg — Walentynki”) sprowadzamy do stałych, żeby dało się je nagrać. */
export const badgeSpoken = (a) => (String(a.key || '').startsWith('special:') ? 'Ruch w szczególny dzień' : clean(a.title));
const BADGE = (name) => `Nowa odznaka: ${name}.`;

/**
 * @param {{unseen: Array<{key?:string, title:string, special?:string, stars:number}>, level?: {level:number, title:string}}} data
 * @returns {string[]} zdania do odczytania
 */
export function celebrationSentences(data, levelUp = false) {
  const out = [];
  const proud = data.unseen.filter((a) => a.special === 'proud');
  const badges = data.unseen.filter((a) => a.special !== 'proud');
  // „Piona od Michała” jest tylko na ekranie i w gwiazdkach — nie czytamy jej na głos (użytkownika to irytowało).
  badges.slice(0, MAX_NAMED).forEach((b) => out.push(BADGE(badgeSpoken(b))));
  const more = badges.length - MAX_NAMED;
  if (more > 0) out.push(more <= MAX_MORE ? MORE(more) : 'I jeszcze wiele innych.');
  const stars = data.unseen.reduce((s, a) => s + (a.stars || 0), 0);
  if (stars > 0) out.push(stars <= MAX_STARS ? STARS(stars) : 'Zdobywasz mnóstwo gwiazdek.');
  if (levelUp && data.level) out.push(LEVEL_UP(data.level.level, clean(data.level.title)));
  return out;
}
export const celebrationText = (data, levelUp = false) => celebrationSentences(data, levelUp).join(' ');

/** Zdanie po włączeniu powiadomień w ustawieniach. */
export const VOICE_ON_TEXT = 'Powiadomienia dźwiękowe włączone.';

/**
 * Wszystkie zdania, jakie lektor danej płci może wypowiedzieć. Kobieta czyta komplementy dla mężczyzn i odwrotnie.
 * @param {'female'|'male'} gender płeć lektora
 */
export function allSentences(gender) {
  const set = new Set();
  const add = (t) => splitSentences(t).forEach((s) => set.add(s));
  add(VOICE_ON_TEXT);
  (gender === 'female' ? ALL_PRAISE_TO_MAN : ALL_PRAISE_TO_WOMAN).forEach(add);
  const names = new Set([...catalog().map((c) => c.title), 'Rekord dystansu', 'Rekord tempa', 'Najdłuższy trening', 'Ruch w szczególny dzień']);
  names.forEach((n) => set.add(BADGE(n)));
  for (let n = 1; n <= MAX_MORE; n += 1) set.add(MORE(n));
  set.add('I jeszcze wiele innych.');
  for (let n = 1; n <= MAX_STARS; n += 1) set.add(STARS(n));
  set.add('Zdobywasz mnóstwo gwiazdek.');
  for (let l = 2; l <= MAX_LEVEL; l += 1) set.add(LEVEL_UP(l, levelTitle(l)));
  return [...set];
}
