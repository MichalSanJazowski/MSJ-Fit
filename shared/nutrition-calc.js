// Czyste funkcje do liczenia kalorii i makroskładników (SPEC §3).
// Bez zależności — używane i na backendzie, i na frontendzie.

export const KCAL_PER_KG_FAT = 7700;
export const MIN_KCAL = { female: 1200, male: 1500 };

export const ACTIVITY_FACTORS = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

export const PROTEIN_PER_KG = { slim: 1.8, average: 1.6, athletic: 2.0, heavy: 1.6 };

export const GOAL_TYPES = ['lose', 'maintain', 'gain'];
export const PACES = [0.25, 0.5, 0.75, 1.0];
export const MAX_GAIN_PACE = 0.5;
export const DEFAULT_PACE = { lose: 0.5, gain: 0.25, maintain: 0 };

/** Klucze składników odżywczych (nazwy pól w produktach i wpisach dziennika). */
export const NUTRIENT_KEYS = [
  'kcal', 'proteinG', 'carbsG', 'sugarsG', 'fatG', 'saturatedFatG', 'fiberG', 'saltG',
];

const round = (x, digits = 0) => {
  const m = 10 ** digits;
  return Math.round((x + Number.EPSILON) * m) / m;
};

/** Wiek w pełnych latach na dzień `today` (domyślnie dziś). Daty w formacie YYYY-MM-DD. */
export function ageFromBirthDate(birthDate, today = new Date()) {
  const [by, bm, bd] = String(birthDate).slice(0, 10).split('-').map(Number);
  let ty, tm, td;
  if (typeof today === 'string') {
    [ty, tm, td] = today.slice(0, 10).split('-').map(Number);
  } else {
    ty = today.getFullYear(); tm = today.getMonth() + 1; td = today.getDate();
  }
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) age -= 1;
  return age;
}

/** §3.1 Mifflin-St Jeor. */
export function calcBmr({ sex, weightKg, heightCm, age }) {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return base + (sex === 'male' ? 5 : -161);
}

/** §3.2 */
export function calcTdee(bmr, activityLevel) {
  const f = ACTIVITY_FACTORS[activityLevel];
  if (!f) throw new Error(`Nieznany poziom aktywności: ${activityLevel}`);
  return bmr * f;
}

/** Dzienna zmiana kalorii dla tempa kg/tydz. (0,5 → 550 kcal). */
export function dailyDeltaKcal(paceKgWeek) {
  return (paceKgWeek * KCAL_PER_KG_FAT) / 7;
}

/** Dodaje dni do daty YYYY-MM-DD (UTC, bez problemów ze zmianą czasu). */
export function addDays(dateStr, days) {
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/** Limity informacyjne wyliczane z celu kcal (§3.4). */
export function limitsFromKcal(kcalTarget) {
  return {
    fiberG: Math.round((14 * kcalTarget) / 1000),
    sugarMaxG: Math.round((0.1 * kcalTarget) / 4),
    saltMaxG: 5,
  };
}

/**
 * Pełny plan żywieniowy (§3.3 + §3.4).
 * @param {object} p
 * @param {'female'|'male'} p.sex
 * @param {string} p.birthDate  YYYY-MM-DD
 * @param {number} p.heightCm
 * @param {number} p.weightKg
 * @param {'slim'|'average'|'athletic'|'heavy'} p.bodyType
 * @param {string} p.activityLevel
 * @param {'lose'|'maintain'|'gain'} p.goalType
 * @param {number} [p.targetWeightKg]  domyślnie = weightKg
 * @param {number} [p.paceKgWeek]
 * @param {string} [p.today]  YYYY-MM-DD (do wieku i szacowanej daty)
 */
export function computePlan(p) {
  const today = p.today || new Date().toISOString().slice(0, 10);
  const goalType = p.goalType || 'maintain';
  const weightKg = Number(p.weightKg);
  const targetWeightKg = goalType === 'maintain' ? weightKg : Number(p.targetWeightKg ?? weightKg);
  let paceKgWeek = goalType === 'maintain' ? 0 : Number(p.paceKgWeek ?? DEFAULT_PACE[goalType]);
  if (goalType === 'gain') paceKgWeek = Math.min(paceKgWeek, MAX_GAIN_PACE);

  const age = ageFromBirthDate(p.birthDate, today);
  const bmr = calcBmr({ sex: p.sex, weightKg, heightCm: p.heightCm, age });
  const tdee = calcTdee(bmr, p.activityLevel);

  const delta = dailyDeltaKcal(paceKgWeek);
  let raw = goalType === 'lose' ? tdee - delta : goalType === 'gain' ? tdee + delta : tdee;
  let kcalTarget = Math.round(raw / 10) * 10;

  // Bezpieczne minimum kalorii.
  const minKcal = MIN_KCAL[p.sex] ?? MIN_KCAL.female;
  let limited = false;
  let effectivePace = paceKgWeek;
  if (goalType === 'lose' && kcalTarget < minKcal) {
    kcalTarget = minKcal;
    limited = true;
    effectivePace = Math.max(0, round(((tdee - minKcal) * 7) / KCAL_PER_KG_FAT, 2));
  }

  // Makro.
  const proteinBasisKg = p.bodyType === 'heavy' ? targetWeightKg : weightKg;
  const proteinG = Math.round((PROTEIN_PER_KG[p.bodyType] ?? 1.6) * proteinBasisKg);
  const fatG = Math.round(Math.max((0.27 * kcalTarget) / 9, 0.8 * weightKg));
  const carbsG = Math.max(0, Math.round((kcalTarget - proteinG * 4 - fatG * 9) / 4));
  const limits = limitsFromKcal(kcalTarget);

  // Szacowany czas do celu.
  const diffKg = Math.abs(targetWeightKg - weightKg);
  let weeks = 0;
  let etaDate = null;
  if (goalType !== 'maintain' && diffKg > 0) {
    if (effectivePace > 0) {
      weeks = diffKg / effectivePace;
      etaDate = addDays(today, Math.ceil(weeks * 7));
    } else {
      weeks = null;
    }
  }

  return {
    age,
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    goalType,
    targetWeightKg,
    paceKgWeek,
    effectivePace,
    limited,
    minKcal,
    kcalTarget,
    proteinG,
    carbsG,
    fatG,
    fiberG: limits.fiberG,
    sugarMaxG: limits.sugarMaxG,
    saltMaxG: limits.saltMaxG,
    weeks: weeks === null ? null : round(weeks, 1),
    etaDate,
    diffKg: round(diffKg, 1),
  };
}

/** Wartości odżywcze produktu (na 100 g) przeliczone na gramaturę. Wynik zaokrąglony do 0,1. */
export function scaleNutrients(per100, amountG) {
  const f = (Number(amountG) || 0) / 100;
  const out = {};
  for (const k of NUTRIENT_KEYS) {
    const v = per100[k];
    out[k] = v === null || v === undefined ? null : round(Number(v) * f, k === 'kcal' ? 1 : 2);
  }
  return out;
}

/** Sumuje wpisy (obiekty z NUTRIENT_KEYS). Pola nieznane (null) są pomijane. */
export function sumNutrients(entries) {
  const out = Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, 0]));
  for (const e of entries) {
    for (const k of NUTRIENT_KEYS) out[k] += Number(e[k]) || 0;
  }
  for (const k of NUTRIENT_KEYS) out[k] = round(out[k], k === 'kcal' ? 1 : 2);
  return out;
}

/** Walidacja wiarygodności: kcal ≈ 4B + 4W + 9T (±15%). Zwraca true, gdy wartości się zgadzają. */
export function macrosMatchKcal({ kcal, proteinG = 0, carbsG = 0, fatG = 0 }) {
  const calc = 4 * proteinG + 4 * carbsG + 9 * fatG;
  if (kcal === 0 && calc === 0) return true;
  const ref = Math.max(kcal, calc, 1);
  return Math.abs(kcal - calc) / ref <= 0.15 || Math.abs(kcal - calc) <= 10;
}

/** Walidacja sumy kontrolnej EAN-8 / UPC-A / EAN-13 (UPC-E rozwijany osobno). */
export function isValidEan(code) {
  if (!/^\d+$/.test(code)) return false;
  if (![8, 12, 13].includes(code.length)) return false;
  const digits = code.split('').map(Number);
  const check = digits.pop();
  // Od prawej (bez cyfry kontrolnej): wagi 3,1,3,1...
  let sum = 0;
  for (let i = digits.length - 1, w = 3; i >= 0; i--, w = w === 3 ? 1 : 3) sum += digits[i] * w;
  return (10 - (sum % 10)) % 10 === check;
}

export const MEALS = {
  breakfast: 'Śniadanie',
  second_breakfast: 'Drugie śniadanie',
  lunch: 'Obiad',
  tea: 'Podwieczorek',
  dinner: 'Kolacja',
  snacks: 'Przekąski',
};
/** Kolejność wyświetlania posiłków w ciągu dnia. */
export const MEAL_ORDER = ['breakfast', 'second_breakfast', 'lunch', 'tea', 'dinner', 'snacks'];
export const DEFAULT_MEALS = ['breakfast', 'lunch', 'dinner', 'snacks'];

/**
 * meal_config: tablica kluczy lub obiektów {key, name}. Zwraca [{key, name}] w kolejności dnia.
 */
export function normalizeMealConfig(config) {
  const list = Array.isArray(config) && config.length ? config : DEFAULT_MEALS;
  const byKey = new Map();
  for (const item of list) {
    const key = typeof item === 'string' ? item : item?.key;
    if (!MEALS[key]) continue;
    const name = typeof item === 'object' && item.name ? String(item.name).slice(0, 30) : MEALS[key];
    byKey.set(key, name);
  }
  return MEAL_ORDER.filter((k) => byKey.has(k)).map((key) => ({ key, name: byKey.get(key) }));
}
