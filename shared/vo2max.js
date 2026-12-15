// Ocena VO₂max (ml/kg/min) względem wieku i płci.
// Źródło progów: tabele „VO2 Max. Standard Ratings” z instrukcji urządzeń Garmin — dane Cooper Institute®
// (przedruk za zgodą), percentyle: Wybitny 95, Doskonały 80, Dobry 60, Przeciętny 40, Słaby 0–40.
// Wartość równa progowi trafia do wyższej kategorii (tabela Garmina podaje „Słaby: < próg Przeciętnego”).
// Tabele obejmują wiek 20–79 lat; poza tym zakresem nie oceniamy (zwracamy null).

export const VO2_CATEGORIES = [
  { key: 'poor', label: 'Słaby' },
  { key: 'fair', label: 'Przeciętny' },
  { key: 'good', label: 'Dobry' },
  { key: 'excellent', label: 'Doskonały' },
  { key: 'superior', label: 'Wybitny' },
];

/** Dolne progi kategorii [Przeciętny, Dobry, Doskonały, Wybitny] dla pasm wieku 20–29, 30–39, … 70–79. */
const THRESHOLDS = {
  male: [
    [41.7, 45.4, 51.1, 55.4],
    [40.5, 44.0, 48.3, 54.0],
    [38.5, 42.4, 46.4, 52.5],
    [35.6, 39.2, 43.4, 48.9],
    [32.3, 35.5, 39.5, 45.7],
    [29.4, 32.3, 36.7, 42.1],
  ],
  female: [
    [36.1, 39.5, 43.9, 49.6],
    [34.4, 37.8, 42.4, 47.4],
    [33.0, 36.3, 39.7, 45.3],
    [30.1, 33.0, 36.7, 41.1],
    [27.5, 30.0, 33.0, 37.8],
    [25.9, 28.1, 30.9, 36.7],
  ],
};

/** Wiek w pełnych latach na dany dzień (YYYY-MM-DD). */
export function ageOn(birthDate, date) {
  const b = String(birthDate || '').slice(0, 10).split('-').map(Number);
  const d = String(date || '').slice(0, 10).split('-').map(Number);
  if (b.length !== 3 || d.length !== 3 || b.some(Number.isNaN) || d.some(Number.isNaN)) return null;
  let age = d[0] - b[0];
  if (d[1] < b[1] || (d[1] === b[1] && d[2] < b[2])) age -= 1;
  return age;
}

/**
 * @param {number} value VO₂max w ml/kg/min
 * @param {number} age   wiek w latach
 * @param {'male'|'female'} sex
 * @returns {null | { key, label, index, thresholds, band, pos }}  pos: 0–1 — położenie na skali 5 równych segmentów
 */
export function vo2Rating(value, age, sex) {
  const rows = THRESHOLDS[sex];
  if (!rows || !Number.isFinite(value) || !Number.isFinite(age) || age < 20 || age > 79) return null;
  const bandIdx = Math.floor((age - 20) / 10);
  const t = rows[bandIdx];
  let index = 0;
  for (let i = 0; i < t.length; i++) if (value >= t[i]) index = i + 1;
  // Skala: 5 równych segmentów; wewnątrz segmentu pozycja liniowa. Skrajne segmenty mają umowną szerokość 10 jednostek.
  const edges = [t[0] - 10, ...t, t[3] + 10];
  const lo = edges[index];
  const hi = edges[index + 1];
  const within = Math.min(1, Math.max(0, (value - lo) / (hi - lo)));
  const band = `${20 + bandIdx * 10}–${29 + bandIdx * 10}`;
  return { ...VO2_CATEGORIES[index], index, thresholds: t, band, pos: (index + within) / 5 };
}
