// Kreator onboardingu (§2): 7 kroków, jeden temat na ekran. Dane trzymane w sessionStorage do zapisu na końcu.
import { html, el, $, toast } from '../lib/dom.js';
import { api, ApiError } from '../api.js';
import { store } from '../store.js';
import { go } from '../router.js';
import { goalForm } from '../ui/goal-form.js';
import { ACTIVITY, BODY, DISCLAIMER, SEX } from '../lib/labels.js';
import { GENRES } from '../music/genres.js';
import { player } from '../music/player.js';
import { fmt, fmtDate } from '../lib/format.js';
import { addDays, todayStr, getTimeZone } from '../lib/dates.js';
import { ageFromBirthDate, computePlan } from '@shared/nutrition-calc.js';
import '../components/msj-avatar.js';

const KEY = 'msj.onboarding';
const STEPS = 7;

const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { return {}; } };

export default function onboarding() {
  const saved = load();
  // muzyka domyślnie włączona (gatunek Pop); „Nie chcę słuchać muzyki” to świadomy wybór użytkownika
  const st = { step: saved.step || 1, d: saved.d || { musicGenre: 'pop', healthConsent: false } };
  const save = () => sessionStorage.setItem(KEY, JSON.stringify(st));
  const root = el('', 'div', 'wizard');
  let gf = null; // formularz celu (krok 5)

  const maxBirth = addDays(todayStr(), -365 * 18 - 5);
  const bodyOk = () => ageFromBirthDate(st.d.birthDate || '2999-01-01') >= 18;

  const valid = {
    1: () => Boolean(st.d.sex),
    2: () => bodyOk() && st.d.heightCm >= 120 && st.d.heightCm <= 230 && st.d.weightKg >= 35 && st.d.weightKg <= 300,
    3: () => Boolean(st.d.bodyType),
    4: () => Boolean(st.d.activityLevel),
    5: () => Boolean(st.d.goalType) && (st.d.goalType === 'maintain' || st.d.targetWeightKg),
    6: () => st.d.musicGenre !== undefined,
    7: () => st.d.healthConsent === true,
  };

  const plan = () => computePlan({ ...st.d, today: todayStr() });

  const titles = {
    1: 'Jaka jest Twoja płeć?', 2: 'Kilka danych o Tobie', 3: 'Jaki typ sylwetki Ci odpowiada?', 4: 'Jak aktywny jesteś na co dzień?',
    5: 'Jaki jest Twój cel?', 6: 'Jaką muzykę lubisz?', 7: 'Twój plan jest gotowy',
  };

  function body() {
    const d = st.d;
    switch (st.step) {
      case 1: return html`<p class="muted">Potrzebujemy tego do wzoru na zapotrzebowanie kalorii i doboru sylwetki.</p>
        <div class="tiles">${Object.entries(SEX).map(([k, l]) => html`<button class="tile" data-set="sex" data-v="${k}" aria-pressed="${d.sex === k}"><span class="emoji">${k === 'female' ? '👩' : '👨'}</span>${l}</button>`)}</div>`;
      case 2: return html`
        <div class="field"><label for="o-birth">Data urodzenia</label><input class="input" id="o-birth" type="date" max="${maxBirth}" min="1920-01-01" value="${d.birthDate || ''}">
          <div class="field-error" id="e-birth">${d.birthDate && !bodyOk() ? 'Aplikacja jest dla osób, które ukończyły 18 lat.' : ''}</div></div>
        <div class="grid2">
          <div class="field"><label for="o-height">Wzrost</label><div class="input-unit"><input class="input" id="o-height" type="number" inputmode="numeric" min="120" max="230" step="1" value="${d.heightCm ?? ''}"><span>cm</span></div></div>
          <div class="field"><label for="o-weight">Waga</label><div class="input-unit"><input class="input" id="o-weight" type="number" inputmode="decimal" min="35" max="300" step="0.1" value="${d.weightKg ?? ''}"><span>kg</span></div></div>
        </div><p class="muted small">Wzrost 120–230 cm, waga 35–300 kg. Wzrost jest potrzebny do policzenia BMR.</p>`;
      case 3: return html`<div class="tiles">${Object.entries(BODY).map(([k, b]) => html`<button class="tile" data-set="bodyType" data-v="${k}" aria-pressed="${d.bodyType === k}">
        <msj-avatar sex="${d.sex || 'male'}" body="${k}" width="56" frame="2"></msj-avatar>${b.label}</button>`)}</div>`;
      case 4: return html`<div class="stack">${Object.entries(ACTIVITY).map(([k, a]) => html`<button class="tile tile-wide" data-set="activityLevel" data-v="${k}" aria-pressed="${d.activityLevel === k}"><div class="grow"><div>${a.label}</div><small>${a.desc}</small></div></button>`)}</div>`;
      case 5: return html`<div id="goal-slot"></div>`;
      case 6: return html`<div class="tiles three">${GENRES.map((g) => html`<button class="tile" data-set="musicGenre" data-v="${g.key}" aria-pressed="${d.musicGenre === g.key}"><span class="emoji">${g.emoji}</span>${g.label}</button>`)}
        <button class="tile" style="grid-column:1/-1" data-set="musicGenre" data-v="" aria-pressed="${d.musicGenre === null}"><span class="emoji">🔇</span>Nie chcę słuchać muzyki</button></div>`;
      case 7: {
        const p = plan();
        return html`<div class="summary-kcal num">${fmt.int(p.kcalTarget)} <span class="small muted">kcal / dzień</span></div>
          <div class="summary-macros"><div><b class="c-protein">${fmt.int(p.proteinG)} g</b><span class="small muted">Białko</span></div>
            <div><b class="c-carbs">${fmt.int(p.carbsG)} g</b><span class="small muted">Węglowodany</span></div>
            <div><b class="c-fat">${fmt.int(p.fatG)} g</b><span class="small muted">Tłuszcz</span></div></div>
          <p class="muted center small">BMR ${fmt.int(p.bmr)} kcal • zapotrzebowanie (TDEE) ${fmt.int(p.tdee)} kcal${p.etaDate ? html` • cel: ${fmtDate.long(p.etaDate)}` : ''}</p>
          ${p.limited ? html`<div class="notice warn">Tempo zostało ograniczone do ${fmt.num(p.effectivePace, 2)} kg/tydz. (bezpieczne minimum ${fmt.int(p.minKcal)} kcal).</div>` : ''}
          <label class="check"><input type="checkbox" id="o-consent" ${d.healthConsent ? 'checked' : ''}>
            <span>Wyrażam wyraźną zgodę na przetwarzanie moich danych o zdrowiu (waga, dieta) w celu działania aplikacji. Zgodę mogę wycofać, usuwając konto. <a href="/privacy" target="_blank">Polityka prywatności</a></span></label>
          <div class="form-error" id="o-error" role="alert"></div>
          <p class="disclaimer">${DISCLAIMER}</p>`;
      }
      default: return '';
    }
  }

  function render() {
    save();
    root.innerHTML = html`
      <div class="wizard-top">
        ${st.step > 1 ? html`<button class="icon-btn" data-back aria-label="Wstecz">‹</button>` : ''}
        <div class="progress" role="progressbar" aria-valuemin="1" aria-valuemax="${STEPS}" aria-valuenow="${st.step}"><i style="width:${(st.step / STEPS) * 100}%"></i></div>
        <span class="small muted">${st.step}/${STEPS}</span>
      </div>
      <h1>${titles[st.step]}${st.step === 1 && store.user ? `, ${store.user.displayName}` : ''}</h1>
      <div class="wizard-body">${body()}</div>
      <div class="wizard-foot"><button class="btn primary" data-next ${valid[st.step]() ? '' : 'disabled'}>${st.step === STEPS ? 'Zaczynamy' : 'Dalej'}</button></div>`.toString();

    if (st.step === 5) {
      gf = goalForm({
        weightKg: st.d.weightKg,
        profile: { sex: st.d.sex, birthDate: st.d.birthDate, heightCm: st.d.heightCm, bodyType: st.d.bodyType, activityLevel: st.d.activityLevel },
        initial: st.d.goalType ? { goalType: st.d.goalType, targetWeightKg: st.d.targetWeightKg, paceKgWeek: st.d.paceKgWeek } : {},
        onChange: syncGoal,
      });
      $('#goal-slot', root).replaceWith(gf);
      syncGoal(gf.getValue());
    }
  }

  function syncGoal(v) {
    st.d.goalType = v.goalType;
    st.d.targetWeightKg = v.targetWeightKg;
    st.d.paceKgWeek = v.paceKgWeek;
    st.d.goalValid = v.valid;
    save();
    const btn = $('[data-next]', root);
    if (btn) btn.disabled = !v.valid;
  }

  const refreshNext = () => { const b = $('[data-next]', root); if (b) b.disabled = !valid[st.step]() || (st.step === 5 && !st.d.goalValid); };

  async function finish() {
    const btn = $('[data-next]', root);
    btn.disabled = true;
    const err = $('#o-error', root);
    try {
      const d = st.d;
      const payload = {
        sex: d.sex, birthDate: d.birthDate, heightCm: d.heightCm, weightKg: d.weightKg, bodyType: d.bodyType,
        activityLevel: d.activityLevel, goalType: d.goalType, musicGenre: d.musicGenre, healthConsent: true,
        timezone: getTimeZone(),
        ...(d.goalType !== 'maintain' ? { targetWeightKg: d.targetWeightKg, paceKgWeek: d.paceKgWeek } : {}),
      };
      await api.put('/onboarding', payload);
      sessionStorage.removeItem(KEY);
      store.setMe(await api.get('/me'));
      // muzyka startuje od razu po rejestracji (kliknięcie „Zakończ” to gest użytkownika), chyba że wybrano „Nie chcę słuchać muzyki”
      if (d.musicGenre) player.setGenre(d.musicGenre, { autoplay: true }).catch(() => {});
      go('/', { replace: true });
    } catch (e) {
      const msg = e instanceof ApiError ? (Object.values(e.fields || {})[0] || e.message) : 'Nie udało się zapisać. Spróbuj ponownie.';
      if (err) err.textContent = msg;
      toast(msg, 'error');
      btn.disabled = false;
    }
  }

  root.addEventListener('click', (e) => {
    const set = e.target.closest('[data-set]');
    if (set) {
      const v = set.dataset.v;
      st.d[set.dataset.set] = set.dataset.set === 'musicGenre' && v === '' ? null : v;
      render();
      return;
    }
    if (e.target.closest('[data-back]')) { st.step -= 1; render(); return; }
    if (e.target.closest('[data-next]')) {
      if (st.step === STEPS) return finish();
      st.step += 1; render();
    }
  });
  root.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'o-birth') st.d.birthDate = t.value;
    if (t.id === 'o-height') st.d.heightCm = t.value === '' ? undefined : Number(t.value);
    if (t.id === 'o-weight') st.d.weightKg = t.value === '' ? undefined : Number(String(t.value).replace(',', '.'));
    if (t.id === 'o-consent') st.d.healthConsent = t.checked;
    if (t.id === 'o-birth') { const m = $('#e-birth', root); if (m) m.textContent = t.value && !bodyOk() ? 'Aplikacja jest dla osób, które ukończyły 18 lat.' : ''; }
    save();
    refreshNext();
  });

  render();
  return root;
}
