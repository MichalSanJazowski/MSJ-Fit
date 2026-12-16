// System motywów: paleta (charakter kolorystyczny) × tryb (jasny / ciemny). Jedno źródło prawdy:
//  • tools/build-themes.js generuje z tego client/src/styles/themes.css,
//  • klient używa PALETTES do pokazania podglądów w oknie „Wygląd”,
//  • testy pilnują kontrastu WCAG (tekst, tekst pomocniczy, akcent) i zgodności wygenerowanego CSS.
//
// Tokeny palety i trybu: bg (tło strony), card, card2 (wgłębienia/pola), border, text, muted (tekst pomocniczy),
// accent (kolor marki: przyciski, paski), accentFg (akcent jako kolor TEKSTU/ikon na powierzchniach; domyślnie = accent),
// accent2 (drugi kolor: logo, podglądy, akcenty dodatkowe), accentText (tekst na akcencie).
// Opcjonalnie per paleta/tryb: protein/carbs/fat/ok/danger (nadpisują kolory danych) — palety „drewniane” mają własne, ziemiste barwy makro.
// Palety mają też group ('wood' | 'color') i texture (true → słoje drewna na ramie aplikacji i delikatne ziarno papieru).

export const MODES = ['dark', 'light'];
export const DEFAULT_PALETTE = 'walnut';

/** Kolory wspólne dla wszystkich palet danego trybu (makroskładniki, statusy, cień). */
export const MODE_TOKENS = {
  dark: { protein: '#3DD6C6', carbs: '#FFB547', fat: '#FF6B8B', ok: '#4ADE80', danger: '#F87171', shadow: '0 8px 30px rgba(0, 0, 0, 0.45)', scheme: 'dark' },
  light: { protein: '#0B8576', carbs: '#A85F00', fat: '#CC2F63', ok: '#17803F', danger: '#C62828', shadow: '0 8px 30px rgba(20, 22, 27, 0.14)', scheme: 'light' },
};

export const PALETTES = [
  {
    id: 'walnut', group: 'wood', texture: true, name: 'Orzech', mood: 'Ciemne drewno i mosiądz',
    dark: { bg: '#16110D', card: '#1F1812', card2: '#2A2118', border: '#3A2E22', text: '#F1E8DA', muted: '#AE9F8B', accent: '#C9973F', accentFg: '#DDB25E', accent2: '#8F6B3A', accentText: '#1B1208', protein: '#8DBFA6', carbs: '#E3A64A', fat: '#D9776A', ok: '#9CC77A', danger: '#E58A7B' },
    light: { bg: '#ECE4D5', card: '#F6F1E7', card2: '#E4DAC7', border: '#D2C5AE', text: '#2A2018', muted: '#6A5A47', accent: '#8A5A1C', accent2: '#5E6B3A', accentText: '#FFF8EA', protein: '#2F7A63', carbs: '#9A5E0A', fat: '#B3402F', ok: '#3F7A2A', danger: '#B3372A' },
  },
  {
    id: 'pine', group: 'wood', texture: true, name: 'Bór', mood: 'Głęboka zieleń i mech',
    dark: { bg: '#0E1713', card: '#15211B', card2: '#1C2B23', border: '#2A3C32', text: '#E8EFE3', muted: '#94A99B', accent: '#A3C26B', accent2: '#5E8F72', accentText: '#0E1A0D', protein: '#7FC4A8', carbs: '#E0B04F', fat: '#E08A7A', ok: '#A3C26B', danger: '#E58A7B' },
    light: { bg: '#E3E9DD', card: '#F2F5EE', card2: '#D9E2D3', border: '#C4D1BC', text: '#17241B', muted: '#4F6556', accent: '#2F6B3E', accent2: '#7A8B2E', accentText: '#F4FAF0', protein: '#1F7A63', carbs: '#946008', fat: '#B2402F', ok: '#2F6B3E', danger: '#B3372A' },
  },
  {
    id: 'oak', group: 'wood', texture: true, name: 'Dąb', mood: 'Miodowe drewno i glina',
    dark: { bg: '#1A1411', card: '#241B16', card2: '#2F241D', border: '#433328', text: '#F4E9DF', muted: '#B3A092', accent: '#D98A5F', accent2: '#B5683F', accentText: '#200E05', protein: '#86BBA2', carbs: '#E6AE55', fat: '#E07B6B', ok: '#A0C47E', danger: '#EA8D7E' },
    light: { bg: '#EFE5D0', card: '#FAF4E6', card2: '#E8DCC2', border: '#D8C8A8', text: '#2B1D14', muted: '#6E5645', accent: '#A9461D', accent2: '#7B5A2E', accentText: '#FFF6EC', protein: '#2F7A63', carbs: '#9A5E0A', fat: '#B3402F', ok: '#437A2A', danger: '#B3372A' },
  },
  {
    id: 'birch', group: 'wood', texture: true, name: 'Brzoza', mood: 'Jasne drewno i szałwia',
    dark: { bg: '#121413', card: '#1A1D1C', card2: '#232726', border: '#343A38', text: '#EDEFEA', muted: '#9BA39E', accent: '#BCD2A8', accent2: '#8FA58C', accentText: '#121A10', protein: '#8CC4B0', carbs: '#E2B25C', fat: '#E0897C', ok: '#BCD2A8', danger: '#E58A7B' },
    light: { bg: '#E8EAE5', card: '#F5F6F2', card2: '#DDE0D9', border: '#C9CEC5', text: '#1B201C', muted: '#565F58', accent: '#3F5B3B', accent2: '#6B7F5E', accentText: '#F5F8F2', protein: '#22765F', carbs: '#946008', fat: '#B2402F', ok: '#3F5B3B', danger: '#B3372A' },
  },
  {
    id: 'violet', group: 'color', name: 'Fiolet', mood: 'Klasyczny i energetyczny',
    dark: { bg: '#0F1115', card: '#181B22', card2: '#1F232C', border: '#2A2E39', text: '#F2F4F7', muted: '#9AA3B2', accent: '#7456F8', accentFg: '#A18CFF', accent2: '#5380FF', accentText: '#FFFFFF' },
    light: { bg: '#E8EAF4', card: '#F5F6FB', card2: '#DFE2EF', border: '#CDD1E4', text: '#14161B', muted: '#545E73', accent: '#6240EE', accent2: '#3F6FE8', accentText: '#FFFFFF' },
  },
  {
    id: 'ocean', group: 'color', name: 'Ocean', mood: 'Chłodny, spokojny, skupiony',
    dark: { bg: '#0A141C', card: '#111F2A', card2: '#172A38', border: '#233A4A', text: '#EAF4FA', muted: '#8FA9BA', accent: '#38BDF8', accent2: '#2DD4BF', accentText: '#04121C' },
    light: { bg: '#E3EEF3', card: '#F3F8FA', card2: '#D9E8EF', border: '#C2D8E3', text: '#0B1A24', muted: '#4A6376', accent: '#0A729F', accent2: '#0C8F86', accentText: '#FFFFFF' },
  },
  {
    id: 'forest', group: 'color', name: 'Szmaragd', mood: 'Naturalny, zdrowy, kojący',
    dark: { bg: '#0C1411', card: '#121D18', card2: '#182620', border: '#26392F', text: '#EBF5EF', muted: '#8FAA9B', accent: '#34D399', accent2: '#A3E635', accentText: '#04140D' },
    light: { bg: '#E4EEE7', card: '#F3F8F4', card2: '#DAE9DF', border: '#C3D8CB', text: '#0D1A13', muted: '#496354', accent: '#0B7A50', accent2: '#4E7F0A', accentText: '#FFFFFF' },
  },
  {
    id: 'sunset', group: 'color', name: 'Zachód', mood: 'Ciepły, motywujący',
    dark: { bg: '#15100E', card: '#1E1613', card2: '#271C18', border: '#3A2A22', text: '#FBF1EA', muted: '#B39E92', accent: '#FF8A4C', accent2: '#FF5E7E', accentText: '#1A0B03' },
    light: { bg: '#F1E7DF', card: '#FAF5F1', card2: '#EBDDD1', border: '#DCC8B8', text: '#1E120B', muted: '#68503F', accent: '#B03F0D', accent2: '#C42A52', accentText: '#FFFFFF' },
  },
  {
    id: 'rose', group: 'color', name: 'Róża', mood: 'Miękki, elegancki',
    dark: { bg: '#160E14', card: '#20141D', card2: '#2A1B26', border: '#3E2937', text: '#FCEFF6', muted: '#B8A0B0', accent: '#F472B6', accent2: '#C084FC', accentText: '#1F0614' },
    light: { bg: '#F2E5EC', card: '#FAF4F7', card2: '#ECDAE4', border: '#DDC3D1', text: '#1F0E17', muted: '#694A5A', accent: '#B8135A', accent2: '#8E3FC4', accentText: '#FFFFFF' },
  },
  {
    id: 'graphite', group: 'color', name: 'Grafit', mood: 'Minimalistyczny, bez koloru',
    dark: { bg: '#0D0D0F', card: '#161618', card2: '#1E1E21', border: '#2C2C31', text: '#F4F4F5', muted: '#A1A1AA', accent: '#E4E4E7', accent2: '#A1A1AA', accentText: '#111113' },
    light: { bg: '#E6E6E8', card: '#F4F4F5', card2: '#DCDCDF', border: '#C9C9CE', text: '#121214', muted: '#585860', accent: '#1F1F23', accent2: '#52525B', accentText: '#FFFFFF' },
  },
];

export const paletteById = (id) => PALETTES.find((p) => p.id === id) || PALETTES[0];
export const PALETTE_IDS = PALETTES.map((p) => p.id);

/** Uzupełnia domyślny accentFg (= accent). */
export const withFg = (t) => ({ ...t, accentFg: t.accentFg || t.accent });

// ——— Kontrast WCAG 2.x ———
const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const luminance = (hex) => { const [r, g, b] = toRgb(hex).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Wymagane progi kontrastu: [tokenA, tokenB, minimum, opis]. */
export const CONTRAST_RULES = [
  ['text', 'bg', 7, 'tekst na tle strony'],
  ['text', 'card', 7, 'tekst na karcie'],
  ['muted', 'bg', 4.5, 'tekst pomocniczy na tle'],
  ['muted', 'card', 4.5, 'tekst pomocniczy na karcie'],
  ['muted', 'card2', 4.5, 'tekst pomocniczy w polach'],
  ['accentFg', 'card', 4.5, 'akcent jako tekst na karcie'],
  ['accentFg', 'bg', 4.5, 'akcent jako tekst na tle'],
  ['accentFg', 'card2', 3, 'akcent na wgłębieniu (ikony, paski)'],
  ['accentText', 'accent', 4.5, 'tekst na przycisku'],
  ['accentText', 'accent2', 3.5, 'tekst na końcu gradientu przycisku'],
];

/** Sprawdza wszystkie palety i tryby; zwraca listę naruszeń (pustą, gdy wszystko w normie). */
export function checkPalettes(palettes = PALETTES) {
  const bad = [];
  for (const p of palettes) for (const m of MODES) {
    const t = withFg(p[m]);
    for (const [a, b, min, why] of CONTRAST_RULES) {
      const r = contrastRatio(t[a], t[b]);
      if (r < min) bad.push({ palette: p.id, mode: m, rule: `${a}/${b}`, why, ratio: Math.round(r * 100) / 100, min });
    }
    for (const k of ['protein', 'carbs', 'fat', 'ok', 'danger']) {
      const min = 3;   // kolory danych (paski, ikony) — próg dla elementów graficznych
      const r = contrastRatio(t[k] ?? MODE_TOKENS[m][k], t.card);
      if (r < min) bad.push({ palette: p.id, mode: m, rule: `${k}/card`, why: 'kolor danych na karcie', ratio: Math.round(r * 100) / 100, min });
    }
  }
  return bad;
}

// ——— Generowanie CSS ———
// ——— Tekstury (SVG jako data-URI): słoje drewna na ramie aplikacji i drobne ziarno papieru ———
const svgUrl = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
// alfa = a·szum + c, kolor stały: jasne smugi w trybie ciemnym, ciemnobrązowe w jasnym.
const grainMatrix = (rgb, mean, slope) => `0 0 0 0 ${rgb[0]} 0 0 0 0 ${rgb[1]} 0 0 0 0 ${rgb[2]} ${slope} 0 0 0 ${(mean - slope * 0.5).toFixed(3)}`;
const woodSvg = (m) => `<svg xmlns='http://www.w3.org/2000/svg' width='640' height='320'><filter id='w' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.003 0.11' numOctaves='2' seed='11' stitchTiles='stitch'/><feColorMatrix values='${grainMatrix(m === 'dark' ? [0.78, 0.6, 0.38] : [0.3, 0.17, 0.06], m === 'dark' ? 0.045 : 0.065, 0.42)}'/></filter><rect width='100%' height='100%' filter='url(#w)'/></svg>`;
const noiseSvg = (m) => `<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='n' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' seed='4' stitchTiles='stitch'/><feColorMatrix values='${grainMatrix(m === 'dark' ? [1, 0.93, 0.8] : [0.25, 0.15, 0.05], m === 'dark' ? 0.022 : 0.03, 0.22)}'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>`;

const kebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`).replace(/([a-z])(\d)/g, '$1-$2');   // card2 → card-2, accent2 → accent-2
const block = (selector, t, m, p) => `${selector} {
${['bg', 'card', 'card2', 'border', 'text', 'muted', 'accent', 'accentFg', 'accent2', 'accentText'].map((k) => `  --${kebab(k)}: ${withFg(t)[k]};`).join('\n')}
${['protein', 'carbs', 'fat', 'ok', 'danger'].map((k) => `  --${k}: ${t[k] ?? MODE_TOKENS[m][k]};`).join('\n')}
  --wood: ${p.texture ? svgUrl(woodSvg(m)) : 'none'};
  --noise: ${p.texture ? svgUrl(noiseSvg(m)) : 'none'};
  --shadow: ${MODE_TOKENS[m].shadow};
  color-scheme: ${MODE_TOKENS[m].scheme};
}`;

/** Pełny plik themes.css (nie edytuj ręcznie: `node tools/build-themes.js`). */
export function themeCss() {
  const out = ['/* WYGENEROWANE z shared/themes.js przez tools/build-themes.js — nie edytuj ręcznie. */'];
  for (const p of PALETTES) for (const m of MODES) {
    const sel = [`:root[data-palette="${p.id}"][data-mode="${m}"]`];
    if (p.id === DEFAULT_PALETTE) sel.push(m === 'dark' ? ':root' : ':root[data-mode="light"]:not([data-palette])');
    out.push(`/* ${p.name} — ${m === 'dark' ? 'ciemny' : 'jasny'} */\n${block(sel.join(',\n'), p[m], m, p)}`);
  }
  return `${out.join('\n\n')}\n`;
}
