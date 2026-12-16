// Zakładka Cele (§10): obecny cel, zmiana celu z podglądem, dziennik wagi + wykres, „Moje dane”.
import { html, el, $, icon, openSheet, toast, confirmDialog, debounce } from '../lib/dom.js';
import { api, swr, ApiError } from '../api.js';
import { store } from '../store.js';
import { fmt, fmtDate } from '../lib/format.js';
import { GOAL, ACTIVITY, BODY, SEX, DISCLAIMER } from '../lib/labels.js';
import { addDays, todayStr } from '../lib/dates.js';
import { goalForm } from '../ui/goal-form.js';
import { lineChart } from '../ui/charts.js';
import { parseNum } from '../ui/nutrition.js';

/** Udział makro w kaloriach z makro (białko i węglowodany 4 kcal/g, tłuszcz 9 kcal/g), w %. */
const macroPct = (p) => {
  const k = 4 * p.proteinG + 4 * p.carbsG + 9 * p.fatG || 1;
  return { p: Math.round((4 * p.proteinG / k) * 100), c: Math.round((4 * p.carbsG / k) * 100), f: Math.round((9 * p.fatG / k) * 100) };
};

const RANGES = [['week', 'Tydzień', 7], ['month', 'Miesiąc', 31], ['quarter', '3 mies.', 92], ['year', 'Rok', 366]];

export default function goals() {
  let bundle = null;
  let weights = [];
  let range = 'month';
  let alive = true;
  const root = el('<div class="skeleton"></div>', 'div', 'page');

  async function refreshAll() {
    const [b, w] = await Promise.all([api.get('/goals/current'), api.get('/weights')]);
    bundle = b; weights = w.weights;
    store.patchMe({ goal: b.goal, plan: b.plan, currentWeightKg: b.currentWeightKg, progress: b.progress, reached: b.reached });
    if (alive) render();
  }

  function render() {
    const { goal: g, plan, currentWeightKg: cur, progress, reached } = bundle;
    const p = store.profile;
    const from = addDays(todayStr(), -RANGES.find((r) => r[0] === range)[2]);
    const pts = weights.filter((w) => w.logDate >= from).map((w) => ({ date: w.logDate, value: w.weightKg }));
    root.innerHTML = html`
      <div class="page-head"><h1>Cele</h1></div>
      <section class="card">
        <div class="card-title"><span>${GOAL[g.goalType].emoji} Obecny cel: ${GOAL[g.goalType].label.toLowerCase()}</span><button class="btn small" data-change>Zmień cel</button></div>
        <div class="weight-now">
          <div><span class="muted small">Twoja waga${weights.length ? ` • ${fmtDate.short(weights[weights.length - 1].logDate)}` : ''}</span><b class="num weight-now-val">${fmt.kg(cur)}</b></div>
          <button class="btn primary" data-add-weight>${icon('plus', 18)} Zapisz wagę</button>
        </div>
        <div class="row between" style="margin-bottom:8px"><span class="num muted small">start ${fmt.kg(g.startWeightKg)}</span><span class="num muted small">cel ${fmt.kg(g.targetWeightKg)}</span></div>
        ${progress === null ? '' : html`<div class="progress" role="progressbar" aria-valuenow="${Math.round(progress * 100)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${progress * 100}%"></i></div>
          <div class="small muted" style="margin-top:6px">${fmt.pct(progress * 100)} drogi do celu</div>`}
        <div class="stat-grid" style="margin-top:12px">
          <div class="stat"><b class="num">${fmt.int(g.kcalTarget)}</b><span>kcal dziennie</span></div>
          ${g.goalType === 'maintain' ? '' : html`<div class="stat"><b class="num">${fmt.num(plan.effectivePace, 2)}</b><span>kg / tydzień</span></div>`}
          ${plan.etaDate && !reached ? html`<div class="stat"><b>${fmtDate.short(plan.etaDate)}</b><span>szacowana data celu</span></div>` : ''}</div>
        ${plan.limited ? html`<div class="notice warn" style="margin-top:10px">Tempo ograniczone do bezpiecznego minimum kalorii (${fmt.int(plan.minKcal)} kcal).</div>` : ''}
        ${reached ? html`<div class="notice" style="margin-top:10px">🎉 <b>Gratulacje — osiągnięto wagę docelową!</b> Czy przejść na utrzymanie wagi?
          <div class="row" style="margin-top:8px"><button class="btn primary small" data-maintain>Przejdź na „utrzymać”</button></div></div>` : ''}
      </section>

      <section class="card">
        <div class="card-title"><span>Makroskładniki dziennie ${html`<span class="chip tiny">${plan.macroManual ? 'ustawione ręcznie' : 'automatycznie'}</span>`}</span><button class="btn small" data-macros>${icon('edit', 16)} Dostosuj</button></div>
        <div class="summary-macros"><div><b class="c-protein">${fmt.int(plan.proteinG)} g</b><span class="tiny muted">Białko • ${macroPct(plan).p}%</span></div>
          <div><b class="c-carbs">${fmt.int(plan.carbsG)} g</b><span class="tiny muted">Węgl. • ${macroPct(plan).c}%</span></div>
          <div><b class="c-fat">${fmt.int(plan.fatG)} g</b><span class="tiny muted">Tłuszcz • ${macroPct(plan).f}%</span></div></div>
        <p class="tiny muted" style="margin-top:8px">${plan.macroManual ? 'Używamy Twoich wartości — nie zmieniają się przy zmianie wagi. Kalorie celu liczą się nadal automatycznie.' : 'Policzone z kalorii celu i Twojej sylwetki. Możesz ustawić własne wartości.'}</p>
      </section>

      <section class="card">
        <div class="card-title"><span>Dziennik wagi</span><button class="btn small primary" data-add-weight>${icon('plus', 16)} Dodaj pomiar</button></div>
        <div class="seg" role="tablist">${RANGES.map(([k, l]) => html`<button data-range="${k}" aria-selected="${k === range}" role="tab">${l}</button>`)}</div>
        <div style="margin-top:10px">${pts.length ? lineChart({ points: pts, target: g.targetWeightKg }) : html`<div class="empty">Brak pomiarów w tym okresie.</div>`}</div>
        <div class="list" style="margin-top:8px">${[...weights].reverse().slice(0, 12).map((w) => html`<div class="list-item"><div class="grow">${fmtDate.long(w.logDate)}</div><b class="num">${fmt.kg(w.weightKg)}</b>
          <button class="icon-btn sm" data-del-weight="${w.id}" aria-label="Usuń pomiar z ${w.logDate}">${icon('trash', 18)}</button></div>`)}</div>
      </section>

      <section class="card">
        <div class="card-title"><span>Moje dane</span><button class="btn small" data-edit-data>${icon('edit', 16)} Edytuj</button></div>
        <div class="stat-grid"><div class="stat"><b>${SEX[p.sex]}</b><span>płeć</span></div>
          <div class="stat"><b>${fmt.num(p.heightCm, 0)} cm</b><span>wzrost</span></div>
          <div class="stat"><b>${ACTIVITY[p.activityLevel].label}</b><span>aktywność</span></div>
          <div class="stat"><b>${BODY[p.bodyType].label}</b><span>sylwetka</span></div></div>
        <p class="tiny muted" style="margin-top:8px">Zmiana tych danych automatycznie przelicza dzienny cel kalorii i makro.</p>
      </section>
      <p class="disclaimer">${DISCLAIMER}</p>`.toString();
  }

  // ——— Zmiana celu z podglądem nowego celu dziennego ———
  function openChange() {
    const cur = bundle.currentWeightKg;
    const g = bundle.goal;
    const body = el('', 'div', 'stack');
    const slot = el('', 'div');
    const prev = el('', 'div');
    const save = el('<button class="btn primary block" disabled>Zapisz cel</button>');
    body.append(slot, prev, save);
    const sheet = openSheet({ title: 'Zmień cel', content: body });
    let value = null;
    const p = store.profile;
    const showPreview = debounce(async () => {
      if (!value?.valid) { prev.innerHTML = ''; save.disabled = true; return; }
      try {
        const { plan } = await api.post('/goals/preview', { goalType: value.goalType, ...(value.targetWeightKg ? { targetWeightKg: value.targetWeightKg, paceKgWeek: value.paceKgWeek } : {}) });
        prev.innerHTML = html`<div class="card" style="background:var(--card-2)"><div class="small muted">Nowy dzienny cel</div><div class="summary-kcal num" style="font-size:2rem">${fmt.int(plan.kcalTarget)} kcal</div>
          <div class="summary-macros" style="margin-top:8px"><div><b class="c-protein">${fmt.int(plan.proteinG)} g</b><span class="tiny muted">Białko</span></div><div><b class="c-carbs">${fmt.int(plan.carbsG)} g</b><span class="tiny muted">Węgl.</span></div><div><b class="c-fat">${fmt.int(plan.fatG)} g</b><span class="tiny muted">Tłuszcz</span></div></div></div>`.toString();
        save.disabled = false;
      } catch (err) {
        prev.innerHTML = `<div class="notice err">${err instanceof ApiError ? Object.values(err.fields || {})[0] || err.message : 'Błąd'}</div>`;
        save.disabled = true;
      }
    }, 250);
    const gf = goalForm({ weightKg: cur, profile: { sex: p.sex, birthDate: p.birthDate, heightCm: p.heightCm, bodyType: p.bodyType, activityLevel: p.activityLevel },
      initial: { goalType: g.goalType === 'maintain' ? 'lose' : g.goalType, targetWeightKg: g.goalType === 'maintain' ? undefined : g.targetWeightKg, paceKgWeek: g.paceKgWeek || undefined },
      onChange: (v) => { value = v; showPreview(); } });
    slot.append(gf);
    value = gf.getValue(); showPreview();
    save.addEventListener('click', async () => {
      save.disabled = true;
      try {
        await api.post('/goals', { goalType: value.goalType, ...(value.targetWeightKg ? { targetWeightKg: value.targetWeightKg, paceKgWeek: value.paceKgWeek } : {}) });
        toast('Cel zapisany', 'ok');
        sheet.close();
        await refreshAll();
      } catch (err) { toast(err.message, 'error'); save.disabled = false; }
    });
  }

  /** Ręczne ustawienie dziennych makro (g) z podglądem sumy kalorii względem celu. */
  function openMacros() {
    const plan = bundle.plan;
    const target = bundle.goal.kcalTarget;
    const body = el(html`<form class="stack">
      <p class="muted small">Ustaw własne dzienne wartości w gramach. Cel kalorii (${fmt.int(target)} kcal) zostaje bez zmian.</p>
      <div class="grid3">
        <div class="field"><label for="m-p" class="c-protein">Białko</label><div class="input-unit"><input class="input" id="m-p" type="number" inputmode="numeric" min="0" max="600" step="1" value="${plan.proteinG}"><span>g</span></div></div>
        <div class="field"><label for="m-c" class="c-carbs">Węglowodany</label><div class="input-unit"><input class="input" id="m-c" type="number" inputmode="numeric" min="0" max="1500" step="1" value="${plan.carbsG}"><span>g</span></div></div>
        <div class="field"><label for="m-f" class="c-fat">Tłuszcz</label><div class="input-unit"><input class="input" id="m-f" type="number" inputmode="numeric" min="0" max="500" step="1" value="${plan.fatG}"><span>g</span></div></div>
      </div>
      <div class="macro-sum" id="m-sum" aria-live="polite"></div>
      <div class="row"><button class="btn small" type="button" data-fit>Dopasuj węglowodany do kalorii</button>${plan.macroManual ? html`<button class="btn small" type="button" data-auto>Przywróć automatyczne</button>` : ''}</div>
      <div class="form-error" role="alert"></div><button class="btn primary block" type="submit">Zapisz makro</button></form>`);
    const sheet = openSheet({ title: 'Dostosuj makro', content: body });
    const val = (id) => { const n = parseNum($(id, body).value); return Number.isFinite(n) ? Math.round(n) : 0; };
    const sum = () => {
      const p = val('#m-p'), c = val('#m-c'), f = val('#m-f');
      const kcal = 4 * p + 4 * c + 9 * f, diff = kcal - target;
      const off = Math.abs(diff) > target * 0.1;
      const box = $('#m-sum', body);
      box.className = `macro-sum ${off ? 'warn' : 'ok'}`;
      box.innerHTML = html`<b class="num">${fmt.int(kcal)} kcal</b> z makro <span class="muted">• cel ${fmt.int(target)} kcal (${diff >= 0 ? '+' : '−'}${fmt.int(Math.abs(diff))})</span>
        ${off ? html`<div class="tiny">Suma makro odbiega od celu o ponad 10% — kalorie z makro nie będą zgadzać się z celem.</div>` : ''}`.toString();
    };
    sum();
    body.addEventListener('input', sum);
    body.addEventListener('click', async (e) => {
      if (e.target.closest('[data-fit]')) { $('#m-c', body).value = Math.max(0, Math.round((target - 4 * val('#m-p') - 9 * val('#m-f')) / 4)); sum(); return; }
      if (e.target.closest('[data-auto]')) {
        try { await api.del('/goals/macros'); toast('Przywrócono makro automatyczne', 'ok'); sheet.close(); await refreshAll(); } catch (err) { toast(err.message, 'error'); }
      }
    });
    body.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api.put('/goals/macros', { proteinG: val('#m-p'), carbsG: val('#m-c'), fatG: val('#m-f') });
        toast('Zapisano makro', 'ok'); sheet.close(); await refreshAll();
      } catch (err) { $('.form-error', body).textContent = Object.values(err.fields || {})[0] || (err.code === 'OFFLINE' ? 'Brak połączenia z serwerem.' : err.message); }
    });
  }

  function openWeight() {
    const body = el(html`<form class="stack"><div class="field"><label for="w-kg">Waga</label><div class="input-unit"><input class="input" id="w-kg" type="number" inputmode="decimal" min="35" max="300" step="0.1" value="${bundle.currentWeightKg}" required><span>kg</span></div></div>
      <div class="field"><label for="w-date">Data</label><input class="input" id="w-date" type="date" value="${todayStr()}" max="${todayStr()}" required></div>
      <div class="form-error" role="alert"></div><button class="btn primary block" type="submit">Zapisz</button></form>`);
    const sheet = openSheet({ title: 'Dodaj pomiar wagi', content: body });
    body.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api.post('/weights', { logDate: $('#w-date', body).value, weightKg: parseNum($('#w-kg', body).value) });
        sheet.close(); toast('Zapisano pomiar', 'ok'); await refreshAll();
      } catch (err) { $('.form-error', body).textContent = Object.values(err.fields || {})[0] || (err.code === 'OFFLINE' ? 'Brak połączenia z serwerem.' : err.message); }
    });
  }

  function openData() {
    const p = store.profile;
    const body = el(html`<form class="stack">
      <div class="field"><label for="d-s">Płeć</label><select class="input" id="d-s">${Object.entries(SEX).map(([k, l]) => html`<option value="${k}" ${k === p.sex ? 'selected' : ''}>${l}</option>`)}</select></div>
      <div class="field"><label for="d-h">Wzrost (cm)</label><input class="input" id="d-h" type="number" min="120" max="230" step="1" value="${p.heightCm}"></div>
      <div class="field"><label for="d-a">Poziom aktywności</label><select class="input" id="d-a">${Object.entries(ACTIVITY).map(([k, a]) => html`<option value="${k}" ${k === p.activityLevel ? 'selected' : ''}>${a.label} — ${a.desc}</option>`)}</select></div>
      <div class="field"><label for="d-b">Typ sylwetki</label><select class="input" id="d-b">${Object.entries(BODY).map(([k, b]) => html`<option value="${k}" ${k === p.bodyType ? 'selected' : ''}>${b.label}</option>`)}</select></div>
      <div class="form-error" role="alert"></div><button class="btn primary block" type="submit">Zapisz i przelicz cele</button></form>`);
    const sheet = openSheet({ title: 'Moje dane', content: body });
    body.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const me = await api.patch('/profile', { sex: $('#d-s', body).value, heightCm: parseNum($('#d-h', body).value), activityLevel: $('#d-a', body).value, bodyType: $('#d-b', body).value });
        store.setMe(me);
        sheet.close(); toast(me.goalChanged ? `Nowy cel dzienny: ${fmt.kcal(me.goal.kcalTarget)}` : 'Zapisano', 'ok'); await refreshAll();
      } catch (err) { $('.form-error', body).textContent = Object.values(err.fields || {})[0] || err.message; }
    });
  }

  root.addEventListener('click', async (e) => {
    if (e.target.closest('[data-change]')) return openChange();
    if (e.target.closest('[data-macros]')) return openMacros();
    if (e.target.closest('[data-add-weight]')) return openWeight();
    if (e.target.closest('[data-edit-data]')) return openData();
    const r = e.target.closest('[data-range]');
    if (r) { range = r.dataset.range; return render(); }
    if (e.target.closest('[data-maintain]')) {
      try { await api.post('/goals', { goalType: 'maintain' }); toast('Przechodzimy na utrzymanie wagi', 'ok'); await refreshAll(); } catch (err) { toast(err.message, 'error'); }
      return;
    }
    const d = e.target.closest('[data-del-weight]');
    if (d && await confirmDialog('Usunąć ten pomiar wagi?', { ok: 'Usuń', danger: true })) {
      try { await api.del(`/weights/${d.dataset.delWeight}`); await refreshAll(); } catch (err) { toast(err.code === 'LAST_WEIGHT' ? 'Nie można usunąć jedynego pomiaru' : err.message, 'error'); }
    }
  });

  swr('/goals/current').then(async (b) => { bundle = b; try { weights = (await swr('/weights')).weights; } catch { weights = []; } if (alive) render(); })
    .catch((err) => { root.innerHTML = `<div class="notice err">${err.code === 'OFFLINE' ? 'Ten ekran wymaga połączenia z internetem.' : err.message}</div>`; });
  return { el: root, destroy() { alive = false; } };
}
