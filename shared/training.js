// Kalkulatory treningowe: tempo biegu, prognoza wyników, maksimum jednopowtórzeniowe (1RM), poziom siły, strefy tętna, talerze.
// Czyste funkcje — wspólne dla klienta i testów. Wyniki są szacunkowe.

// ——— Bieganie ———
export const RACES = [
  { key: '1k', label: '1 km', km: 1 },
  { key: '1mi', label: '1 mila', km: 1.609344 },
  { key: '3k', label: '3 km', km: 3 },
  { key: '5k', label: '5 km', km: 5 },
  { key: '10k', label: '10 km', km: 10 },
  { key: 'half', label: 'Półmaraton', km: 21.0975 },
  { key: 'full', label: 'Maraton', km: 42.195 },
];
export const KM_PER_MILE = 1.609344;

/** Tempo (s/km) z dystansu (km) i czasu (s). */
export const paceFromTime = (km, seconds) => (km > 0 && seconds > 0 ? seconds / km : null);
/** Czas (s) z dystansu (km) i tempa (s/km). */
export const timeFromPace = (km, paceSec) => (km > 0 && paceSec > 0 ? km * paceSec : null);
/** Dystans (km) z czasu (s) i tempa (s/km). */
export const distanceFromPace = (seconds, paceSec) => (seconds > 0 && paceSec > 0 ? seconds / paceSec : null);
/** Prędkość (km/h) z tempa (s/km). */
export const speedKmh = (paceSec) => (paceSec > 0 ? 3600 / paceSec : null);

/** Prognoza czasu na dystansie `km2` z wyniku `seconds` na `km1` (wzór Riegela, wykładnik 1,06). */
export function predictTime(km1, seconds, km2, exponent = 1.06) {
  if (!(km1 > 0) || !(seconds > 0) || !(km2 > 0)) return null;
  return seconds * (km2 / km1) ** exponent;
}

/** Formatuje sekundy jako „g:mm:ss” (od godziny) albo „m:ss”. */
export function formatDuration(totalSeconds) {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '—';
  const s = Math.round(totalSeconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}

/** Parsuje „g:mm:ss”, „mm:ss” lub samą liczbę minut („25,5”) na sekundy; null przy błędnym zapisie. */
export function parseDuration(text) {
  const t = String(text ?? '').trim().replace(',', '.');
  if (!t) return null;
  const parts = t.split(':');
  if (parts.length > 3 || parts.some((p) => p === '' || !/^\d+(\.\d+)?$/.test(p))) return null;
  const n = parts.map(Number);
  if (n.length === 1) return n[0] * 60;                    // same minuty
  if (n.length === 2) return n[0] * 60 + n[1];             // mm:ss
  return n[0] * 3600 + n[1] * 60 + n[2];                   // g:mm:ss
}

// ——— Siła ———
/** Wzory na 1RM: weight — ciężar, reps — liczba powtórzeń (1–15; dla 1 powtórzenia wynik = ciężar). */
export const ONE_RM_FORMULAS = {
  epley: { label: 'Epley', fn: (w, r) => w * (1 + r / 30) },
  brzycki: { label: 'Brzycki', fn: (w, r) => (w * 36) / (37 - r) },
  lander: { label: 'Lander', fn: (w, r) => (100 * w) / (101.3 - 2.67123 * r) },
  lombardi: { label: 'Lombardi', fn: (w, r) => w * r ** 0.1 },
  oconner: { label: 'O’Conner', fn: (w, r) => w * (1 + r / 40) },
  mayhew: { label: 'Mayhew', fn: (w, r) => (100 * w) / (52.2 + 41.9 * Math.exp(-0.055 * r)) },
};

/** Szacunek 1RM: średnia z wzorów. Zwraca { avg, byFormula } albo null przy błędnych danych (reps poza 1–15). */
export function estimateOneRm(weight, reps) {
  if (!(weight > 0) || !Number.isInteger(reps) || reps < 1 || reps > 15) return null;
  const byFormula = Object.fromEntries(Object.entries(ONE_RM_FORMULAS).map(([k, f]) => [k, reps === 1 ? weight : f.fn(weight, reps)]));
  const values = Object.values(byFormula);
  return { avg: values.reduce((a, b) => a + b, 0) / values.length, byFormula };
}

/** Zaokrągla ciężar do kroku obciążenia (domyślnie 2,5 kg = 2 × 1,25 kg talerza). */
export const roundToStep = (kg, step = 2.5) => Math.round(kg / step) * step;

/** Tabela procentów 1RM z typową liczbą powtórzeń. */
export const PERCENT_TABLE = [
  [100, 1], [95, 2], [90, 4], [85, 6], [80, 8], [75, 10], [70, 12], [65, 15], [60, 20], [50, null],
];
export function percentTable(oneRm, step = 2.5) {
  if (!(oneRm > 0)) return [];
  return PERCENT_TABLE.map(([pct, reps]) => ({ pct, reps, kg: roundToStep((oneRm * pct) / 100, step) }));
}

/**
 * Normy siły: 1RM jako wielokrotność masy ciała — progi wejścia w poziomy
 * [początkujący, nowicjusz, średnio zaawansowany, zaawansowany, elita].
 * Źródło: tabele „Bodyweight Ratio” z strengthlevel.com (duża baza wyników sportowców-amatorów z całego świata, głównie USA/UE;
 * dane z marca 2026). Zgodne z rzędem wielkości norm ExRx i danych z badań (sedentarni mężczyźni ≈ 0,7× mc w wyciskaniu,
 * rekreacyjnie trenujący ≈ 1,2–1,4×). To normy orientacyjne — nie diagnoza.
 */
export const STRENGTH_STANDARDS = {
  bench: { label: 'Wyciskanie leżąc', male: [0.5, 1.0, 1.25, 1.5, 2.0], female: [0.3, 0.5, 0.75, 1.1, 1.45] },
  squat: { label: 'Przysiad ze sztangą', male: [0.75, 1.25, 1.75, 2.25, 2.75], female: [0.5, 0.75, 1.25, 1.75, 2.25] },
  deadlift: { label: 'Martwy ciąg', male: [1.0, 1.5, 2.0, 2.5, 3.25], female: [0.75, 1.0, 1.5, 2.0, 2.5] },
  ohp: { label: 'Wyciskanie nad głowę (OHP)', male: [0.35, 0.55, 0.8, 1.05, 1.35], female: [0.2, 0.35, 0.5, 0.7, 0.95] },
};
export const STRENGTH_LEVELS = ['Początkujący', 'Nowicjusz', 'Średnio zaawansowany', 'Zaawansowany', 'Elita'];
export const STRENGTH_SHORT = ['Początk.', 'Nowicjusz', 'Średni', 'Zaawans.', 'Elita'];
/** Orientacyjny staż i miejsce wśród ćwiczących (wg definicji poziomów w strengthlevel.com). */
export const STRENGTH_HINTS = [
  'ćwiczysz ten ruch od ok. miesiąca — silniejszy niż ok. 5% ćwiczących',
  'ok. pół roku regularnych treningów — silniejszy niż ok. 20% ćwiczących',
  'ok. 2 lat regularnych treningów — silniejszy niż ok. połowa ćwiczących',
  '5+ lat progresji — silniejszy niż ok. 80% ćwiczących',
  'poziom zawodniczy — silniejszy niż ok. 95% ćwiczących',
];

/** Poziom siły: { ratio, level (0–5), label, hint, nextKg, nextLabel } — level 0 = poniżej progu „początkujący”. */
export function strengthLevel(lift, sex, oneRm, bodyKg) {
  const std = STRENGTH_STANDARDS[lift]?.[sex === 'female' ? 'female' : 'male'];
  if (!std || !(oneRm > 0) || !(bodyKg > 0)) return null;
  const ratio = oneRm / bodyKg;
  let level = 0;
  std.forEach((t, i) => { if (ratio >= t) level = i + 1; });
  return {
    ratio,
    level,
    label: level === 0 ? 'Start' : STRENGTH_LEVELS[level - 1],
    hint: level === 0 ? 'poniżej progu początkującego — najpierw opanuj technikę' : STRENGTH_HINTS[level - 1],
    nextKg: level < std.length ? Math.ceil(std[level] * bodyKg) : null,
    nextLabel: level < std.length ? STRENGTH_LEVELS[level] : null,
  };
}

/** Talerze po jednej stronie sztangi (od największego) dla ciężaru całkowitego; reszta, której nie da się złożyć, w `rest`. */
export function platesPerSide(totalKg, barKg = 20, plates = [25, 20, 15, 10, 5, 2.5, 1.25]) {
  if (!(totalKg >= barKg)) return null;
  let side = (totalKg - barKg) / 2;
  const out = [];
  for (const p of plates) {
    const n = Math.floor(side / p + 1e-9);
    if (n > 0) { out.push({ plate: p, count: n }); side -= n * p; }
  }
  return { plates: out, rest: Math.round(side * 100) / 100 * 2 };
}

// ——— Tętno ———
/** Szacunek HRmax wg wzoru Tanaki: 208 − 0,7 × wiek. */
export const maxHrTanaka = (age) => Math.round(208 - 0.7 * age);

export const HR_ZONES = [
  { n: 1, label: 'Regeneracja', from: 0.5, to: 0.6, hint: 'Bardzo łatwy ruch, rozgrzewka, schłodzenie' },
  { n: 2, label: 'Spokojne bieganie', from: 0.6, to: 0.7, hint: 'Można swobodnie rozmawiać; baza tlenowa' },
  { n: 3, label: 'Tempo tlenowe', from: 0.7, to: 0.8, hint: 'Krótkie zdania, komfortowo ciężko' },
  { n: 4, label: 'Próg', from: 0.8, to: 0.9, hint: 'Tempo na granicy; interwały progowe' },
  { n: 5, label: 'Maksimum', from: 0.9, to: 1.0, hint: 'Krótkie, bardzo ciężkie odcinki' },
];

/** Strefy tętna: z tętna rezerwy (Karvonen), gdy podano tętno spoczynkowe; inaczej jako % HRmax. */
export function hrZones(maxHr, restHr = null) {
  if (!(maxHr > 100)) return [];
  const useReserve = restHr > 30 && restHr < maxHr;
  return HR_ZONES.map((z) => ({
    ...z,
    lo: Math.round(useReserve ? restHr + (maxHr - restHr) * z.from : maxHr * z.from),
    hi: Math.round(useReserve ? restHr + (maxHr - restHr) * z.to : maxHr * z.to),
  }));
}
