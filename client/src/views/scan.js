// Skaner kodów kreskowych (§7.2): po odczycie → GET /products/barcode/:code → karta produktu albo formularz nowego produktu.
import { html, el, openSheet, toast } from '../lib/dom.js';
import { api, ApiError } from '../api.js';
import { store } from '../store.js';
import { go } from '../router.js';
import { isValidEan } from '@shared/nutrition-calc.js';
import { mealForNow } from '../lib/dates.js';
import { openProductSheet, openProductForm } from './product.js';
import '../components/msj-scanner.js';

export default function scan(ctx) {
  const date = ctx.query.date || store.selectedDate;
  const meal = ctx.query.meal || mealForNow(store.meals.map((m) => m.key));
  const root = el('', 'div');
  let alive = true;

  const leave = () => go(`/add?meal=${meal}&date=${date}`, { replace: true });
  const done = () => go('/diary', { replace: true });

  function mount() {
    if (!alive) return;
    root.innerHTML = '';
    const s = document.createElement('msj-scanner');
    s.addEventListener('detect', (e) => lookup(e.detail.code));
    s.addEventListener('manual', manual);
    s.addEventListener('close', leave);
    root.append(s);
  }

  async function lookup(code) {
    root.innerHTML = '<div class="scanner"><div class="msg" style="top:50%"><span class="spinner"></span> Szukam produktu…</div></div>';
    try {
      const { product } = await api.get(`/products/barcode/${code}`);
      openProductSheet({ product, meal, date, onAdded: done, onClose: (added) => { if (!added) mount(); } });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PRODUCT_NOT_FOUND') {
        toast('Nie znaleziono produktu — dodaj go samodzielnie', 'info');
        let created = false;
        openProductForm({
          barcode: code,
          onCreated: (p) => { created = true; openProductSheet({ product: p, meal, date, onAdded: done, onClose: (added) => { if (!added) mount(); } }); },
          onClose: () => { if (!created) mount(); },
        });
      } else {
        toast(err.code === 'OFFLINE' ? 'Brak połączenia — nie można sprawdzić kodu' : err.message, 'error');
        mount();
      }
    }
  }

  function manual() {
    const body = el(html`<form class="stack"><div class="field"><label for="m-code">Kod kreskowy (EAN)</label>
      <input class="input" id="m-code" inputmode="numeric" maxlength="13" autocomplete="off" required><div class="field-error" role="alert"></div></div>
      <button class="btn primary block" type="submit">Szukaj</button></form>`);
    const sheet = openSheet({ title: 'Wpisz kod ręcznie', content: body });
    body.addEventListener('submit', (e) => {
      e.preventDefault();
      const code = body.querySelector('#m-code').value.replace(/\D/g, '');
      if (!isValidEan(code)) { body.querySelector('.field-error').textContent = 'Nieprawidłowy kod (8, 12 lub 13 cyfr, błędna suma kontrolna).'; return; }
      sheet.close();
      lookup(code);
    });
  }

  mount();
  return { el: root, destroy() { alive = false; } };
}
