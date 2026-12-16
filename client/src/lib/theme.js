// Wygląd aplikacji = tryb (system | jasny | ciemny) × paleta (shared/themes.js).
// Na <html>: data-mode="dark|light" (rozwiązany), data-palette="…", data-theme="system|light|dark" (wybór użytkownika).
import { PALETTES, DEFAULT_PALETTE, paletteById } from '@shared/themes.js';

const mq = matchMedia('(prefers-color-scheme: dark)');
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;
const state = { theme: 'system', palette: DEFAULT_PALETTE };
const listeners = new Set();

const resolveMode = (theme) => (theme === 'system' ? (mq.matches ? 'dark' : 'light') : theme);
const validPalette = (id) => (PALETTES.some((p) => p.id === id) ? id : DEFAULT_PALETTE);

function paint() {
  const mode = resolveMode(state.theme);
  root.dataset.theme = state.theme;
  root.dataset.mode = mode;
  root.dataset.palette = state.palette;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', paletteById(state.palette)[mode].bg);
  listeners.forEach((fn) => fn({ ...state, mode }));
}

function persist() {
  try { localStorage.setItem('msj.theme', state.theme); localStorage.setItem('msj.palette', state.palette); } catch { /* tryb prywatny */ }
}

/** Zmienia wygląd. origin = {x,y} → okrągłe „rozlanie” nowego motywu od tego punktu. */
export function setAppearance({ theme = state.theme, palette = state.palette } = {}, origin, { silent = false } = {}) {
  const next = { theme: ['system', 'light', 'dark'].includes(theme) ? theme : 'system', palette: validPalette(palette) };
  if (next.theme === state.theme && next.palette === state.palette) return;
  Object.assign(state, next);
  persist();

  const animate = !reduced() && !silent;
  if (!animate) return paint();

  if (document.startViewTransition && origin) {
    const x = origin.x, y = origin.y;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.style.setProperty('--vt-x', `${x}px`); root.style.setProperty('--vt-y', `${y}px`); root.style.setProperty('--vt-r', `${r}px`);
    root.classList.add('vt-reveal');
    const t = document.startViewTransition(paint);
    t.finished.finally(() => root.classList.remove('vt-reveal'));
    return;
  }
  // Wersja zapasowa: płynne przenikanie kolorów.
  root.classList.add('theme-fade');
  paint();
  clearTimeout(setAppearance.t);
  setAppearance.t = setTimeout(() => root.classList.remove('theme-fade'), 500);
}

export const getAppearance = () => ({ ...state, mode: resolveMode(state.theme) });
export const onAppearance = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

/** Stosuje wygląd z profilu (bez zapisywania na serwerze). */
let hydrated = false;
export function applyProfileAppearance(profile, origin) {
  if (!profile) return;
  setAppearance({ theme: profile.theme || state.theme, palette: profile.palette || state.palette }, origin, { silent: !hydrated });
  hydrated = true;
}

/** Zgodność wsteczna: applyTheme('dark'). */
export const applyTheme = (theme) => setAppearance({ theme });

export function initTheme() {
  let theme = 'system', palette = DEFAULT_PALETTE;
  try { theme = localStorage.getItem('msj.theme') || 'dark'; palette = localStorage.getItem('msj.palette') || DEFAULT_PALETTE; } catch { /* brak */ }
  state.theme = ['system', 'light', 'dark'].includes(theme) ? theme : 'dark';
  state.palette = validPalette(palette);
  paint();
  mq.addEventListener('change', () => { if (state.theme === 'system') paint(); });
}
