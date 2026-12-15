import { addDays } from '@shared/nutrition-calc.js';
export { addDays };

let tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Warsaw';
export const setTimeZone = (z) => { if (z) tz = z; };
export const getTimeZone = () => tz;

/** Dzisiejsza data lokalna (YYYY-MM-DD) w strefie użytkownika. */
export function todayStr() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

export function weekStart(s) {
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - ((dt.getUTCDay() + 6) % 7));
  return dt.toISOString().slice(0, 10);
}

export const addMonths = (s, k) => {
  const [y, m] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + k, 1)).toISOString().slice(0, 10);
};

export function relativeDayLabel(s) {
  const t = todayStr();
  if (s === t) return 'Dziś';
  if (s === addDays(t, -1)) return 'Wczoraj';
  if (s === addDays(t, 1)) return 'Jutro';
  return null;
}

/** Domyślny posiłek wg pory dnia (z uwzględnieniem włączonych posiłków). */
export function mealForNow(enabledKeys) {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hour12: false }).format(new Date()));
  const want = h < 10 ? 'breakfast' : h < 15 ? 'lunch' : h < 18 ? 'snacks' : 'dinner';
  return enabledKeys.includes(want) ? want : enabledKeys[0];
}
