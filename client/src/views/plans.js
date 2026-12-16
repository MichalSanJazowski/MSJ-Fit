// Plany treningowe: lista planów (bieganie / siła / masa) ze szczegółami oraz kalkulatory (tempo, prognoza, 1RM, talerze, tętno).
import { html, el, $, $$, icon, raw, openSheet } from '../lib/dom.js';
import { store } from '../store.js';
import { fmt } from '../lib/format.js';
import { parseNum } from '../ui/nutrition.js';
import { ageOn } from '@shared/vo2max.js';
import {
  RACES, KM_PER_MILE, paceFromTime, timeFromPace, distanceFromPace, speedKmh, predictTime, formatDuration, parseDuration,
  estimateOneRm, ONE_RM_FORMULAS, percentTable, strengthLevel, STRENGTH_STANDARDS, STRENGTH_LEVELS, STRENGTH_SHORT, platesPerSide, maxHrTanaka, hrZones,
} from '@shared/training.js';
import { PLANS, PLAN_DISCLAIMER, LEVELS, GOALS, planById } from '@shared/training-plans.js';

const FILTERS = [['all', 'Wszystkie'], ['run', 'Bieganie'], ['strength', 'Siła'], ['mass', 'Masa']];

export default function plans(ctx) {
  let tab = ctx?.query?.tab === 'calc' ? 'calc' : 'plans';
  let filter = 'all';
  let focusCalc = ctx?.query?.calc || '';
  const root = el('', 'div', 'page plans-page');

  // ——— Wspólne ———
  const chip = (t) => html`<span class="chip">${t}</span>`;
  const setTab = (t) => {
    tab = t;
    history.replaceState({}, '', t === 'calc' ? '/plans?tab=calc' : '/plans');
    render();
  };

  // ——— Lista planów ———
  function planCard(p) {
    return html`<button class="plan-card" type="button" data-plan="${p.id}" data-goal="${p.goal}">
      <span class="plan-ico">${icon(p.kind === 'run' ? 'run' : 'dumbbell', 26)}</span>
      <span class="plan-main"><b>${p.title}</b><small>${p.subtitle}</small>
        <span class="plan-chips">${chip(LEVELS[p.level])}${chip(`${p.weeks} tyg.`)}${chip(`${p.perWeek}×/tydz.`)}${chip(GOALS[p.goal])}</span></span>
      ${icon('chevR', 20)}</button>`;
  }

  function plansTab() {
    const list = PLANS.filter((p) => filter === 'all' || p.goal === filter);
    return html`<div class="seg" role="group" aria-label="Rodzaj planu">${FILTERS.map(([k, l]) => html`<button data-filter="${k}" aria-pressed="${k === filter}">${l}</button>`)}</div>
      <div class="plan-list">${list.map(planCard)}</div>
      <p class="disclaimer">${PLAN_DISCLAIMER}</p>`;
  }

  function openPlan(id) {
    const p = planById(id);
    if (!p) return;
    const accordion = p.kind === 'run'
      ? html`<h3 class="mini-title">Plan tydzień po tygodniu</h3><div class="acc">${p.plan.map((wk, i) => html`<div class="acc-item${i === 0 ? ' open' : ''}">
          <button class="acc-head" type="button" aria-expanded="${i === 0}"><span><b>Tydzień ${wk.week}</b> <small>${wk.focus}</small></span>${icon('chevD', 18)}</button>
          <div class="acc-body"><div class="acc-inner"><ol class="sessions">${wk.sessions.map((s) => html`<li>${s}</li>`)}</ol></div></div></div>`)}</div>
        <p class="tiny muted">Każdy trening zaczynaj od rozgrzewki (5–10 min), kończ spokojnym wychłodzeniem. Dni odpoczynku są częścią planu.</p>`
      : html`<h3 class="mini-title">Układ tygodnia</h3><p class="plan-schedule">${p.schedule}</p>
        ${p.days.map((d) => html`<div class="day-card"><div class="day-name">${d.name}</div>
          <table class="table gym-table"><thead><tr><th>Ćwiczenie</th><th>Serie</th><th>Powt.</th><th>Przerwa</th></tr></thead>
          <tbody>${d.exercises.map((e) => html`<tr><td>${e.name}${e.note ? html`<div class="tiny muted">${e.note}</div>` : ''}</td><td>${e.sets}</td><td>${e.reps}</td><td>${e.rest}</td></tr>`)}</tbody></table></div>`)}
        <h3 class="mini-title">Jak zwiększać obciążenia</h3><ul class="bullets">${p.progression.map((t) => html`<li>${t}</li>`)}</ul>`;
    const body = el(html`<div class="plan-detail">
      <div class="plan-chips">${chip(LEVELS[p.level])}${chip(`${p.weeks} tygodni`)}${chip(`${p.perWeek} treningi tygodniowo`)}${chip(GOALS[p.goal])}</div>
      <p>${p.summary}</p>
      <p class="muted small"><b>Dla kogo:</b> ${p.requirements}</p>
      ${accordion}
      <h3 class="mini-title">Wskazówki</h3><ul class="bullets">${p.tips.map((t) => html`<li>${t}</li>`)}</ul>
      <button class="btn block" type="button" data-to-calc="${p.kind === 'run' ? 'pace' : 'onerm'}">${icon('bolt', 18)} ${p.kind === 'run' ? 'Kalkulator tempa biegu' : 'Policz swoje ciężary (1RM)'}</button>
      <p class="disclaimer">${PLAN_DISCLAIMER}</p></div>`);
    const sheet = openSheet({ title: p.title, content: body, wide: true });
    body.addEventListener('click', (e) => {
      const h = e.target.closest('.acc-head');
      if (h) { const it = h.parentElement; const open = it.classList.toggle('open'); h.setAttribute('aria-expanded', String(open)); return; }
      const c = e.target.closest('[data-to-calc]');
      if (c) { focusCalc = c.dataset.toCalc; sheet.close(); setTab('calc'); }
    });
  }

  // ——— Kalkulatory ———
  const num = (card, name) => parseNum($(`[name="${name}"]`, card)?.value);
  const cardShell = (id, title, desc, inner) => html`<section class="card calc" id="calc-${id}" data-calc="${id}">
    <div class="card-title"><span>${title}</span></div><p class="muted small calc-desc">${desc}</p>${inner}<div class="calc-out" aria-live="polite"></div></section>`;
  const field = (label, name, attrs = '', unit = '') => html`<div class="field"><label>${label}<span class="input-unit"><input class="input" name="${name}" ${raw(attrs.includes('inputmode') ? '' : 'inputmode="decimal"')} autocomplete="off" ${raw(attrs)}>${unit ? html`<span>${unit}</span>` : ''}</span></label></div>`;
  const kv = (rows) => html`<div class="stat-grid">${rows.map(([v, l]) => html`<div class="stat"><b>${v}</b><span>${l}</span></div>`)}</div>`;
  const paceText = (s) => `${formatDuration(s)} /km`;

  // 1. Tempo / czas / dystans
  const paceCalc = {
    id: 'pace',
    html: () => cardShell('pace', 'Kalkulator tempa biegu', 'Wpisz dwie wartości, trzecia policzy się sama.', html`
      <div class="seg" role="group" aria-label="Co policzyć" data-mode>${[['pace', 'Tempo'], ['time', 'Czas'], ['dist', 'Dystans']].map(([k, l], i) => html`<button type="button" data-m="${k}" aria-pressed="${i === 0}">${l}</button>`)}</div>
      <div class="presets">${RACES.filter((r) => ['5k', '10k', 'half', 'full'].includes(r.key)).map((r) => html`<button type="button" class="chip btn-chip" data-km="${r.km}">${r.label}</button>`)}</div>
      <div class="calc-grid">${field('Dystans', 'dist', 'value="10"', 'km')}${field('Czas', 'time', 'placeholder="g:mm:ss" value="50:00"')}${field('Tempo', 'pace', 'placeholder="m:ss"', 'min/km')}</div>`),
    bind(card) {
      let mode = 'pace';
      const outputs = { pace: 'pace', time: 'time', dist: 'dist' };
      const upd = () => {
        for (const k of Object.keys(outputs)) { const i = $(`[name="${k}"]`, card); i.readOnly = k === mode; i.closest('.field').classList.toggle('is-out', k === mode); }
        let km = num(card, 'dist'); let t = parseDuration($('[name="time"]', card).value); let p = parseDuration($('[name="pace"]', card).value);
        if (mode === 'pace') { p = paceFromTime(km, t); if (p) $('[name="pace"]', card).value = formatDuration(p); }
        if (mode === 'time') { t = timeFromPace(km, p); if (t) $('[name="time"]', card).value = formatDuration(t); }
        if (mode === 'dist') { km = distanceFromPace(t, p); if (km) $('[name="dist"]', card).value = fmt.num(km, 2); }
        const out = $('.calc-out', card);
        if (!(p > 0)) { out.innerHTML = '<p class="muted small">Uzupełnij pozostałe pola.</p>'; return; }
        out.innerHTML = String(html`${kv([[paceText(p), 'tempo'], [`${fmt.num(speedKmh(p), 1)} km/h`, 'prędkość'], [`${formatDuration(p * KM_PER_MILE)} /mila`, 'tempo na milę']])}
          <h4 class="mini-title">Czasy na typowych dystansach w tym tempie</h4>
          <table class="table"><tbody>${RACES.filter((r) => ['1k', '5k', '10k', 'half', 'full'].includes(r.key)).map((r) => html`<tr><td>${r.label}</td><td>${formatDuration(p * r.km)}</td></tr>`)}</tbody></table>`);
      };
      card.addEventListener('input', upd);
      card.addEventListener('click', (e) => {
        const m = e.target.closest('[data-m]');
        if (m) { mode = m.dataset.m; $$('[data-m]', card).forEach((b) => b.setAttribute('aria-pressed', String(b === m))); upd(); return; }
        const k = e.target.closest('[data-km]');
        if (k) { $('[name="dist"]', card).value = fmt.num(Number(k.dataset.km), 2).replace(',', '.'); if (mode === 'dist') { mode = 'pace'; $$('[data-m]', card).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.m === 'pace'))); } upd(); }
      });
      upd();
    },
  };

  // 2. Prognoza wyników
  const predictCalc = {
    id: 'predict',
    html: () => cardShell('predict', 'Prognoza wyników na dystansach', 'Na podstawie ostatniego startu lub dobrego treningu przewidzimy czasy na innych dystansach (wzór Riegela).', html`
      <div class="calc-grid"><div class="field"><label>Twój wynik z dystansu<select class="input" name="race">${RACES.filter((r) => ['3k', '5k', '10k', 'half', 'full'].includes(r.key)).map((r) => html`<option value="${r.km}" ${r.key === '5k' ? 'selected' : ''}>${r.label}</option>`)}</select></label></div>
      ${field('Czas', 'time', 'placeholder="g:mm:ss" value="25:00"')}</div>`),
    bind(card) {
      const upd = () => {
        const km = Number($('[name="race"]', card).value);
        const t = parseDuration($('[name="time"]', card).value);
        const out = $('.calc-out', card);
        if (!(t > 0)) { out.innerHTML = '<p class="muted small">Wpisz czas w formacie g:mm:ss lub mm:ss.</p>'; return; }
        out.innerHTML = String(html`<table class="table"><thead><tr><th>Dystans</th><th>Czas</th><th>Tempo</th></tr></thead><tbody>${RACES.filter((r) => ['1k', '3k', '5k', '10k', 'half', 'full'].includes(r.key)).map((r) => {
          const pt = predictTime(km, t, r.km);
          return html`<tr><td>${r.label}</td><td><b>${formatDuration(pt)}</b></td><td>${formatDuration(pt / r.km)} /km</td></tr>`;
        })}</tbody></table><p class="tiny muted">Prognoza zakłada podobny poziom przygotowania do każdego dystansu. Na maraton potrzeba odpowiedniej bazy kilometrów.</p>`);
      };
      card.addEventListener('input', upd); card.addEventListener('change', upd); upd();
    },
  };

  // 3. 1RM
  const p0 = store.profile;
  const bw0 = store.me?.currentWeightKg;
  const oneRmCalc = {
    id: 'onerm',
    html: () => cardShell('onerm', 'Maksymalny ciężar (1RM)', 'Wpisz ciężar i liczbę powtórzeń z ostatniej ciężkiej serii. Policzymy szacowane maksimum na 1 powtórzenie, tabelę ciężarów roboczych i Twój poziom siły.', html`
      <div class="calc-grid"><div class="field"><label>Ćwiczenie<select class="input" name="lift">${Object.entries(STRENGTH_STANDARDS).map(([k, s]) => html`<option value="${k}">${s.label}</option>`)}</select></label></div>
      ${field('Ciężar', 'w', 'value="80"', 'kg')}${field('Powtórzenia (1–15)', 'reps', 'value="5" inputmode="numeric"')}${field('Twoja masa ciała', 'bw', `value="${bw0 ? fmt.num(bw0, 1).replace(',', '.') : ''}"`, 'kg')}</div>`),
    bind(card) {
      const upd = () => {
        const lift = $('[name="lift"]', card).value;
        const w = num(card, 'w'); const reps = Math.round(num(card, 'reps')); const bw = num(card, 'bw');
        const out = $('.calc-out', card);
        const r = estimateOneRm(w, reps);
        if (!r) { out.innerHTML = '<p class="muted small">Podaj ciężar oraz liczbę powtórzeń od 1 do 15 (przy większej liczbie wynik jest zbyt niedokładny).</p>'; return; }
        const vals = Object.values(r.byFormula);
        const lvl = strengthLevel(lift, p0?.sex, r.avg, bw);
        const std = STRENGTH_STANDARDS[lift][p0?.sex === 'female' ? 'female' : 'male'];
        out.innerHTML = String(html`<div class="onerm-hero"><span>Szacowane 1RM</span><b>${fmt.num(r.avg, 1)} kg</b><small>zakres z różnych wzorów: ${fmt.num(Math.min(...vals), 1)}–${fmt.num(Math.max(...vals), 1)} kg</small></div>
          ${lvl ? html`<div class="level-box"><div class="level-head"><b>${lvl.label}</b><span class="muted small">${fmt.num(lvl.ratio, 2)}× masy ciała</span></div>
            <p class="tiny muted">${lvl.label === 'Start' ? '' : 'Typowo: '}${lvl.hint}.</p>
            <div class="level-bar" role="img" aria-label="Poziom siły: ${lvl.label}">${STRENGTH_LEVELS.map((n, i) => html`<i class="${lvl.level > i ? 'on' : ''}" title="${n}"></i>`)}</div>
            <div class="level-labels">${STRENGTH_LEVELS.map((n, i) => html`<span class="${lvl.level === i + 1 ? 'on' : ''}">${STRENGTH_SHORT[i]}<small>${fmt.num(std[i], 2)}×</small></span>`)}</div>
            ${lvl.nextKg ? html`<p class="tiny muted">Do poziomu „${lvl.nextLabel}”: ok. ${lvl.nextKg} kg.</p>` : html`<p class="tiny muted">Poziom elitarny. Gratulacje!</p>`}</div>`
          : html`<p class="tiny muted">Podaj masę ciała, a ocenimy Twój poziom siły.</p>`}
          <h4 class="mini-title">Ciężary robocze</h4>
          <table class="table"><thead><tr><th>% 1RM</th><th>Ciężar</th><th>Ok. powtórzeń</th></tr></thead><tbody>${percentTable(r.avg).map((x) => html`<tr><td>${x.pct}%</td><td><b>${fmt.num(x.kg, 1)} kg</b></td><td>${x.reps ?? '20+'}</td></tr>`)}</tbody></table>
          <details class="formulas"><summary>Wyniki wg poszczególnych wzorów</summary><table class="table"><tbody>${Object.entries(r.byFormula).map(([k, v]) => html`<tr><td>${ONE_RM_FORMULAS[k].label}</td><td>${fmt.num(v, 1)} kg</td></tr>`)}</tbody></table></details>
          <p class="tiny muted">Szacunek jest tym dokładniejszy, im mniej powtórzeń (najlepiej 2–6). Próbę 1RM wykonuj tylko z asekuracją.</p>`);
      };
      card.addEventListener('input', upd); card.addEventListener('change', upd); upd();
    },
  };

  // 4. Talerze
  const platesCalc = {
    id: 'plates',
    html: () => cardShell('plates', 'Talerze na sztangę', 'Ile talerzy załadować po każdej stronie, żeby uzyskać docelowy ciężar.', html`
      <div class="calc-grid">${field('Ciężar docelowy', 'target', 'value="100"', 'kg')}<div class="field"><label>Sztanga<select class="input" name="bar"><option value="20">Olimpijska 20 kg</option><option value="15">Damska 15 kg</option><option value="10">Treningowa 10 kg</option></select></label></div></div>`),
    bind(card) {
      const COLORS = { 25: '#E5484D', 20: '#3E63DD', 15: '#E5B800', 10: '#30A46C', 5: '#8E8E93', 2.5: '#C9CCD1', 1.25: '#9AA0A6' };
      const upd = () => {
        const target = num(card, 'target'); const bar = Number($('[name="bar"]', card).value);
        const r = platesPerSide(target, bar);
        const out = $('.calc-out', card);
        if (!r) { out.innerHTML = `<p class="muted small">Ciężar docelowy musi być co najmniej równy ciężarowi sztangi (${bar} kg).</p>`; return; }
        const plate = (x) => html`<i class="plate" style="--h:${28 + x.plate * 3}px;--w:${x.plate >= 20 ? 22 : x.plate >= 10 ? 19 : x.plate >= 5 ? 15 : 12}px;background:${COLORS[x.plate]}" title="${x.plate} kg"><b>${fmt.num(x.plate, 2)}</b></i>`;
        const stack = r.plates.flatMap((x) => Array.from({ length: x.count }, () => x)); // od największego (przy środku) do najmniejszego
        out.innerHTML = String(html`<div class="barbell" role="img" aria-label="Sztanga z talerzami po obu stronach">
            <div class="bb-end left"><span class="bb-tip"></span>${[...stack].reverse().map(plate)}<span class="bb-collar"></span></div>
            <div class="bb-grip"><span>${fmt.num(target, 1)} kg</span></div>
            <div class="bb-end right"><span class="bb-collar"></span>${stack.map(plate)}<span class="bb-tip"></span></div></div>
          <p><b>Po każdej stronie:</b> ${r.plates.length ? r.plates.map((p) => `${p.count} × ${fmt.num(p.plate, 2)} kg`).join(' + ') : 'sama sztanga'}</p>
          ${r.rest > 0 ? html`<p class="tiny muted">Nie da się złożyć dokładnie tego ciężaru standardowymi talerzami; brakuje ${fmt.num(r.rest, 2)} kg.</p>` : ''}`);
      };
      card.addEventListener('input', upd); card.addEventListener('change', upd); upd();
    },
  };

  // 5. Strefy tętna
  const age0 = p0?.birthDate ? ageOn(p0.birthDate, store.selectedDate) : null;
  const hrCalc = {
    id: 'hr',
    html: () => cardShell('hr', 'Strefy tętna', 'Do planowania spokojnych biegów i treningów interwałowych. Podaj tętno spoczynkowe, a obliczymy strefy z tętna rezerwy (metoda Karvonena, dokładniejsza).', html`
      <div class="calc-grid">${field('Wiek', 'age', `value="${age0 ?? ''}" inputmode="numeric"`, 'lat')}${field('Tętno maksymalne', 'max', 'placeholder="auto"', 'bpm')}${field('Tętno spoczynkowe (opcjonalnie)', 'rest', 'placeholder="np. 58"', 'bpm')}</div>`),
    bind(card) {
      const upd = () => {
        const age = num(card, 'age'); let max = num(card, 'max'); const rest = num(card, 'rest');
        const out = $('.calc-out', card);
        if (!(max > 100)) { if (!(age >= 10 && age <= 90)) { out.innerHTML = '<p class="muted small">Podaj wiek albo własne tętno maksymalne.</p>'; return; } max = maxHrTanaka(age); }
        const zones = hrZones(max, rest);
        out.innerHTML = String(html`<p class="small">Tętno maksymalne: <b>${max} bpm</b> ${num(card, 'max') > 100 ? '' : html`<span class="muted">(szacunek wg wzoru Tanaki)</span>`}</p>
          <div class="zones">${zones.map((z) => html`<div class="zone z${z.n}"><span class="zone-n">${z.n}</span><span class="zone-main"><b>${z.label}</b><small>${z.hint}</small></span><span class="zone-bpm">${z.lo}–${z.hi}</span></div>`)}</div>`);
      };
      card.addEventListener('input', upd); upd();
    },
  };

  const CALCS = [paceCalc, predictCalc, oneRmCalc, platesCalc, hrCalc];
  function calcTab() {
    return html`<div class="calc-nav" role="group" aria-label="Przejdź do kalkulatora">${[['pace', 'Tempo'], ['predict', 'Prognoza'], ['onerm', '1RM'], ['plates', 'Talerze'], ['hr', 'Tętno']].map(([k, l]) => html`<a class="chip btn-chip" href="#calc-${k}" data-jump="${k}">${l}</a>`)}</div>
      ${CALCS.map((c) => c.html())}<p class="disclaimer">Wyniki kalkulatorów są szacunkowe i mają charakter pomocniczy.</p>`;
  }

  // ——— Render ———
  function render() {
    root.innerHTML = html`<div class="page-head"><h1>Plany</h1></div>
      <div class="seg" role="tablist" aria-label="Sekcje">${[['plans', 'Plany treningowe'], ['calc', 'Kalkulatory']].map(([k, l]) => html`<button role="tab" data-tab="${k}" aria-selected="${k === tab}">${l}</button>`)}</div>
      <div class="plans-body" id="plans-body">${tab === 'plans' ? plansTab() : calcTab()}</div>`.toString();
    if (tab === 'calc') {
      CALCS.forEach((c) => c.bind($(`#calc-${c.id}`, root)));
      if (focusCalc) { const t = $(`#calc-${focusCalc}`, root); focusCalc = ''; requestAnimationFrame(() => t?.scrollIntoView({ behavior: 'smooth', block: 'start' })); }
    }
  }

  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab]'); if (t) return setTab(t.dataset.tab);
    const f = e.target.closest('[data-filter]');
    if (f) { filter = f.dataset.filter; $('.plan-list', root).replaceWith(el(html`${plansTab()}`).querySelector('.plan-list')); $$('[data-filter]', root).forEach((b) => b.setAttribute('aria-pressed', String(b === f))); return; }
    const pc = e.target.closest('[data-plan]'); if (pc) return openPlan(pc.dataset.plan);
    const j = e.target.closest('[data-jump]');
    if (j) { e.preventDefault(); $(`#calc-${j.dataset.jump}`, root)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  });

  render();
  return root;
}
