// Formularz aktywności: dodanie ręczne (bez Garmina), edycja wpisu ręcznego, podgląd wpisu z Garmina (tylko odczyt),
// oraz „Wpisz kroki” za dzień.
import { html, el, $, openSheet, toast, confirmDialog } from '../lib/dom.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { fmt, fmtDate } from '../lib/format.js';
import { ACTIVITY_TYPES, activityType, estimateKcal, paceLabel } from '@shared/activity.js';
import { announce, pickPraise } from '../lib/voice.js';

/** Rodzaje aktywności bez dystansu (trening siłowy): pole „Dystans” jest ukryte i nie zapisujemy go. */
const NO_DISTANCE = new Set(['strength']);

async function praiseWorkout(type) { announce(await pickPraise(type), { queue: true }); }

const num = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
const errMsg = (err) => (err.code === 'OFFLINE' ? 'Brak połączenia z serwerem — aktywności zapisujemy tylko online.' : err.message);

export function openActivitySheet(activity = null, { date = store.selectedDate, onChange } = {}) {
  const readOnly = activity?.source === 'garmin';
  const a = activity || { date, type: 'walking', name: '', durationMin: 30, distanceKm: null, caloriesKcal: null, avgHr: null };
  const body = el('', 'div', 'stack');
  const weight = store.profile?.weightKg || store.goal?.weightKg || 70;

  body.innerHTML = html`
    ${readOnly ? html`<p class="chip">⌚ Z Garmin Connect — tylko do odczytu</p>` : ''}
    <div class="field"><label for="ac-type">Rodzaj aktywności</label>
      <select class="input" id="ac-type" ${readOnly ? 'disabled' : ''}>${ACTIVITY_TYPES.map((t) => html`<option value="${t.key}" ${a.type === t.key ? 'selected' : ''}>${t.icon} ${t.label}</option>`)}</select></div>
    <div class="field"><label for="ac-name">Nazwa (opcjonalnie)</label><input class="input" id="ac-name" maxlength="120" value="${a.name}" placeholder="np. Bieg nad rzeką" ${readOnly ? 'disabled' : ''}></div>
    <div class="grid2">
      <div class="field"><label for="ac-date">Data</label><input class="input" id="ac-date" type="date" value="${a.date}" ${readOnly ? 'disabled' : ''}></div>
      <div class="field"><label for="ac-dur">Czas (min)</label><input class="input" id="ac-dur" type="number" inputmode="decimal" min="1" max="1440" value="${a.durationMin ?? ''}" ${readOnly ? 'disabled' : ''}></div>
    </div>
    <div class="grid2" id="ac-dist-row">
      <div class="field" id="ac-dist-field"><label for="ac-dist">Dystans (km)</label><input class="input" id="ac-dist" type="number" inputmode="decimal" min="0" step="0.01" value="${a.distanceKm ?? ''}" ${readOnly ? 'disabled' : ''}></div>
      <div class="field"><label for="ac-hr">Śr. tętno (opcjonalnie)</label><input class="input" id="ac-hr" type="number" inputmode="numeric" min="20" max="260" value="${a.avgHr ?? ''}" ${readOnly ? 'disabled' : ''}></div>
    </div>
    <div class="field"><label for="ac-kcal">Spalone kalorie (kcal)</label>
      <input class="input" id="ac-kcal" type="number" inputmode="decimal" min="0" max="20000" value="${a.caloriesKcal ?? ''}" ${readOnly ? 'disabled' : ''}>
      <div class="tiny muted" id="ac-est"></div></div>
    ${readOnly ? html`<div class="stat-grid">${[
      [paceLabel(a.type, a.avgSpeedMs), 'tempo / prędkość'], [a.elevationGainM != null ? `${fmt.int(a.elevationGainM)} m` : null, 'przewyższenie'],
      [a.steps != null ? fmt.int(a.steps) : null, 'kroki'], [a.maxHr, 'tętno maks.'], [a.aerobicTe != null ? fmt.num(a.aerobicTe, 1) : null, 'efekt treningowy (0–5)'],
    ].filter(([v]) => v != null).map(([v, l]) => html`<div class="stat"><b>${v}</b><span>${l}</span></div>`)}</div>` : ''}
    <div class="field-error form-error" role="alert"></div>
    ${readOnly ? '' : html`<div class="row gap">${activity ? html`<button class="btn danger" data-del>Usuń</button>` : ''}<button class="btn primary" style="flex:1" data-save>${activity ? 'Zapisz' : 'Dodaj aktywność'}</button></div>`}`.toString();

  const estimate = () => {
    const mins = num($('#ac-dur', body).value);
    const est = estimateKcal({ type: $('#ac-type', body).value, minutes: mins, weightKg: weight });
    $('#ac-est', body).textContent = mins ? `Zostaw puste, a policzymy ok. ${fmt.int(est)} kcal (MET × ${fmt.int(weight)} kg × czas).` : '';
  };
  estimate();
  /** Ukrywa dystans dla treningu siłowego; tętno zajmuje wtedy całą szerokość. */
  const syncDistance = () => {
    const hide = NO_DISTANCE.has($('#ac-type', body).value);
    $('#ac-dist-field', body).hidden = hide;
    $('#ac-dist-row', body).style.gridTemplateColumns = hide ? '1fr' : '';
  };
  syncDistance();
  body.addEventListener('input', (e) => { if (e.target.id === 'ac-dur' || e.target.id === 'ac-type') estimate(); });
  body.addEventListener('change', (e) => { if (e.target.id === 'ac-type') syncDistance(); });

  const sheet = openSheet({ title: activity ? (readOnly ? a.name : 'Edytuj aktywność') : 'Dodaj aktywność', content: body });
  const done = () => { sheet.close(); onChange?.(); };
  body.addEventListener('click', async (e) => {
    if (e.target.closest('[data-del]')) {
      if (!(await confirmDialog('Usunąć tę aktywność?', { ok: 'Usuń', danger: true }))) return;
      try { await api.del(`/activities/${a.id}`); toast('Usunięto', 'ok'); done(); } catch (err) { toast(errMsg(err), 'error'); }
      return;
    }
    if (!e.target.closest('[data-save]')) return;
    const type = $('#ac-type', body).value;
    const payload = {
      date: $('#ac-date', body).value, type,
      name: $('#ac-name', body).value.trim() || activityType(type).label,
      durationMin: num($('#ac-dur', body).value),
      distanceKm: NO_DISTANCE.has(type) ? null : num($('#ac-dist', body).value),
      caloriesKcal: num($('#ac-kcal', body).value),
      avgHr: num($('#ac-hr', body).value) != null ? Math.round(num($('#ac-hr', body).value)) : null,
    };
    if (!payload.durationMin) { $('.form-error', body).textContent = 'Podaj czas trwania w minutach.'; return; }
    try {
      if (activity) await api.patch(`/activities/${a.id}`, payload); else await api.post('/activities', payload);
      toast('Zapisano aktywność', 'ok');
      if (!activity) praiseWorkout(type);
      done();
    } catch (err) { $('.form-error', body).textContent = err.fields && Object.values(err.fields)[0] || errMsg(err); }
  });
}

/** „Wpisz kroki” za dzień (gdy ktoś nie używa Garmina). */
export function openStepsSheet(date, current, { onChange } = {}) {
  const body = el(html`<p class="muted small">Kroki za ${fmtDate.long(date)}. Wpisana ręcznie wartość nie jest nadpisywana przez synchronizację z Garminem.</p>
    <div class="field"><label for="st-steps">Liczba kroków</label><input class="input" id="st-steps" type="number" inputmode="numeric" min="0" max="200000" value="${current ?? ''}"></div>
    <div class="field-error form-error" role="alert"></div><button class="btn primary block" data-save>Zapisz</button>`, 'div', 'stack');
  const sheet = openSheet({ title: 'Kroki', content: body });
  body.addEventListener('click', async (e) => {
    if (!e.target.closest('[data-save]')) return;
    const steps = num($('#st-steps', body).value);
    if (steps == null || steps < 0) { $('.form-error', body).textContent = 'Podaj liczbę kroków.'; return; }
    try { await api.put(`/activity/daily/${date}`, { steps: Math.round(steps) }); toast('Zapisano', 'ok'); sheet.close(); onChange?.(); } catch (err) { $('.form-error', body).textContent = errMsg(err); }
  });
}
