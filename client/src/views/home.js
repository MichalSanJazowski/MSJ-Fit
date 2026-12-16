// Strona główna (§4): sylwetka + pierścień kalorii, paski makro, skrót posiłków; na webie dwie kolumny.
import { html, el, $ } from '../lib/dom.js';
import { swr } from '../api.js';
import { store } from '../store.js';
import { go } from '../router.js';
import { fmt, fmtDate } from '../lib/format.js';
import { BODY, DISCLAIMER } from '../lib/labels.js';
import { dateSwitch } from '../ui/date-switch.js';
import { barChart } from '../ui/charts.js';
import { offlineEvents } from '../offline.js';
import { openEntrySheet } from '../ui/entry-sheet.js';
import { weekStart } from '../lib/dates.js';
import { installBanner } from '../lib/install.js';
import { activityPanel } from '../ui/activity-panel.js';
import { openBodyPicker } from '../ui/body-picker.js';
import { openAvatarViewer } from '../ui/avatar-viewer.js';
import { achievementsCard } from '../ui/achievements.js';
import { dayActivitiesCard } from '../ui/day-activities.js';
import '../components/msj-avatar.js';
import '../components/msj-kcal-ring.js';
import '../components/msj-macro-bars.js';
import '../components/msj-meal-card.js';

export default function home() {
  const p = store.profile;
  const root = el('', 'div', 'page');
  root.innerHTML = html`
    <div class="page-head"><h1>Cześć, ${store.user.displayName}</h1></div>
    <div id="date-slot"></div>
    <div class="cols three">
      <div class="stack">
        <div class="card">
          <div class="hero">
            <div class="avatar-box">
              <msj-avatar sex="${p.sex}" body="${p.bodyType}" width="100"></msj-avatar>
              <button class="avatar-label" type="button" id="body-btn" aria-haspopup="dialog">Sylwetka: ${BODY[p.bodyType].short} ✎</button>
            </div>
            <msj-kcal-ring id="ring"></msj-kcal-ring>
          </div>
        </div>
        <div class="card"><msj-macro-bars id="macros"></msj-macro-bars></div>
        <p class="disclaimer only-wide">${DISCLAIMER}</p>
      </div>
      <div class="stack">
        <div class="meal-grid" id="meals"></div>
        <div class="card flush only-wide" id="day-list"></div>
        <div class="card only-wide"><div class="card-title"><span>Ostatnie 7 dni</span><a class="small" href="/stats">Statystyki</a></div><div id="mini-week"></div></div>
      </div>
      <div class="stack" id="activity-slot"></div>
      <div class="stack" id="fitness-slot"></div>
    </div>
    <p class="disclaimer only-narrow">${DISCLAIMER}</p>`.toString();

  const sw = dateSwitch(store.selectedDate, (d) => store.setDate(d));
  $('#date-slot', root).append(sw);
  const achievements = achievementsCard();
  const dayActs = dayActivitiesCard();
  const activity = activityPanel();
  $('#activity-slot', root).append(achievements.el, dayActs.el, activity.el);
  // bardzo szerokie ekrany: VO₂max i ostatnie treningi w czwartej kolumnie; węższe: pod panelem aktywności
  const wideMq = window.matchMedia('(min-width: 1600px)');
  const placeFitness = () => (wideMq.matches ? $('#fitness-slot', root) : $('#activity-slot', root)).append(activity.fitnessEl);
  placeFitness();
  wideMq.addEventListener('change', placeFitness);
  const ib = installBanner();
  if (ib) root.prepend(ib);
  let day = null;
  let alive = true;

  const mealCards = () => {
    const cards = store.meals.map((m) => html`<msj-meal-card meal="${m.key}" name="${m.name}" kcal="${Math.round(day?.byMeal?.[m.key]?.kcal || 0)}"></msj-meal-card>`);
    $('#meals', root).innerHTML = cards.join('');
  };

  const dayList = () => {
    const list = $('#day-list', root);
    if (!day?.entries?.length) { list.innerHTML = '<div class="empty">Nic jeszcze nie dodano. Zacznij od „+”.</div>'; return; }
    list.innerHTML = html`<div class="list">${day.entries.map((e) => html`<button class="list-item" data-entry="${e.id}"><div class="grow"><div class="ellipsis">${e.name}</div>
      <div class="muted tiny">${store.meals.find((m) => m.key === e.meal)?.name || ''}${e.amountG ? ` • ${fmt.num(e.amountG, 0)} g` : ''}</div></div><b class="num">${fmt.int(e.kcal)}</b></button>`)}</div>`.toString();
  };

  const render = (d) => {
    day = d;
    const goal = d.goal || store.goal || {};
    $('#ring', root).setData({ target: goal.kcalTarget || 0, eaten: d.totals?.kcal || 0 });
    $('#macros', root).setData({ totals: d.totals, goal });
    mealCards();
    dayList();
  };

  const load = () => swr(`/diary?date=${store.selectedDate}`, (d) => { if (alive) render(d); }).catch(() => {});
  const loadWeek = async () => {
    const start = weekStart(store.selectedDate);
    try {
      const s = await swr(`/stats?range=week&date=${start}`);
      if (!alive) return;
      $('#mini-week', root).innerHTML = barChart({
        height: 130,
        items: s.days.map((x) => ({ label: fmtDate.weekday(x.date), value: x.kcal, goal: x.goal?.kcalTarget, over: x.goal && x.kcal > x.goal.kcalTarget * 1.05, empty: !x.entries })),
      }).toString();
    } catch { /* offline — pomijamy wykres */ }
  };

  // Dotknięcie awatara (bez przeciągania — przeciąganie obraca postać) otwiera podgląd na pełnym ekranie.
  const heroAvatar = $('msj-avatar', root);
  heroAvatar.tabIndex = 0;
  let tap = null;
  heroAvatar.addEventListener('pointerdown', (e) => { tap = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  heroAvatar.addEventListener('pointerup', (e) => {
    const isTap = tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 6 && performance.now() - tap.t < 500;
    tap = null;
    if (isTap) openAvatarViewer();
  });
  heroAvatar.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openAvatarViewer(); } });

  const offs = [
    store.on('date', () => { sw.set(store.selectedDate); load(); loadWeek(); activity.refresh(); }),
    store.on('me', () => {
      const pr = store.profile;
      const av = $('msj-avatar', root);
      if (av.getAttribute('body') !== pr.bodyType) av.setAttribute('body', pr.bodyType);
      if (av.getAttribute('sex') !== pr.sex) av.setAttribute('sex', pr.sex);
      $('#body-btn', root).textContent = `Sylwetka: ${BODY[pr.bodyType].short} ✎`;
      if (day) render(day);
    }),
  ];
  const onSynced = () => { load(); loadWeek(); };
  offlineEvents.addEventListener('synced', onSynced);
  window.addEventListener('msj:diary-changed', onSynced);

  root.addEventListener('add', (e) => go(`/add?meal=${e.detail.meal}&date=${store.selectedDate}`));
  root.addEventListener('open', () => go('/diary'));
  root.addEventListener('click', (e) => {
    if (e.target.closest('#body-btn')) return openBodyPicker();
    const b = e.target.closest('[data-entry]');
    if (!b) return;
    const entry = day.entries.find((x) => String(x.id) === b.dataset.entry);
    if (entry) openEntrySheet(entry, { onChange: onSynced });
  });

  load();
  loadWeek();
  return { el: root, destroy() { alive = false; wideMq.removeEventListener('change', placeFitness); activity.destroy(); dayActs.destroy(); achievements.destroy(); offs.forEach((f) => f()); offlineEvents.removeEventListener('synced', onSynced); window.removeEventListener('msj:diary-changed', onSynced); } };
}
