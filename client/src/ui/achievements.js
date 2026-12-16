// Gwiazdki, poziom i odznaki: karta w prawej kolumnie ekranu Start, lista wszystkich odznak oraz okno gratulacji.
import { html, el, $, openSheet } from '../lib/dom.js';
import { api } from '../api.js';
import { fmt, fmtDate } from '../lib/format.js';
import { announce, stopVoice } from '../lib/voice.js';
import { celebrationText } from '@shared/announce.js';

const LS_LEVEL = 'msj.lastLevel';

const awardCard = (a) => a.special === 'proud'
  ? html`<div class="ach-proud"><div class="ach-proud-ico" aria-hidden="true">✋</div><div><b>${a.title}</b>
      <div class="muted small">${a.description}</div><span class="chip ok">+${a.stars} ⭐</span></div></div>`
  : html`<div class="ach-item"><span class="ach-ico" aria-hidden="true">${a.icon}</span><div class="grow"><b>${a.title}</b>
      <div class="muted tiny">${a.description}</div></div><span class="chip">+${a.stars} ⭐</span></div>`;

/** Okno gratulacji za świeżo zdobyte odznaki. Zwraca obietnicę zamknięcia (potem oznaczamy jako zobaczone). */
function celebrate(data, levelUp) {
  return new Promise((resolve) => {
    const gained = data.unseen.reduce((s, a) => s + a.stars, 0);
    const body = el('', 'div', 'stack ach-celebrate');
    body.innerHTML = html`
      <div class="confetti" aria-hidden="true">${Array.from({ length: 28 }, (_, i) => html`<i style="--i:${i}"></i>`)}</div>
      <div class="ach-hero"><div class="ach-hero-star" aria-hidden="true">⭐</div><b>+${gained} ⭐</b>
        <span class="muted">${levelUp ? html`Awans! Masz teraz <b>poziom ${data.level.level}</b> — ${data.level.title}` : `Poziom ${data.level.level} • ${data.level.title}`}</span></div>
      ${data.unseen.map(awardCard)}
      <button class="btn primary block" data-close>Dzięki!</button>`.toString();
    const sheet = openSheet({ title: data.unseen.some((a) => a.special === 'proud') ? 'Piona! ✋' : 'Nowe odznaki! 🎉', content: body, onClose: resolve });
    sheet.el.classList.add('ach-sheet');
    announce(celebrationText(data, levelUp), { queue: true });
    sheet.el.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) stopVoice(); });
  });
}

/** Lista wszystkich odznak: zdobyte kolorowe, niezdobyte wyszarzone z opisem, jak je zdobyć. */
export function openBadgesSheet(data) {
  const groups = [...new Set(data.catalog.map((c) => c.group))];
  const body = el('', 'div', 'stack');
  body.innerHTML = html`
    <div class="ach-summary"><b>${fmt.int(data.stars)} ⭐</b><span class="muted">Poziom ${data.level.level} • ${data.level.title}</span>
      <div class="progress"><i style="width:${Math.round(data.level.progress * 100)}%"></i></div>
      <span class="tiny muted">${fmt.int(data.level.toStars - data.stars)} ⭐ do poziomu ${data.level.level + 1}. Gwiazdki: ${fmt.int(data.activityStars)} za aktywności + ${fmt.int(data.badgeStars)} za odznaki.</span>
      <p class="tiny muted">Każda aktywność to 1 ⭐, +1 za 30 min lub więcej, +1 za dłuższy dystans (bieg 5 km, rower 20 km, wędrówka lub spacer 8 km, pływanie 1 km).</p></div>
    ${data.awards.length ? html`<h3 class="mini-title">Ostatnio zdobyte</h3><div class="list">${data.awards.slice(0, 12).map((a) => html`<div class="list-item ${a.special === 'proud' ? 'ach-row-proud' : ''}"><span class="ach-ico" aria-hidden="true">${a.icon}</span>
        <div class="grow"><div>${a.title}</div><div class="muted tiny">${fmtDate.short(a.date)} • ${a.description}</div></div><span class="chip">+${a.stars} ⭐</span></div>`)}</div>` : ''}
    ${groups.map((g) => html`<h3 class="mini-title">${g}</h3><div class="badge-grid">${data.catalog.filter((c) => c.group === g).map((c) => html`
      <div class="badge ${c.earned ? 'on' : 'off'}" title="${c.description}">
        <span class="badge-ico" aria-hidden="true">${c.earned ? c.icon : '🔒'}</span><b>${c.title}</b>
        <span class="tiny muted">${c.repeatable ? (c.count ? `×${c.count}` : 'jeszcze nie zdobyto') : c.earned ? fmtDate.short(c.earnedOn) : `+${c.stars} ⭐`}</span>
        ${c.earned ? '' : html`<span class="tiny muted badge-desc">${c.description}</span>`}</div>`)}</div>`)}`.toString();
  return openSheet({ title: 'Odznaki i gwiazdki', content: body, wide: true });
}

export function achievementsCard() {
  const root = el('', 'div', 'card ach-card');
  let data = null;
  let alive = true;
  let busy = false;
  let again = false;
  let celebrating = false;

  function render() {
    if (!data) { root.innerHTML = '<div class="card-title"><span>Poziom i odznaki</span></div><div class="empty">Ładowanie…</div>'; return; }
    const l = data.level;
    // ostatnio zdobyte, zgrupowane po nazwie (np. kilka „Pion od Michała” = jedna ikona z licznikiem)
    const recent = [];
    for (const a of data.awards.slice(0, 40)) {
      const g = recent.find((r) => r.title === a.title);
      if (g) g.n++; else if (recent.length < 7) recent.push({ ...a, n: 1 });
    }
    root.innerHTML = html`
      <div class="card-title ach-head"><div><b>Poziom ${l.level}</b><span class="muted small">${l.title}</span></div><button class="btn small" data-badges>Odznaki</button></div>
      <div class="ach-line"><b class="num">${fmt.int(data.stars)} ⭐</b>
        ${data.today.stars ? html`<span class="chip ok">Dziś +${data.today.stars} ⭐</span>` : ''}
        <span class="muted tiny ach-next">${fmt.int(l.toStars - data.stars)} ⭐ do poziomu ${l.level + 1}</span></div>
      <div class="progress" role="progressbar" aria-valuenow="${Math.round(l.progress * 100)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${Math.round(l.progress * 100)}%"></i></div>
      ${recent.length ? html`<div class="badge-strip">${recent.map((a) => html`<button class="badge-bubble ${a.special === 'proud' ? 'proud' : ''}" data-badges title="${a.title}: ${a.description}" aria-label="${a.title}">${a.icon}${a.n > 1 ? html`<i class="badge-count">${a.n}</i>` : ''}</button>`)}</div>`
        : html`<p class="muted small">Zapisz pierwszą aktywność, żeby zdobyć gwiazdki i odznaki.</p>`}`.toString();
  }

  async function refresh() {
    if (busy) { again = true; return; }
    busy = true;
    try {
      data = await api.get('/achievements');
      if (!alive) return;
      render();
      if (data.unseen.length && !celebrating) {
        celebrating = true;
        const prev = Number(localStorage.getItem(LS_LEVEL)) || 0;
        const levelUp = prev > 0 && data.level.level > prev;
        localStorage.setItem(LS_LEVEL, String(data.level.level));
        await celebrate(data, levelUp);
        try { await api.post('/achievements/seen', {}); } catch { /* następnym razem */ }
        celebrating = false;
      } else if (!localStorage.getItem(LS_LEVEL)) localStorage.setItem(LS_LEVEL, String(data.level.level));
    } catch { if (!data && alive) { root.innerHTML = '<div class="card-title"><span>Poziom i odznaki</span></div><div class="empty">Niedostępne offline.</div>'; } }
    busy = false;
    if (again && alive) { again = false; refresh(); }
  }

  root.addEventListener('click', (e) => { if (e.target.closest('[data-badges]') && data) openBadgesSheet(data); });
  const onChanged = () => refresh();
  window.addEventListener('msj:activity-changed', onChanged);
  render();
  refresh();
  return { el: root, refresh, destroy() { alive = false; window.removeEventListener('msj:activity-changed', onChanged); } };
}
