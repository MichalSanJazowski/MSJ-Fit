export { addDays } from '../../shared/nutrition-calc.js';

/** Dzisiejsza data lokalna (YYYY-MM-DD) w strefie czasowej użytkownika. */
export function todayIn(timeZone = 'Europe/Warsaw', now = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export function isValidTimeZone(tz) {
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Poniedziałek tygodnia, w którym leży data (tydzień zaczyna się w poniedziałek). */
export function weekStart(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = (dt.getUTCDay() + 6) % 7; // pon = 0
  dt.setUTCDate(dt.getUTCDate() - dow);
  return dt.toISOString().slice(0, 10);
}

export function monthRange(dateStr) {
  const [y, m] = dateStr.split('-').map(Number);
  const from = new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 10);
  const to = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return { from, to };
}

export function eachDay(from, to) {
  const out = [];
  const [y, m, d] = from.split('-').map(Number);
  let dt = new Date(Date.UTC(y, m - 1, d));
  const end = new Date(`${to}T00:00:00Z`);
  while (dt <= end) {
    out.push(dt.toISOString().slice(0, 10));
    dt = new Date(dt.getTime() + 86_400_000);
  }
  return out;
}
