// Wybór wyglądu: tryb (System/Jasny/Ciemny) + paleta kolorów z podglądem. Zapis do profilu + localStorage.
import { html, el, openSheet, icon } from '../lib/dom.js';
import { PALETTES } from '@shared/themes.js';
import { setAppearance, getAppearance, onAppearance } from '../lib/theme.js';
import { api } from '../api.js';
import { store } from '../store.js';

const GROUPS = [['wood', 'Drewno i las'], ['color', 'Kolorowe']];
const MODES = [['system', 'System', 'monitor'], ['light', 'Jasny', 'sun'], ['dark', 'Ciemny', 'moon']];

function tile(p, mode, selected) {
  const t = p[mode];
  return html`<button class="pal" data-pick-palette="${p.id}" aria-pressed="${selected}" aria-label="Paleta ${p.name}">
    <span class="pal-preview" style="--p-bg:${t.bg};--p-card:${t.card};--p-a:${t.accent};--p-b:${t.accent2};--p-t:${t.text}">
      <i class="pp-bar"></i><i class="pp-card"><b></b><b></b></i><i class="pp-dot"></i>
    </span>
    <span class="pal-name">${p.name}</span><small class="pal-mood">${p.mood}</small>
  </button>`;
}

export function themePicker() {
  const root = el(html`<div class="theme-picker"></div>`, 'div');
  const render = () => {
    const a = getAppearance();
    const idx = MODES.findIndex((m) => m[0] === a.theme);
    root.innerHTML = html`
      <div class="seg seg-thumb" role="group" aria-label="Tryb" style="--n:3;--i:${idx}">
        <i class="seg-thumb-el"></i>
        ${MODES.map(([k, l, ic]) => html`<button data-pick-mode="${k}" aria-pressed="${a.theme === k}">${icon(ic, 18)} ${l}</button>`)}
      </div>
      ${GROUPS.map(([g, title]) => html`<h3 class="pal-head">${title}</h3>
        <div class="pal-grid">${PALETTES.filter((p) => p.group === g).map((p) => tile(p, a.mode, a.palette === p.id))}</div>`)}`.toString();
  };
  async function change(patch, e) {
    const r = e.target.getBoundingClientRect();
    setAppearance(patch, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
    try { if (store.profile) store.setMe(await api.patch('/profile', patch)); } catch { /* zostaje lokalnie */ }
  }
  root.addEventListener('click', (e) => {
    const m = e.target.closest('[data-pick-mode]'); const p = e.target.closest('[data-pick-palette]');
    if (m) change({ theme: m.dataset.pickMode }, e); else if (p) change({ palette: p.dataset.pickPalette }, e);
  });
  // Aktualizuj stan w miejscu, żeby animacje (suwak, „pop” kafelka) działały bez przebudowy DOM.
  const off = onAppearance(() => { if (!root.isConnected) return off(); sync(); });
  function sync() {
    const a = getAppearance();
    root.querySelector('.seg-thumb')?.style.setProperty('--i', MODES.findIndex((m) => m[0] === a.theme));
    root.querySelectorAll('[data-pick-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pickMode === a.theme)));
    root.querySelectorAll('[data-pick-palette]').forEach((b) => {
      const p = PALETTES.find((x) => x.id === b.dataset.pickPalette)[a.mode];
      b.setAttribute('aria-pressed', String(b.dataset.pickPalette === a.palette));
      const s = b.querySelector('.pal-preview').style;
      s.setProperty('--p-bg', p.bg); s.setProperty('--p-card', p.card); s.setProperty('--p-a', p.accent); s.setProperty('--p-b', p.accent2); s.setProperty('--p-t', p.text);
    });
  }
  render();
  return root;
}

export const openAppearance = () => openSheet({ title: 'Wygląd', content: themePicker() });
