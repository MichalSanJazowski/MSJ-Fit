// Wybór typu sylwetki (ektomorfik / przeciętna / mezomorfik / endomorfik) — okno z podglądem każdego wariantu.
// Zapisuje przez PATCH /profile (zmiana typu może przeliczyć białko w celach, więc API zwraca nowy plan).
import { html, el, $, openSheet, toast } from '../lib/dom.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { fmt } from '../lib/format.js';
import { BODY } from '../lib/labels.js';
import '../components/msj-avatar.js';

export function openBodyPicker({ onChange } = {}) {
  const p = store.profile;
  let current = p.bodyType;
  const body = el(html`<div class="stack">
    <p class="muted small">Wybierz sylwetkę najbardziej podobną do Twojej. Wpływa na wygląd awatara oraz na wyliczanie zalecanego białka.</p>
    <div class="tiles">${Object.entries(BODY).map(([k, b]) => html`<button class="tile" type="button" data-body="${k}" aria-pressed="${k === current}">
      <msj-avatar sex="${p.sex}" body="${k}" width="64" frame="2"></msj-avatar><b>${b.label}</b></button>`)}</div>
    <div class="form-error" role="alert"></div></div>`);
  const sheet = openSheet({ title: 'Typ sylwetki', content: body });

  body.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-body]');
    if (!t || t.dataset.body === current) return;
    const prev = current;
    current = t.dataset.body;
    body.querySelectorAll('[data-body]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.body === current)));
    try {
      const me = await api.patch('/profile', { bodyType: current });
      store.setMe(me);
      sheet.close();
      toast(me.goalChanged ? `Zapisano. Nowy cel dzienny: ${fmt.kcal(me.goal.kcalTarget)}` : `Sylwetka: ${BODY[current].short}`, 'ok');
      onChange?.(current);
    } catch (err) {
      current = prev;
      body.querySelectorAll('[data-body]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.body === current)));
      $('.form-error', body).textContent = Object.values(err.fields || {})[0] || (err.code === 'OFFLINE' ? 'Brak połączenia z serwerem.' : err.message);
    }
  });
  return sheet;
}
