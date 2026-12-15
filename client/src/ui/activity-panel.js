// Panel „Aktywność” na ekranie Start: kroki, spalone kcal, minuty ruchu, wykresy 7 dni, ostatnie treningi
// oraz status Garmin Connect. Bez Garmina wszystko można wpisać ręcznie.
import { html, el, $ } from '../lib/dom.js';
import { api, swr } from '../api.js';
import { store } from '../store.js';
import { barChart, lineChart } from './charts.js';
import { fmt, fmtDate } from '../lib/format.js';
import { activityType, paceLabel } from '@shared/activity.js';
import { openActivitySheet, openStepsSheet } from './activity-sheet.js';
import { vo2Rating, ageOn, VO2_CATEGORIES } from '@shared/vo2max.js';

const ago = (iso) => {
  if (!iso) return 'jeszcze nie synchronizowano';
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return min < 1 ? 'przed chwilą' : min < 60 ? `${min} min temu` : min < 1440 ? `${Math.round(min / 60)} godz. temu` : `${Math.round(min / 1440)} dni temu`;
};
const dur = (min) => (min >= 60 ? `${Math.floor(min / 60)} h ${Math.round(min % 60)} min` : `${Math.round(min)} min`);

export function activityPanel() {
  const root = el('', 'div', 'card activity-panel');
  // druga karta (VO₂max, ostatnie treningi, status Garmin) — ekran Start może ją ustawić w osobnej kolumnie
  const fit = el('', 'div', 'card fitness-panel');
  fit.hidden = true;
  let data = null;
  let alive = true;
  let syncing = false;

  /** Karta VO₂max: wartość, ocena wg wieku i płci (skala Cooper Institute jak w Garmin Connect), pasek skali i trend. */
  function vo2Card() {
    if (data.vo2max == null) return '';
    const p = store.profile;
    const age = ageOn(p?.birthDate, data.date);
    const r = vo2Rating(data.vo2max, age, p?.sex);
    const series = data.vo2Series || [];
    const first = series[0]?.value;
    const delta = series.length >= 2 ? Math.round((data.vo2max - first) * 10) / 10 : null;
    return html`<div class="vo2-card">
      <div class="vo2-head">
        <div><div class="vo2-val"><b>${fmt.num(data.vo2max, 1)}</b><small> ml/kg/min</small></div><div class="muted tiny">VO₂max (szacunek Garmin)</div></div>
        ${r ? html`<span class="vo2-badge vo2-${r.key}">${r.label}</span>` : ''}
      </div>
      ${r ? html`<div class="vo2-scale" role="img" aria-label="Ocena VO₂max: ${r.label}">
          ${VO2_CATEGORIES.map((c) => html`<i class="vo2-seg vo2-${c.key}${c.key === r.key ? ' on' : ''}"></i>`)}
          <span class="vo2-marker" style="left:${(r.pos * 100).toFixed(1)}%"></span></div>
        <div class="vo2-labels">${VO2_CATEGORIES.map((c, i) => html`<span class="${c.key === r.key ? 'on' : ''}">${c.label}${i ? html`<small>${fmt.num(r.thresholds[i - 1], 1)}+</small>` : ''}</span>`)}</div>
        <p class="muted tiny">Skala dla ${p.sex === 'female' ? 'kobiet' : 'mężczyzn'} w wieku ${r.band} lat (Cooper Institute, jak w Garmin Connect). Wiek i płeć bierzemy z Twojego profilu.</p>`
        : html`<p class="muted tiny">${age == null ? 'Uzupełnij datę urodzenia w profilu, aby zobaczyć ocenę.' : 'Skala ocen obejmuje wiek 20–79 lat.'}</p>`}
      ${series.length >= 2 ? html`<h3 class="mini-title">Trend VO₂max${delta != null ? html` <span class="${delta >= 0 ? 'vo2-up' : 'vo2-down'}">${delta >= 0 ? '+' : ''}${fmt.num(delta, 1)}</span>` : ''}</h3>
        ${lineChart({ height: 120, unit: 'ml/kg/min', points: series })}` : ''}
    </div>`;
  }

  function render() {
    if (!data) { root.innerHTML = '<div class="card-title"><span>Aktywność</span></div><div class="empty">Ładowanie…</div>'; fit.hidden = true; return; }
    fit.hidden = false;
    const t = data.today || {};
    const pct = Math.min(100, Math.round(((t.steps || 0) / data.stepGoal) * 100));
    const g = data.garmin;
    const hasGarmin = g.connected && data.days.some((d) => d.restingHr != null || d.bodyBattery != null || d.intensityMin != null);
    root.innerHTML = html`
      <div class="card-title"><span>Aktywność</span><button class="btn small" data-act-add>+ Dodaj</button></div>
      <div class="stat-grid">
        <button class="stat stat-btn" data-act-steps title="Wpisz kroki ręcznie"><b>${t.steps == null ? '—' : fmt.int(t.steps)}</b><span>kroków / ${fmt.int(data.stepGoal)}</span>
          <div class="progress" style="margin-top:6px"><i style="width:${pct}%"></i></div></button>
        <div class="stat"><b>${fmt.int(t.activeKcal)}</b><span>kcal aktywności</span></div>
        <div class="stat"><b>${fmt.int(t.minutes)}</b><span>min treningu</span></div>
        ${hasGarmin ? html`
        <div class="stat"><b>${t.restingHr ?? '—'}</b><span>tętno spoczynkowe</span></div>
        <div class="stat"><b>${t.bodyBattery ?? '—'}</b><span>Body Battery (maks.)</span></div>
        <div class="stat"><b>${t.intensityMin ?? '—'}</b><span>min intensywnych</span></div>` : ''}
      </div>
      ${hasGarmin ? html`<p class="chips-line">${[t.floors != null ? `piętra ${t.floors}` : '', t.stressAvg != null ? `stres śr. ${t.stressAvg}` : '', t.restingKcal ? `spoczynkowo ${fmt.int(t.restingKcal)} kcal` : ''].filter(Boolean).map((x) => html`<span class="chip">${x}</span>`)}</p>` : ''}
      <h3 class="mini-title">Kroki — 7 dni</h3>
      ${barChart({ height: 130, items: data.days.map((d) => ({ label: fmtDate.weekday(d.date), value: d.steps || 0, goal: d.stepGoal || data.stepGoal, empty: d.steps == null })) })}
      <h3 class="mini-title">Spalone kcal (aktywność) — 7 dni</h3>
      ${barChart({ height: 120, items: data.days.map((d) => ({ label: fmtDate.weekday(d.date), value: d.activeKcal, empty: !d.activeKcal })) })}
      ${data.days.some((d) => d.intensityMin != null) ? html`<h3 class="mini-title">Minuty intensywne — 7 dni</h3>
      ${barChart({ height: 110, items: data.days.map((d) => ({ label: fmtDate.weekday(d.date), value: d.intensityMin || 0, empty: !d.intensityMin })) })}` : ''}
      ${data.days.filter((d) => d.restingHr).length >= 2 ? html`<h3 class="mini-title">Tętno spoczynkowe — 7 dni</h3>
      ${lineChart({ height: 120, unit: 'bpm', points: data.days.filter((d) => d.restingHr).map((d) => ({ date: d.date, value: d.restingHr })) })}` : ''}
      `.toString();
    fit.innerHTML = html`
      <div class="card-title"><span>Kondycja i treningi</span></div>
      ${vo2Card()}
      <h3 class="mini-title">Ostatnie treningi</h3>
      ${data.recent.length ? html`<div class="list">${data.recent.map((a) => html`<button class="list-item" data-act="${a.id}">
          <span class="act-ico" aria-hidden="true">${activityType(a.type).icon}</span>
          <div class="grow"><div class="ellipsis">${a.name}${a.source === 'garmin' ? html` <span class="chip tiny">⌚ Garmin</span>` : ''}</div>
            <div class="muted tiny">${fmtDate.short(a.date)} • ${dur(a.durationMin)}${a.distanceKm ? ` • ${fmt.num(a.distanceKm, 2)} km` : ''}${paceLabel(a.type, a.avgSpeedMs) ? ` • ${paceLabel(a.type, a.avgSpeedMs)}` : ''}${a.elevationGainM ? ` • ↑${fmt.int(a.elevationGainM)} m` : ''}${a.avgHr ? ` • ♥ ${a.avgHr}` : ''}</div></div>
          <b class="num">${fmt.int(a.caloriesKcal)}<small> kcal</small></b></button>`)}</div>`
        : html`<div class="empty">Brak treningów. Dodaj pierwszy${g.connected ? '' : ' albo połącz Garmin Connect'}.</div>`}
      <div class="garmin-foot">
        ${g.connected ? html`<span class="chip ${g.lastError ? 'warn' : 'ok'}">⌚ Garmin: ${g.lastError ? 'błąd synchronizacji' : `zsynchronizowano ${ago(g.lastSyncAt)}`}</span>
            <button class="btn small" data-act-sync ${syncing ? 'disabled' : ''}>${syncing ? 'Synchronizuję…' : 'Synchronizuj'}</button>`
          : html`<span class="muted small">Masz zegarek Garmin?</span> <a class="btn small" href="/profile?section=garmin">Połącz Garmin Connect</a>`}
      </div>
      ${g.connected && g.lastError ? html`<p class="tiny" style="color:var(--danger)">${g.lastError} <a href="/profile?section=garmin">Ustawienia</a></p>` : ''}`.toString();
  }

  async function load() {
    try { await swr(`/activity/overview?days=7&date=${store.selectedDate}`, (d, meta) => { if (alive) { data = d; render(); if (!meta?.stale) window.dispatchEvent(new Event('msj:activity-changed')); } }); } catch { if (!data) { data = null; root.innerHTML = '<div class="card-title"><span>Aktywność</span></div><div class="empty">Dane aktywności niedostępne offline.</div>'; } }
  }

  /** Cicha synchronizacja przy wejściu (serwer sam ogranicza częstotliwość do raz na 10 min). */
  async function autoSync() {
    if (!data?.garmin.connected) return;
    try { const r = await api.post('/integrations/garmin/sync', { days: 14 }); if (alive && !r.skipped) await load(); } catch { /* błąd pokaże status w stopce po odświeżeniu */ await load(); }
  }

  async function syncNow() {
    syncing = true; render();
    try { await api.post('/integrations/garmin/sync', { days: 30, force: true }); } catch { /* status błędu w stopce */ }
    syncing = false;
    await load();
  }

  const onClick = (e) => {
    if (e.target.closest('[data-act-add]')) return openActivitySheet(null, { date: store.selectedDate, onChange: load });
    if (e.target.closest('[data-act-steps]')) return openStepsSheet(store.selectedDate, data?.today?.steps, { onChange: load });
    if (e.target.closest('[data-act-sync]')) return syncNow();
    const row = e.target.closest('[data-act]');
    const a = row && data.recent.find((x) => String(x.id) === row.dataset.act);
    if (a) openActivitySheet(a, { onChange: load });
  };
  root.addEventListener('click', onClick);
  fit.addEventListener('click', onClick);

  const onMutated = () => load();
  window.addEventListener('msj:activity-mutated', onMutated);
  render();
  load().then(autoSync);
  return { el: root, fitnessEl: fit, refresh: load, destroy() { alive = false; window.removeEventListener('msj:activity-mutated', onMutated); } };
}
