// Karta „Aktywność dziś” (prawa kolumna Startu): wszystkie aktywności wybranego dnia — i wpisane ręcznie, i z Garmina.
// Wpisy ręczne można tu edytować i usuwać (razem z nimi znikają zdobyte za nie odznaki); wpisy z Garmina są tylko do odczytu.
import { html, el, icon, toast, confirmDialog } from '../lib/dom.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { fmt, fmtDate } from '../lib/format.js';
import { todayStr } from '../lib/dates.js';
import { activityType, paceLabel } from '@shared/activity.js';
import { openActivitySheet } from './activity-sheet.js';

const dur = (min) => (min >= 60 ? `${Math.floor(min / 60)} h ${Math.round(min % 60)} min` : `${Math.round(min)} min`);

/** Zdarzenie: ktoś zmienił aktywności (dodał/usunął) → panel „Aktywność” przeładowuje dane, a on rozsyła `msj:activity-changed`. */
export const ACTIVITY_MUTATED = 'msj:activity-mutated';

export function dayActivitiesCard() {
  const root = el('', 'div', 'card day-acts');
  let list = null;
  let date = store.selectedDate;
  let alive = true;
  let seq = 0;

  const title = () => (date === todayStr() ? 'Aktywność dziś' : `Aktywność — ${fmtDate.short(date)}`);

  function render() {
    const total = (list || []).reduce((s, a) => ({ min: s.min + a.durationMin, kcal: s.kcal + (a.caloriesKcal || 0), km: s.km + (a.distanceKm || 0) }), { min: 0, kcal: 0, km: 0 });
    root.innerHTML = html`
      <div class="card-title"><span>${title()}</span><button class="btn small" data-add>+ Dodaj</button></div>
      ${list === null ? html`<div class="empty">Ładowanie…</div>`
        : !list.length ? html`<div class="empty">Brak aktywności tego dnia.<br><span class="tiny">Dodaj ją ręcznie albo zsynchronizuj zegarek.</span></div>`
        : html`<p class="chips-line"><span class="chip">${list.length} ${list.length === 1 ? 'aktywność' : 'aktywności'}</span><span class="chip">${dur(total.min)}</span>${total.km ? html`<span class="chip">${fmt.num(total.km, 1)} km</span>` : ''}<span class="chip">${fmt.int(total.kcal)} kcal</span></p>
          <div class="list">${list.map((a) => html`<div class="list-item day-act" data-id="${a.id}">
            <button class="day-act-main" data-open="${a.id}" aria-label="Szczegóły: ${a.name}">
              <span class="act-ico" aria-hidden="true">${activityType(a.type).icon}</span>
              <span class="grow"><span class="ellipsis day-act-name">${a.name} ${a.source === 'garmin' ? html`<span class="chip tiny">⌚ Garmin</span>` : html`<span class="chip tiny">ręcznie</span>`}</span>
                <span class="muted tiny">${dur(a.durationMin)}${a.distanceKm ? ` • ${fmt.num(a.distanceKm, 2)} km` : ''}${paceLabel(a.type, a.avgSpeedMs) ? ` • ${paceLabel(a.type, a.avgSpeedMs)}` : ''}${a.avgHr ? ` • ♥ ${a.avgHr}` : ''} • ${fmt.int(a.caloriesKcal)} kcal</span></span>
            </button>
            ${a.source === 'manual' ? html`<button class="icon-btn sm" data-del="${a.id}" aria-label="Usuń aktywność: ${a.name}">${icon('trash', 18)}</button>` : ''}
          </div>`)}</div>`}`.toString();
  }

  async function refresh() {
    date = store.selectedDate;
    const mine = ++seq;
    try {
      const { activities } = await api.get(`/activities?from=${date}&to=${date}&limit=100`);
      if (!alive || mine !== seq) return;
      list = activities;
    } catch { if (!alive || mine !== seq) return; if (list === null) list = []; }
    render();
  }

  const mutated = () => window.dispatchEvent(new Event(ACTIVITY_MUTATED));

  root.addEventListener('click', async (e) => {
    if (e.target.closest('[data-add]')) return openActivitySheet(null, { date, onChange: mutated });
    const open = e.target.closest('[data-open]');
    if (open) { const a = list.find((x) => String(x.id) === open.dataset.open); if (a) openActivitySheet(a, { onChange: mutated }); return; }
    const del = e.target.closest('[data-del]');
    if (del) {
      const a = list.find((x) => String(x.id) === del.dataset.del);
      if (!a || !(await confirmDialog(`Usunąć aktywność „${a.name}”? Odznaki i gwiazdki zdobyte za nią też znikną.`, { ok: 'Usuń', danger: true }))) return;
      try { await api.del(`/activities/${a.id}`); toast('Usunięto aktywność', 'ok'); mutated(); } catch (err) { toast(err.code === 'OFFLINE' ? 'Brak połączenia z serwerem.' : err.message, 'error'); }
    }
  });

  const onChanged = () => refresh();
  window.addEventListener('msj:activity-changed', onChanged);
  render();
  refresh();
  return { el: root, refresh, destroy() { alive = false; window.removeEventListener('msj:activity-changed', onChanged); } };
}
