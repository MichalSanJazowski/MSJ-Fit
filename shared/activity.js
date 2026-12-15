// Aktywność fizyczna: typy, szacowanie spalonych kalorii (MET) i mapowanie typów z Garmin Connect.
// Czyste funkcje — używane przez serwer i klienta (podgląd kalorii w formularzu).

/** met — przybliżony ekwiwalent metaboliczny (Compendium of Physical Activities), dla średniej intensywności. */
export const ACTIVITY_TYPES = [
  { key: 'walking', label: 'Spacer / marsz', met: 3.5, icon: '🚶' },
  { key: 'running', label: 'Bieganie', met: 9.8, icon: '🏃' },
  { key: 'cycling', label: 'Rower', met: 7.5, icon: '🚴' },
  { key: 'swimming', label: 'Pływanie', met: 7.0, icon: '🏊' },
  { key: 'strength', label: 'Trening siłowy', met: 5.0, icon: '🏋️' },
  { key: 'cardio', label: 'Cardio / fitness', met: 6.5, icon: '🤸' },
  { key: 'hiking', label: 'Wędrówka', met: 6.0, icon: '🥾' },
  { key: 'yoga', label: 'Joga / rozciąganie', met: 2.8, icon: '🧘' },
  { key: 'other', label: 'Inna aktywność', met: 4.5, icon: '⚡' },
];
export const ACTIVITY_KEYS = ACTIVITY_TYPES.map((t) => t.key);
export const activityType = (key) => ACTIVITY_TYPES.find((t) => t.key === key) ?? ACTIVITY_TYPES.at(-1);

/** kcal ≈ MET × masa ciała (kg) × czas (h). Zwraca liczbę całkowitą. */
export function estimateKcal({ type, minutes, weightKg = 70 }) {
  if (!(minutes > 0)) return 0;
  return Math.round(activityType(type).met * weightKg * (minutes / 60));
}

const GARMIN_MAP = [
  [/run|treadmill/, 'running'], [/walk/, 'walking'], [/hik|mountaineer/, 'hiking'],
  [/cycl|bik|spin/, 'cycling'], [/swim/, 'swimming'], [/strength|weight|resistance/, 'strength'],
  [/yoga|pilates|stretch|breath/, 'yoga'], [/cardio|hiit|elliptical|stair|aerobic|row|fitness/, 'cardio'],
];
/** typeKey z Garmin Connect (np. „trail_running”) → nasz klucz. */
export function mapGarminType(typeKey) {
  const k = String(typeKey || '').toLowerCase();
  for (const [re, key] of GARMIN_MAP) if (re.test(k)) return key;
  return 'other';
}

export const STEP_GOAL = 10000;

/** Tempo (bieg/marsz/wędrówka: min/km) lub prędkość (reszta: km/h) z prędkości średniej w m/s. */
export function paceLabel(type, speedMs) {
  if (!(speedMs > 0.2)) return null;
  if (['running', 'walking', 'hiking'].includes(type)) {
    const secPerKm = 1000 / speedMs;
    const m = Math.floor(secPerKm / 60);
    const s = Math.round(secPerKm % 60);
    return `${s === 60 ? m + 1 : m}:${String(s === 60 ? 0 : s).padStart(2, '0')} /km`;
  }
  return `${(speedMs * 3.6).toFixed(1).replace('.', ',')} km/h`;
}
