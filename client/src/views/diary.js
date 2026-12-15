// Dziennik żywieniowy (§6): sekcje posiłków, edycja wpisu, przesunięcie w lewo = usuń, kopiowanie z wczoraj, podsumowanie dnia.
import { html, el, $, icon, openSheet, toast } from '../lib/dom.js';
import { api, swr } from '../api.js';
import { store } from '../store.js';
import { go } from '../router.js';
import { fmt } from '../lib/format.js';
import { addDays } from '../lib/dates.js';
import { dateSwitch } from '../ui/date-switch.js';
import { openEntrySheet, openQuickAdd } from '../ui/entry-sheet.js';
import { deleteEntry, offlineEvents } from '../offline.js';
import { mealName } from '../ui/meal-select.js';
import { limitsFromKcal } from '@shared/nutrition-calc.js';

export default function diary() {
  const root = el('', 'div', 'page');
  root.innerHTML = html`<div class="page-head"><h1>Dziennik</h1></div><div id="date-slot"></div><div id="body"><div class="skeleton"></div></div>`.toString();
  const sw = dateSwitch(store.selectedDate, (d) => store.setDate(d));
  $('#date-slot', root).append(sw);
  let day = null;
  let alive = true;

  const macro = (e) => html`P ${fmt.num(e.proteinG, 0)} • W ${fmt.num(e.carbsG, 0)} • T ${fmt.num(e.fatG, 0)}`;

  function render(d) {
    day = d;
    const meals = store.meals;
    const goal = d.goal || {};
    const lim = limitsFromKcal(goal.kcalTarget || 0);
    const t = d.totals;
    const row = (label, eaten, target, unit = 'g', sub = false) => html`<tr><td class="${sub ? 'sub' : ''}">${label}</td><td class="num">${fmt.num(eaten, unit === 'kcal' ? 0 : 1)}</td>
      <td class="num">${target == null ? '—' : fmt.num(target, 0)}</td><td class="num ${target != null && eaten > target ? 'over-text' : ''}">${target == null ? '—' : fmt.num(target - eaten, unit === 'kcal' ? 0 : 1)}</td></tr>`;

    $('#body', root).innerHTML = html`
      <div class="stack">
        ${meals.map((m) => {
          const list = d.entries.filter((e) => e.meal === m.key);
          const sum = d.byMeal?.[m.key];
          return html`<section class="card flush meal-section" data-meal="${m.key}">
            <div class="head"><h2>${m.name}</h2><div class="sum num"><b>${fmt.kcal(sum?.kcal || 0)}</b><br>${macro(sum || {})}</div></div>
            ${list.map((e) => html`<div class="entry-wrap" data-id="${e.id}">
              <button class="entry-del" data-del="${e.id}" aria-label="Usuń ${e.name}">Usuń</button>
              <button class="entry ${e.pending ? 'pending' : ''}" data-entry="${e.id}">
                <div class="grow"><div class="ellipsis">${e.name}</div>
                  <div class="macros num">${e.brand ? `${e.brand} • ` : ''}${e.amountG ? `${fmt.num(e.amountG, 0)} ${e.unit || 'g'} • ` : ''}${macro(e)}</div></div>
                <div class="kcal num">${fmt.int(e.kcal)}<div class="tiny muted">kcal</div></div></button></div>`)}
            <button class="add-link" data-add="${m.key}">${icon('plus', 18)} Dodaj produkt</button>
          </section>`;
        })}
        <div class="row gap wrap"><button class="btn" data-copy>${icon('copy', 18)} Kopiuj posiłek z wczoraj</button><button class="btn" data-quick>${icon('bolt', 18)} Szybko dodaj kalorie</button></div>
        <section class="card"><h2>Podsumowanie dnia</h2>
          <table class="table"><thead><tr><th></th><th>Zjedzone</th><th>Cel</th><th>Zostało</th></tr></thead><tbody>
            ${row('Kalorie (kcal)', t.kcal, goal.kcalTarget, 'kcal')}
            ${row('Białko (g)', t.proteinG, goal.proteinG)}
            ${row('Węglowodany (g)', t.carbsG, goal.carbsG)}
            ${row('… w tym cukry', t.sugarsG, goal.kcalTarget ? lim.sugarMaxG : null, 'g', true)}
            ${row('Tłuszcz (g)', t.fatG, goal.fatG)}
            ${row('… w tym nasycone', t.saturatedFatG, null, 'g', true)}
            ${row('Błonnik (g)', t.fiberG, goal.fiberG)}
            ${row('Sól (g)', t.saltG, goal.kcalTarget ? lim.saltMaxG : null)}
          </tbody></table>
          <p class="tiny muted" style="margin-top:8px">Cukry i sól to limity informacyjne. Wpisy bez znanych wartości (np. szybkie kalorie) nie wliczają się do pozycji „w tym”.</p></section>
      </div>`.toString();
    attachSwipe();
  }

  // Przesunięcie w lewo → „Usuń” (mobile).
  function attachSwipe() {
    root.querySelectorAll('.entry-wrap').forEach((wrap) => {
      const entry = $('.entry', wrap);
      let x0 = null; let dx = 0;
      wrap.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; dx = 0; wrap.classList.add('swiping'); }, { passive: true });
      wrap.addEventListener('touchmove', (e) => {
        if (x0 === null) return;
        dx = Math.min(0, Math.max(-96, e.touches[0].clientX - x0));
        entry.style.transition = 'none';
        entry.style.transform = `translateX(${dx}px)`;
      }, { passive: true });
      wrap.addEventListener('touchend', () => {
        entry.style.transition = '';
        entry.style.transform = dx < -48 ? 'translateX(-96px)' : '';
        wrap.dataset.open = dx < -48 ? '1' : '';
        wrap.classList.remove('swiping');
        x0 = null;
      });
    });
  }

  const load = () => swr(`/diary?date=${store.selectedDate}`, (d) => { if (alive) render(d); }).catch((e) => {
    $('#body', root).innerHTML = `<div class="notice err">${e.code === 'OFFLINE' ? 'Brak połączenia — brak zapisanych danych dla tego dnia.' : e.message}</div>`;
  });

  root.addEventListener('click', async (e) => {
    const wrap = e.target.closest('.entry-wrap');
    const del = e.target.closest('[data-del]');
    if (del) {
      const entry = day.entries.find((x) => String(x.id) === del.dataset.del);
      try { await deleteEntry(entry); toast('Usunięto', 'ok'); load(); } catch (err) { toast(err.message, 'error'); }
      return;
    }
    const ent = e.target.closest('[data-entry]');
    if (ent) {
      if (wrap?.dataset.open) { $('.entry', wrap).style.transform = ''; wrap.dataset.open = ''; return; }
      const entry = day.entries.find((x) => String(x.id) === ent.dataset.entry);
      if (entry) openEntrySheet(entry, { onChange: load });
      return;
    }
    const add = e.target.closest('[data-add]');
    if (add) return go(`/add?meal=${add.dataset.add}&date=${store.selectedDate}`);
    if (e.target.closest('[data-quick]')) return openQuickAdd({ meal: store.meals[0].key, date: store.selectedDate, onDone: load });
    if (e.target.closest('[data-copy]')) openCopy();
  });

  function openCopy() {
    const from = addDays(store.selectedDate, -1);
    const body = el(html`<p class="muted small">Skopiujemy wpisy z poprzedniego dnia do wybranego dnia.</p>
      <div class="action-list">${store.meals.map((m) => html`<button class="action" data-m="${m.key}">${m.name}</button>`)}
      <button class="action" data-m="">Wszystkie posiłki</button></div>`);
    const sheet = openSheet({ title: 'Kopiuj z wczoraj', content: body });
    body.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-m]');
      if (!b) return;
      try {
        const r = await api.post('/diary/copy', { fromDate: from, toDate: store.selectedDate, ...(b.dataset.m ? { fromMeal: b.dataset.m } : {}) });
        toast(r.copied ? `Skopiowano wpisów: ${r.copied}` : `Brak wpisów (${b.dataset.m ? mealName(b.dataset.m) : 'wczoraj'})`, r.copied ? 'ok' : 'info');
        sheet.close();
        load();
      } catch (err) { toast(err.code === 'OFFLINE' ? 'Kopiowanie wymaga połączenia z serwerem' : err.message, 'error'); }
    });
  }

  const offDate = store.on('date', () => { sw.set(store.selectedDate); load(); });
  offlineEvents.addEventListener('synced', load);
  window.addEventListener('msj:diary-changed', load);
  load();
  return { el: root, destroy() { alive = false; offDate(); offlineEvents.removeEventListener('synced', load); window.removeEventListener('msj:diary-changed', load); } };
}
