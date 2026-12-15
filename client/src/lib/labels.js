// Polskie etykiety dla wartości z bazy.
export const SEX = { female: 'Kobieta', male: 'Mężczyzna' };
export const BODY = {
  slim: { label: 'Szczupła (ektomorfik)', short: 'szczupła' },
  average: { label: 'Zwykła', short: 'zwykła' },
  athletic: { label: 'Atletyczna (mezomorfik)', short: 'atletyczna' },
  heavy: { label: 'Masywna (endomorfik)', short: 'z nadwagą / masywna' },
};
export const ACTIVITY = {
  sedentary: { label: 'Siedzący tryb życia', desc: 'Praca siedząca, prawie bez ruchu' },
  light: { label: 'Lekka aktywność', desc: 'Lekki ruch, trening 1–3× w tygodniu' },
  moderate: { label: 'Umiarkowana aktywność', desc: 'Trening 3–5× w tygodniu' },
  active: { label: 'Wysoka aktywność', desc: 'Trening 6–7× w tygodniu lub praca fizyczna' },
  very_active: { label: 'Bardzo wysoka aktywność', desc: 'Ciężka praca fizyczna + trening' },
};
export const GOAL = {
  lose: { label: 'Schudnąć', emoji: '📉' },
  maintain: { label: 'Utrzymać wagę', emoji: '⚖️' },
  gain: { label: 'Przytyć', emoji: '📈' },
};
export const SOURCE_LABEL = { off: 'Open Food Facts', usda: 'USDA', user: 'Użytkownik', admin: 'MSJ Fit' };
export const DISCLAIMER = 'Wyliczenia są szacunkowe i nie zastępują porady lekarza ani dietetyka.';
