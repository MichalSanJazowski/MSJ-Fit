// Edycja wpisu dziennika: gramatura (szybkie przyciski), zmiana posiłku, usunięcie. Oraz „Szybko dodaj kalorie”.
import { html, el, $, openSheet, toast, confirmDialog } from '../lib/dom.js';
import { addEntry, deleteEntry, updateEntry } from '../offline.js';
import { fmt } from '../lib/format.js';
import { parseNum, nutrientsGrid, extraLine } from './nutrition.js';
import { mealOptions } from './meal-select.js';

const NUTR = ['kcal', 'proteinG', 'carbsG', 'sugarsG', 'fatG', 'saturatedFatG', 'fiberG', 'saltG'];

/** Wartości wpisu przeskalowane do nowej gramatury (proporcjonalnie do snapshotu). */
function scaleEntry(e, grams) {
  const f = e.amountG ? grams / e.amountG : 1;
  const out = {};
  for (const k of NUTR) out[k] = e[k] == null ? null : Math.round(e[k] * f * 100) / 100;
  out.kcal = Math.round(e.kcal * f * 10) / 10;
  return out;
}

export function openEntrySheet(entry, { onChange } = {}) {
  const quick = entry.amountG == null;
  let grams = entry.amountG || 0;
  let meal = entry.meal;
  const body = el('', 'div', 'stack');
  const unit = entry.unit || 'g';

  const renderNutr = () => {
    const n = quick ? entry : scaleEntry(entry, grams);
    $('#e-nutr', body).innerHTML = html`${nutrientsGrid(n)}<p class="tiny muted center" style="margin-top:6px">${extraLine(n)}</p>`.toString();
  };

  body.innerHTML = html`
    <div class="muted small">${entry.brand || ''}</div>
    ${quick ? html`<p class="muted small">Szybko dodane kalorie (bez produktu). Możesz zmienić posiłek lub usunąć wpis.</p>` : html`
    <div class="field"><label for="e-grams">Ilość (${unit})</label>
      <div class="input-unit"><input class="input" id="e-grams" type="number" inputmode="decimal" min="1" max="10000" value="${grams}"><span>${unit}</span></div></div>
    <div class="quick-grams">${[entry.servingG ? { v: entry.servingG, l: `${entry.servingLabel || 'porcja'} (${fmt.num(entry.servingG, 0)} ${unit})` } : null,
        ...[50, 100, 150].map((v) => ({ v, l: `${v} ${unit}` }))].filter(Boolean).map((q) => html`<button type="button" data-g="${q.v}">${q.l}</button>`)}</div>`}
    <div id="e-nutr"></div>
    <div class="field"><label for="e-meal">Posiłek</label><select class="input" id="e-meal">${mealOptions(meal)}</select></div>
    <div class="row gap"><button class="btn danger" data-del>Usuń</button><button class="btn primary" style="flex:1" data-save>Zapisz</button></div>`.toString();
  renderNutr();

  const sheet = openSheet({ title: entry.name, content: body });
  body.addEventListener('input', (e) => {
    if (e.target.id === 'e-grams') { grams = parseNum(e.target.value) || 0; renderNutr(); }
    if (e.target.id === 'e-meal') meal = e.target.value;
  });
  body.addEventListener('click', async (e) => {
    const g = e.target.closest('[data-g]');
    if (g) { grams = Number(g.dataset.g); $('#e-grams', body).value = grams; renderNutr(); return; }
    if (e.target.closest('[data-del]')) {
      if (!(await confirmDialog(`Usunąć „${entry.name}” z dziennika?`, { ok: 'Usuń', danger: true }))) return;
      try { await deleteEntry(entry); sheet.close(); onChange?.(); } catch (err) { toast(err.message, 'error'); }
      return;
    }
    if (e.target.closest('[data-save]')) {
      if (!quick && !(grams > 0)) return toast('Podaj gramaturę większą od 0', 'error');
      const patch = {};
      if (meal !== entry.meal) patch.meal = meal;
      if (!quick && grams !== entry.amountG) patch.amountG = grams;
      if (!Object.keys(patch).length) return sheet.close();
      try {
        await updateEntry(entry, patch, patch.amountG ? scaleEntry(entry, grams) : {});
        sheet.close();
        onChange?.();
      } catch (err) { toast(err.message, 'error'); }
    }
  });
  return sheet;
}

/** „Szybko dodaj kalorie”: sama liczba kcal + opcjonalnie makro, bez produktu. */
export function openQuickAdd({ meal, date, onDone }) {
  const body = el(html`<form class="stack" novalidate>
    <div class="field"><label for="q-name">Nazwa (opcjonalnie)</label><input class="input" id="q-name" maxlength="80" placeholder="np. Obiad w restauracji"></div>
    <div class="field"><label for="q-kcal">Kalorie</label><div class="input-unit"><input class="input" id="q-kcal" type="number" inputmode="numeric" min="0" max="20000" required><span>kcal</span></div></div>
    <div class="grid3">
      <div class="field"><label for="q-p">Białko g</label><input class="input" id="q-p" type="number" inputmode="decimal" min="0" step="0.1"></div>
      <div class="field"><label for="q-c">Węgl. g</label><input class="input" id="q-c" type="number" inputmode="decimal" min="0" step="0.1"></div>
      <div class="field"><label for="q-f">Tłuszcz g</label><input class="input" id="q-f" type="number" inputmode="decimal" min="0" step="0.1"></div></div>
    <div class="field"><label for="q-meal">Posiłek</label><select class="input" id="q-meal">${mealOptions(meal)}</select></div>
    <button class="btn primary block" type="submit">Dodaj</button></form>`);
  const sheet = openSheet({ title: 'Szybko dodaj kalorie', content: body });
  body.addEventListener('submit', async (e) => {
    e.preventDefault();
    const kcal = parseNum($('#q-kcal', body).value);
    if (!(kcal >= 0)) return toast('Podaj liczbę kalorii', 'error');
    const num = (id) => { const v = parseNum($(id, body).value); return Number.isNaN(v) ? undefined : v; };
    const q = { kcal, name: $('#q-name', body).value.trim() || undefined, proteinG: num('#q-p'), carbsG: num('#q-c'), fatG: num('#q-f') };
    const m = $('#q-meal', body).value;
    try {
      const { queued } = await addEntry({ entryDate: date, meal: m, quick: q }, {
        name: q.name || 'Szybkie kalorie', brand: null, kcal, proteinG: q.proteinG ?? 0, carbsG: q.carbsG ?? 0, fatG: q.fatG ?? 0,
        sugarsG: null, saturatedFatG: null, fiberG: null, saltG: null,
      });
      toast(queued ? 'Dodano offline' : 'Dodano do dziennika', 'ok');
      sheet.close();
      onDone?.();
    } catch (err) { toast(err.message, 'error'); }
  });
  return sheet;
}
