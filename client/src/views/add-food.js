// Ekran „Dodaj produkt” (§7.1): wyszukiwarka, zakładki Ostatnie / Ulubione / Moje produkty, tworzenie produktu.
import { html, el, $, icon, debounce, toast } from '../lib/dom.js';
import { api, swr } from '../api.js';
import { store } from '../store.js';
import { go } from '../router.js';
import { fmt } from '../lib/format.js';
import { mealForNow } from '../lib/dates.js';
import { mealOptions } from '../ui/meal-select.js';
import { openProductSheet, openProductForm } from './product.js';
import { foodThumb, placeholder } from '../lib/food-icon.js';

const TABS = [['recent', 'Ostatnie', '/products/recent'], ['favorites', 'Ulubione', '/favorites'], ['mine', 'Moje produkty', '/products/mine']];

export default function addFood(ctx) {
  const date = ctx.query.date || store.selectedDate;
  let meal = ctx.query.meal || mealForNow(store.meals.map((m) => m.key));
  let tab = 'recent';
  let query = ctx.query.q || '';
  let seq = 0;
  let list = [];
  const hasCamera = Boolean(navigator.mediaDevices?.getUserMedia);

  const root = el(html`
    <div class="page-head"><button class="icon-btn" data-back aria-label="Wróć">${icon('chevL')}</button><h1>Dodaj produkt</h1>
      <select class="input" id="a-meal" style="width:auto" aria-label="Posiłek">${mealOptions(meal)}</select></div>
    <div class="search-bar">
      <input class="input" id="a-q" type="search" placeholder="Szukaj produktu (np. mleko, jabłko)…" value="${query}" autocomplete="off" aria-label="Szukaj produktu">
      ${hasCamera ? html`<button class="btn" data-scan aria-label="Skanuj kod kreskowy">${icon('scan', 22)}</button>` : ''}
    </div>
    <div class="tabs" role="tablist" id="a-tabs">${TABS.map(([k, l]) => html`<button role="tab" data-tab="${k}" aria-selected="${k === tab}">${l}</button>`)}</div>
    <div class="card flush" id="a-results"></div>
    <div class="center"><span class="muted">Nie ma? </span><button class="btn ghost small" data-create><b>Utwórz produkt</b></button></div>
    <p class="disclaimer">Dane produktów: Open Food Facts, licencja ODbL</p>`, 'div', 'page');

  const resultsEl = $('#a-results', root);
  const row = (p) => html`<button class="product-row" data-id="${p.id}">
    ${foodThumb(p)}
    <span class="grow" style="flex:1;min-width:0"><span class="ellipsis" style="display:block;font-weight:600">${p.name}</span>
      <span class="muted tiny ellipsis" style="display:block">${p.brand || ''}${p.verified ? html` <span class="verified">✓ zweryfikowany</span>` : ''}</span></span>
    <span class="num" style="text-align:right"><b>${fmt.int(p.kcal)}</b><span class="tiny muted"> kcal/100 ${p.unit || 'g'}</span></span></button>`;

  // zdjęcie, które się nie załaduje (martwy link, brak sieci), zamieniamy na ikonę zamiast pustego pola
  resultsEl.addEventListener('error', (e) => {
    const img = e.target;
    if (!img.matches?.('img.thumb')) return;
    const p = list.find((x) => String(x.id) === img.closest('[data-id]')?.dataset.id);
    if (p) img.outerHTML = placeholder(p).toString();
  }, true);

  const show = (products, emptyMsg) => {
    list = products;
    resultsEl.innerHTML = products.length ? products.map(row).join('') : `<div class="empty">${emptyMsg}</div>`;
  };

  async function refresh() {
    const my = ++seq;
    const q = query.trim();
    $('#a-tabs', root).hidden = q.length >= 2;
    if (q.length >= 2) {
      resultsEl.innerHTML = '<div class="empty"><span class="spinner"></span></div>';
      try {
        const { products } = await api.get(`/products/search?q=${encodeURIComponent(q)}&limit=25`);
        if (my === seq) show(products, 'Brak wyników. Spróbuj innej nazwy albo utwórz własny produkt.');
      } catch (err) {
        if (my === seq) resultsEl.innerHTML = `<div class="empty">${err.code === 'OFFLINE' ? 'Wyszukiwanie wymaga połączenia z internetem. Offline dostępne są zakładki Ostatnie i Ulubione.' : err.message}</div>`;
      }
      return;
    }
    const path = TABS.find((t) => t[0] === tab)[2];
    const empty = { recent: 'Tu pojawią się ostatnio dodawane produkty.', favorites: 'Nie masz jeszcze ulubionych. Oznacz produkt gwiazdką.', mine: 'Nie dodałeś jeszcze własnych produktów.' }[tab];
    try { await swr(path, (d) => { if (my === seq) show(d.products, empty); }); }
    catch (err) { if (my === seq) resultsEl.innerHTML = `<div class="empty">${err.code === 'OFFLINE' ? 'Brak połączenia i brak zapisanych danych.' : err.message}</div>`; }
  }

  const search = debounce(() => refresh(), 250);

  root.addEventListener('input', (e) => {
    if (e.target.id === 'a-q') { query = e.target.value; search(); }
    if (e.target.id === 'a-meal') meal = e.target.value;
  });
  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-back]')) return go(`/diary`);
    const t = e.target.closest('[data-tab]');
    if (t) { tab = t.dataset.tab; root.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b === t))); refresh(); return; }
    if (e.target.closest('[data-scan]')) return go(`/scan?meal=${meal}&date=${date}`);
    if (e.target.closest('[data-create]')) return openProductForm({ name: query.trim().length > 1 ? query.trim() : '', onCreated: (p) => openProductSheet({ product: p, meal, date }) });
    const r = e.target.closest('[data-id]');
    if (r) {
      const product = list.find((p) => String(p.id) === r.dataset.id);
      if (product) openProductSheet({ product, meal, date, onAdded: () => toast('Możesz dodać kolejny produkt albo wrócić do dziennika', 'info') });
    }
  });

  refresh();
  return { el: root, destroy() { search.cancel(); } };
}
