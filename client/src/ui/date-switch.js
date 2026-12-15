import { html, el, icon } from '../lib/dom.js';
import { fmtDate } from '../lib/format.js';
import { addDays, relativeDayLabel, todayStr } from '../lib/dates.js';

/** ‹ Dziś › z kalendarzem po kliknięciu w datę. Zwraca element z metodą .set(date). */
export function dateSwitch(date, onChange) {
  const root = el('', 'div', 'date-switch');
  let cur = date;
  const render = () => {
    root.innerHTML = html`<button class="icon-btn" data-d="-1" aria-label="Poprzedni dzień">${icon('chevL')}</button>
      <span class="label-btn">${relativeDayLabel(cur) || fmtDate.long(cur)}<input type="date" value="${cur}" aria-label="Wybierz datę" max="${addDays(todayStr(), 366)}"></span>
      <button class="icon-btn" data-d="1" aria-label="Następny dzień">${icon('chevR')}</button>`.toString();
  };
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-d]');
    if (b) { cur = addDays(cur, Number(b.dataset.d)); render(); onChange(cur); }
  });
  root.addEventListener('change', (e) => {
    if (e.target.type === 'date' && e.target.value) { cur = e.target.value; render(); onChange(cur); }
  });
  root.set = (d) => { cur = d; render(); };
  render();
  return root;
}
