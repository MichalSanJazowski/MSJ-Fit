// Podgląd postaci na pełnym ekranie: duży, obracany model 3D na środku, na dole waga, wzrost i sprawność.
// Zamykany krzyżykiem lub Escape. Otwierany dotknięciem awatara na ekranie Start (home.js).
import { html, el, $, icon } from '../lib/dom.js';
import { swr } from '../api.js';
import { store } from '../store.js';
import { fmt } from '../lib/format.js';
import { ACTIVITY } from '../lib/labels.js';
import { vo2Rating, ageOn } from '@shared/vo2max.js';
import '../components/msj-avatar.js';

/** Sprawność: ocena VO₂max (jeśli jest z Garmina), w przeciwnym razie poziom aktywności z profilu. */
function fitness(p, vo2) {
  if (vo2 != null) {
    const r = vo2Rating(vo2, ageOn(p.birthDate, store.selectedDate), p.sex);
    if (r) return { value: r.label, hint: `VO₂max ${fmt.num(vo2, 1)}` };
    return { value: `VO₂max ${fmt.num(vo2, 1)}`, hint: 'ml/kg/min' };
  }
  return { value: ACTIVITY[p.activityLevel]?.label ?? '—', hint: 'poziom aktywności' };
}

export function openAvatarViewer() {
  const p = store.profile;
  const kg = store.me?.currentWeightKg;
  const root = el(html`
    <div class="av-stage"><msj-avatar sex="${p.sex}" body="${p.bodyType}" width="200"></msj-avatar></div>
    <div class="av-stats">
      <div class="av-stat"><b>${kg != null ? html`${fmt.num(kg, 1)}<small> kg</small>` : '—'}</b><span>waga</span></div>
      <div class="av-stat"><b>${fmt.num(p.heightCm, 0)}<small> cm</small></b><span>wzrost</span></div>
      <div class="av-stat" id="av-fit"></div>
    </div>
    <button class="icon-btn av-close" type="button" aria-label="Zamknij">${icon('x', 26)}</button>`,
  'div', 'avatar-viewer');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Moja sylwetka');

  const showFit = (vo2) => {
    const f = fitness(p, vo2);
    $('#av-fit', root).innerHTML = html`<b class="av-fit-val">${f.value}</b><span>sprawność · ${f.hint}</span>`.toString();
  };
  showFit(null);
  swr(`/activity/overview?days=7&date=${store.selectedDate}`, (d) => { if (root.isConnected) showFit(d?.vo2max ?? null); }).catch(() => {});

  const av = $('msj-avatar', root);
  const fit = () => {
    // wysokość: ekran minus miejsce na statystyki i górny margines; szerokość awatara = połowa wysokości (proporcje 1:2)
    const w = Math.round(Math.max(120, Math.min((window.innerHeight - 230) / 2, window.innerWidth * 0.8, 420)));
    av.setAttribute('width', String(w));
  };
  fit();

  const prevFocus = document.activeElement;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', fit);
    root.classList.add('out');
    document.body.classList.remove('sheet-open');
    setTimeout(() => root.remove(), 180);
    prevFocus?.focus?.();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  window.addEventListener('resize', fit);
  $('.av-close', root).addEventListener('click', close);

  document.body.append(root);
  document.body.classList.add('sheet-open');
  $('.av-close', root).focus({ preventScroll: true });
  return { el: root, close };
}
