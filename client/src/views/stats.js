// Statystyki (§8): Dzień | Tydzień | Miesiąc, przełącznik Kalorie / Makroskładniki / Składnik.
import { html, el, $, icon } from '../lib/dom.js';
import { swr } from '../api.js';
import { store } from '../store.js';
import { fmt, fmtDate } from '../lib/format.js';
import { addDays, addMonths, weekStart } from '../lib/dates.js';
import { barChart, donut, lineChart } from '../ui/charts.js';
import { mealName } from '../ui/meal-select.js';
import { limitsFromKcal } from '@shared/nutrition-calc.js';
import '../components/msj-macro-bars.js';

const RANGES = [['day', 'Dzień'], ['week', 'Tydzień'], ['month', 'Miesiąc']];
const NUTRIENTS = {
  proteinG: ['Białko (g)', (g) => g?.proteinG], carbsG: ['Węglowodany (g)', (g) => g?.carbsG], fatG: ['Tłuszcz (g)', (g) => g?.fatG],
  sugarsG: ['Cukry (g)', (g) => (g ? limitsFromKcal(g.kcalTarget).sugarMaxG : null)], saturatedFatG: ['Tłuszcze nasycone (g)', () => null],
  fiberG: ['Błonnik (g)', (g) => g?.fiberG], saltG: ['Sól (g)', (g) => (g ? 5 : null)],
};
const MEAL_COLORS = ['#7C5CFF', '#5EA0FF', '#B79CFF', '#34D399', '#94A3B8', '#F59E0B'];
const MACRO = [['proteinG', 'Białko', 'var(--protein)'], ['carbsG', 'Węglowodany', 'var(--carbs)'], ['fatG', 'Tłuszcz', 'var(--fat)']];

export default function stats() {
  let range = 'week';
  let date = store.selectedDate;
  let metric = 'kcal';
  let alive = true;
  const root = el(html`<div class="page-head"><h1>Statystyki</h1></div>
    <div class="seg" role="tablist" id="s-range">${RANGES.map(([k, l]) => html`<button role="tab" data-r="${k}" aria-selected="${k === range}">${l}</button>`)}</div>
    <div class="range-nav"><button class="icon-btn" data-n="-1" aria-label="Poprzedni okres">${icon('chevL')}</button><b id="s-label"></b><button class="icon-btn" data-n="1" aria-label="Następny okres">${icon('chevR')}</button></div>
    <div id="s-body"><div class="skeleton"></div></div>`, 'div', 'page');

  const label = () => {
    if (range === 'day') return fmtDate.long(date);
    if (range === 'month') return fmtDate.month(date);
    const s = weekStart(date);
    return `${fmtDate.short(s)} – ${fmtDate.short(addDays(s, 6))}`;
  };
  const shift = (k) => { date = range === 'day' ? addDays(date, k) : range === 'week' ? addDays(date, 7 * k) : addMonths(`${date.slice(0, 8)}01`, k); };

  const metricSelect = () => html`<div class="field"><label for="s-metric">Pokaż</label><select class="input" id="s-metric">
    <option value="kcal" ${metric === 'kcal' ? 'selected' : ''}>Kalorie</option><option value="macros" ${metric === 'macros' ? 'selected' : ''}>Makroskładniki</option>
    <optgroup label="Składnik">${Object.entries(NUTRIENTS).map(([k, [l]]) => html`<option value="${k}" ${metric === k ? 'selected' : ''}>${l}</option>`)}</optgroup></select></div>`;

  const nutrientTable = (d, goal) => {
    const lim = limitsFromKcal(goal?.kcalTarget || 0);
    const r = (l, v, t, sub, dg = 1) => html`<tr><td class="${sub ? 'sub' : ''}">${l}</td><td class="num">${fmt.num(v, dg)}</td><td class="num">${t == null ? '—' : fmt.num(t, 0)}</td></tr>`;
    return html`<table class="table"><thead><tr><th></th><th>Zjedzone</th><th>Cel</th></tr></thead><tbody>
      ${r('Kalorie (kcal)', d.kcal, goal?.kcalTarget, false, 0)}${r('Białko (g)', d.proteinG, goal?.proteinG)}${r('Węglowodany (g)', d.carbsG, goal?.carbsG)}
      ${r('… w tym cukry', d.sugarsG, goal ? lim.sugarMaxG : null, true)}${r('Tłuszcz (g)', d.fatG, goal?.fatG)}${r('… w tym nasycone', d.saturatedFatG, null, true)}
      ${r('Błonnik (g)', d.fiberG, goal?.fiberG)}${r('Sól (g)', d.saltG, goal ? lim.saltMaxG : null)}</tbody></table>`;
  };

  const macroDonut = (avg, pct, gpct) => html`<div class="donut-wrap">
    ${donut({ segments: MACRO.map(([k, , c]) => ({ label: k, value: avg[k] * (k === 'fatG' ? 9 : 4), color: c })), center: fmt.kcal(avg.kcal) })}
    <div class="stack">${MACRO.map(([k, l, c]) => html`<div><span class="dot" style="background:${c}"></span> <b>${l}</b>
      <div class="small muted num">${fmt.pct(pct[k])} kcal${gpct ? html` • cel ${fmt.pct(gpct[k])}` : ''} • śr. ${fmt.int(avg[k])} g</div></div>`)}</div></div>`;

  function render(s) {
    const g = s.goal;
    const parts = [];
    if (range === 'day') {
      const d = s.days[0];
      parts.push(html`<div class="card"><div class="card-title"><span>Podział kalorii na posiłki</span></div>
        <div class="donut-wrap">${donut({ segments: Object.entries(s.byMeal).map(([k, v], i) => ({ label: mealName(k), value: v.kcal, color: MEAL_COLORS[i % MEAL_COLORS.length] })), center: fmt.kcal(d.kcal) })}
        <div class="legend" style="flex-direction:column">${Object.entries(s.byMeal).map(([k, v], i) => html`<span><i class="dot" style="background:${MEAL_COLORS[i % MEAL_COLORS.length]}"></i>${mealName(k)}: ${fmt.kcal(v.kcal)}</span>`)}
          ${Object.keys(s.byMeal).length ? '' : html`<span>Brak wpisów w tym dniu</span>`}</div></div></div>`);
      parts.push(html`<div class="card"><div class="card-title"><span>Makroskładniki</span></div><msj-macro-bars id="s-macros"></msj-macro-bars></div>`);
      parts.push(html`<div class="card"><div class="card-title"><span>Wszystkie składniki</span></div>${nutrientTable(d, g)}</div>`);
    } else {
      const sm = s.summary;
      const goalKcal = g?.kcalTarget;
      parts.push(html`<div class="stat-grid">
        <div class="stat"><b class="num">${fmt.int(sm.avg.kcal)}</b><span>śr. kcal / dzień${sm.loggedDays ? '' : ' (brak danych)'}</span></div>
        <div class="stat"><b class="num">${sm.loggedDays}</b><span>dni z wpisami</span></div>
        <div class="stat"><b class="num">${sm.daysOnTarget}</b><span>dni w celu${goalKcal ? ` (≤ ${fmt.int(goalKcal)} kcal)` : ''}</span></div></div>`);
      parts.push(html`<div class="card">${metricSelect()}<div id="s-chart" style="margin-top:10px">${chartFor(s)}</div></div>`);
      parts.push(html`<div class="card"><div class="card-title"><span>Średni podział makro</span></div>${macroDonut(sm.avg, sm.macroPct, sm.goalMacroPct)}</div>`);
      if (range === 'month') {
        if (s.weights?.length) parts.push(html`<div class="card"><div class="card-title"><span>Waga w tym miesiącu</span></div>${lineChart({ points: s.weights.map((w) => ({ date: w.logDate, value: w.weightKg })), target: g?.targetWeightKg })}</div>`);
        const top = (title, list, key) => html`<div class="card"><div class="card-title"><span>${title}</span></div><div class="stack">${list.length ? list.map((p) => html`<div class="hbar"><span class="ellipsis">${p.name}${p.brand ? ` (${p.brand})` : ''}</span><b class="num">${key === 'count' ? `${p.count}×` : fmt.kcal(p.kcal)}</b>
          <div class="progress"><i style="width:${(key === 'count' ? p.count / list[0].count : p.kcal / list[0].kcal) * 100}%"></i></div></div>`) : html`<div class="empty">Brak danych</div>`}</div></div>`;
        parts.push(top('Najczęściej jedzone produkty', s.topProducts || [], 'count'));
        parts.push(top('Produkty z największą liczbą kalorii', s.topCalories || [], 'kcal'));
      }
    }
    $('#s-body', root).innerHTML = html`<div class="stack">${parts}</div>`.toString();
    if (range === 'day') $('#s-macros', root).setData({ totals: s.days[0], goal: g || {} });
    root._data = s;
  }

  function chartFor(s) {
    const lblEvery = range === 'month' ? 5 : 1;
    const lbl = (d) => (range === 'month' ? String(fmtDate.dayNum(d)) : fmtDate.weekday(d));
    if (metric === 'macros') {
      return html`<div class="legend" style="margin-bottom:6px">${MACRO.map(([, l, c]) => html`<span><i class="dot" style="background:${c}"></i>${l}</span>`)}</div>
        ${MACRO.map(([k, l]) => html`<div class="small muted">${l} (g)</div>${barChart({ height: 90, labelEvery: lblEvery, items: s.days.map((d) => ({ label: lbl(d.date), value: d[k], goal: d.goal?.[k], empty: !d.entries })) })}`)}`;
    }
    if (metric !== 'kcal') {
      const [name, goalFn] = NUTRIENTS[metric];
      return html`<div class="small muted">${name}</div>${barChart({ labelEvery: lblEvery, valueFmt: (v) => fmt.num(v, 0), items: s.days.map((d) => ({ label: lbl(d.date), value: d[metric], goal: goalFn(d.goal), empty: !d.entries })) })}`;
    }
    return html`<div class="legend" style="margin-bottom:6px"><span><i class="dot" style="background:var(--accent)"></i>W celu</span><span><i class="dot" style="background:var(--danger)"></i>Powyżej celu</span><span>┄ cel dzienny</span></div>
      ${barChart({ labelEvery: lblEvery, items: s.days.map((d) => ({ label: lbl(d.date), value: d.kcal, goal: d.goal?.kcalTarget, over: d.goal && d.kcal > d.goal.kcalTarget * 1.05, empty: !d.entries })) })}`;
  }

  const load = () => {
    $('#s-label', root).textContent = label();
    return swr(`/stats?range=${range}&date=${date}`, (s) => { if (alive) render(s); }).catch((e) => {
      $('#s-body', root).innerHTML = `<div class="notice err">${e.code === 'OFFLINE' ? 'Statystyki wymagają połączenia z internetem.' : e.message}</div>`;
    });
  };

  root.addEventListener('click', (e) => {
    const r = e.target.closest('[data-r]');
    if (r) { range = r.dataset.r; root.querySelectorAll('[data-r]').forEach((b) => b.setAttribute('aria-selected', String(b === r))); load(); return; }
    const n = e.target.closest('[data-n]');
    if (n) { shift(Number(n.dataset.n)); load(); }
  });
  root.addEventListener('change', (e) => {
    if (e.target.id === 's-metric' && root._data) { metric = e.target.value; render(root._data); }
  });
  load();
  return { el: root, destroy() { alive = false; } };
}
