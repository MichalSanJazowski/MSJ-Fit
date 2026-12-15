// Środkowy przycisk „+”: Skanuj kod / Szukaj produktu / Szybko dodaj kalorie.
import { html, el, openSheet, icon } from '../lib/dom.js';
import { go } from '../router.js';
import { store } from '../store.js';
import { mealForNow } from '../lib/dates.js';
import { openQuickAdd } from './entry-sheet.js';

export function openAddMenu({ meal, date } = {}) {
  const d = date || store.selectedDate;
  const m = meal || mealForNow(store.meals.map((x) => x.key));
  const hasCamera = Boolean(navigator.mediaDevices?.getUserMedia);
  const body = el(html`<div class="action-list">
    ${hasCamera ? html`<button class="action" data-a="scan">${icon('scan')} Skanuj kod</button>` : ''}
    <button class="action" data-a="search">${icon('search')} Szukaj produktu</button>
    <button class="action" data-a="quick">${icon('bolt')} Szybko dodaj kalorie</button></div>`);
  const sheet = openSheet({ title: 'Dodaj do dziennika', content: body });
  body.addEventListener('click', (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a) return;
    sheet.close();
    if (a === 'scan') go(`/scan?meal=${m}&date=${d}`);
    if (a === 'search') go(`/add?meal=${m}&date=${d}`);
    if (a === 'quick') openQuickAdd({ meal: m, date: d, onDone: () => window.dispatchEvent(new Event('msj:diary-changed')) });
  });
}
