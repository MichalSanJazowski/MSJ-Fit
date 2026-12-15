// Formularz celu (krok 5 onboardingu i „Zmień cel”): typ, ile kg, tempo + podgląd daty. Zwraca element z .getValue().
import { html, el } from '../lib/dom.js';
import { fmt, fmtDate } from '../lib/format.js';
import { GOAL } from '../lib/labels.js';
import { computePlan, DEFAULT_PACE, MAX_GAIN_PACE, PACES } from '@shared/nutrition-calc.js';
import { todayStr } from '../lib/dates.js';

/**
 * @param {object} o
 * @param {number} o.weightKg      obecna waga
 * @param {object} o.profile       { sex, birthDate, heightCm, bodyType, activityLevel } — do podglądu daty/ograniczeń
 * @param {object} [o.initial]     { goalType, targetWeightKg, paceKgWeek }
 * @param {(v:object)=>void} [o.onChange]
 */
export function goalForm({ weightKg, profile, initial = {}, onChange }) {
  const st = {
    goalType: initial.goalType || 'lose',
    deltaKg: initial.targetWeightKg ? Math.round(Math.abs(initial.targetWeightKg - weightKg) * 10) / 10 || 5 : 5,
    pace: initial.paceKgWeek || null,
  };
  const root = el('', 'div', 'stack');

  const target = () => (st.goalType === 'lose' ? weightKg - st.deltaKg : st.goalType === 'gain' ? weightKg + st.deltaKg : weightKg);
  const pace = () => (st.goalType === 'maintain' ? 0 : Math.min(st.pace ?? DEFAULT_PACE[st.goalType], st.goalType === 'gain' ? MAX_GAIN_PACE : 1));
  const valid = () => st.goalType === 'maintain' || (st.deltaKg >= 0.5 && st.deltaKg <= 100 && target() >= 35 && target() <= 300);

  const getValue = () => {
    const v = { goalType: st.goalType, valid: valid() };
    if (st.goalType !== 'maintain') {
      v.targetWeightKg = Math.round(target() * 10) / 10;
      v.paceKgWeek = pace();
    }
    if (v.valid && profile) v.plan = computePlan({ ...profile, weightKg, ...v, today: todayStr() });
    return v;
  };
  root.getValue = getValue;

  function render() {
    const v = getValue();
    const paces = st.goalType === 'gain' ? PACES.filter((p) => p <= MAX_GAIN_PACE) : PACES;
    root.innerHTML = html`
      <div class="tiles three" role="group" aria-label="Cel">
        ${Object.entries(GOAL).map(([k, g]) => html`<button type="button" class="tile" data-goal="${k}" aria-pressed="${st.goalType === k}"><span class="emoji">${g.emoji}</span>${g.label}</button>`)}
      </div>
      ${st.goalType === 'maintain' ? html`<p class="muted center">Będziemy dbać o to, żeby Twoja waga się nie zmieniała (${fmt.kg(weightKg)}).</p>` : html`
        <div class="field"><label for="g-delta">${st.goalType === 'lose' ? 'Ile kg chcesz schudnąć?' : 'Ile kg chcesz przytyć?'}</label>
          <div class="input-unit"><input class="input" id="g-delta" type="number" inputmode="decimal" min="0.5" max="100" step="0.5" value="${st.deltaKg}"><span>kg</span></div>
          <div class="field-error" role="alert">${st.deltaKg < 0.5 || st.deltaKg > 100 ? 'Podaj wartość od 0,5 do 100 kg' : (!v.valid ? 'Waga docelowa musi mieścić się w zakresie 35–300 kg' : '')}</div></div>
        <div class="center" style="font-size:1.3rem;font-weight:700">${fmt.kg(weightKg)} → ${v.valid ? fmt.kg(target()) : '—'}</div>
        <div class="field"><label>Tempo (kg na tydzień)</label>
          <div class="seg" role="group" aria-label="Tempo">${paces.map((p) => html`<button type="button" data-pace="${p}" aria-pressed="${pace() === p}">${fmt.num(p, 2)}</button>`)}</div></div>
        ${v.plan ? html`<div class="notice ${v.plan.limited ? 'warn' : ''}">
          ${v.plan.limited ? html`Ze względów bezpieczeństwa ograniczyliśmy tempo do ok. <b>${fmt.num(v.plan.effectivePace, 2)} kg/tydz.</b> (minimum ${fmt.int(v.plan.minKcal)} kcal dziennie). ` : ''}
          ${v.plan.etaDate ? html`Szacowana data osiągnięcia celu: <b>${fmtDate.long(v.plan.etaDate)}</b> (ok. ${fmt.int(Math.ceil(v.plan.weeks))} tyg.).` : 'Przy tym tempie nie da się bezpiecznie osiągnąć celu — wybierz inne ustawienia.'}</div>` : ''}`}`.toString();
  }

  root.addEventListener('click', (e) => {
    const g = e.target.closest('[data-goal]');
    const p = e.target.closest('[data-pace]');
    if (g) { st.goalType = g.dataset.goal; st.pace = null; render(); onChange?.(getValue()); }
    if (p) { st.pace = Number(p.dataset.pace); render(); onChange?.(getValue()); }
  });
  root.addEventListener('input', (e) => {
    if (e.target.id !== 'g-delta') return;
    st.deltaKg = parseFloat(e.target.value.replace(',', '.')) || 0;
    const pos = e.target.selectionStart;
    render();
    const input = root.querySelector('#g-delta');
    input.focus();
    try { input.setSelectionRange(pos, pos); } catch { /* type=number */ }
    onChange?.(getValue());
  });
  render();
  return root;
}
