// Karta produktu (arkusz): gramatura, podgląd makro na żywo, wybór posiłku, ulubione, zgłoszenie błędu.
// + formularz nowego produktu. Używane z wyszukiwarki, skanera i dziennika.
import { html, el, $, openSheet, toast, icon } from '../lib/dom.js';
import { api, ApiError } from '../api.js';
import { addEntry } from '../offline.js';
import { fmt } from '../lib/format.js';
import { SOURCE_LABEL } from '../lib/labels.js';
import { macrosMatchKcal, isValidEan } from '@shared/nutrition-calc.js';
import { extraLine, nutrientsGrid, parseNum, scaleProduct } from '../ui/nutrition.js';
import { mealOptions } from '../ui/meal-select.js';

/**
 * @param {object} o  { product, meal, date, onAdded(entry), onClose() }
 * @returns sheet handle
 */
export function openProductSheet({ product, meal, date, onAdded, onClose }) {
  const p = { ...product };
  const unit = p.unit || 'g';
  let grams = p.lastAmountG || p.servingG || 100;
  let added = false;
  const body = el('', 'div', 'stack');

  const render = () => {
    const n = scaleProduct(p, grams || 0);
    body.innerHTML = html`
      <div class="row between">
        <div class="grow" style="min-width:0"><div class="muted small">${p.brand || ''}</div>
          ${p.verified ? html`<span class="verified">${icon('check', 12)} zweryfikowany</span>` : html`<span class="tiny muted">niezweryfikowany</span>`}</div>
        <button class="icon-btn fav-btn" data-fav aria-label="${p.isFavorite ? 'Usuń z ulubionych' : 'Dodaj do ulubionych'}" aria-pressed="${Boolean(p.isFavorite)}">${icon(p.isFavorite ? 'starFill' : 'star', 24)}</button>
      </div>
      <div class="field"><label for="p-grams">Ilość (${unit})</label>
        <div class="input-unit"><input class="input" id="p-grams" type="number" inputmode="decimal" min="1" max="10000" step="1" value="${grams || ''}"><span>${unit}</span></div></div>
      <div class="quick-grams">${[p.servingG ? { v: p.servingG, l: `${p.servingLabel || 'porcja'} (${fmt.num(p.servingG, 0)} ${unit})` } : null, ...[50, 100, 150].map((v) => ({ v, l: `${v} ${unit}` }))]
        .filter(Boolean).map((q) => html`<button type="button" data-g="${q.v}">${q.l}</button>`)}</div>
      <div id="p-nutr">${nutrientsGrid(n)}<p class="tiny muted center" style="margin-top:6px">${extraLine(n)}</p></div>
      <p class="tiny muted center">Na 100 ${unit}: ${fmt.num(p.kcal, 0)} kcal • B ${fmt.num(p.proteinG)} • W ${fmt.num(p.carbsG)} • T ${fmt.num(p.fatG)}</p>
      <div class="field"><label for="p-meal">Posiłek</label><select class="input" id="p-meal">${mealOptions(meal)}</select></div>
      <button class="btn primary block" data-add ${grams > 0 ? '' : 'disabled'}>Dodaj do dziennika</button>
      <div class="row between small muted">
        <span>${p.source === 'off' ? 'Dane: Open Food Facts, licencja ODbL' : `Źródło: ${SOURCE_LABEL[p.source] || p.source}`}</span>
        <button class="btn ghost small" data-report>Zgłoś błąd</button></div>`.toString();
  };

  const updateLive = () => {
    const n = scaleProduct(p, grams || 0);
    $('#p-nutr', body).innerHTML = html`${nutrientsGrid(n)}<p class="tiny muted center" style="margin-top:6px">${extraLine(n)}</p>`.toString();
    $('[data-add]', body).disabled = !(grams > 0);
  };

  body.addEventListener('input', (e) => {
    if (e.target.id === 'p-grams') { grams = parseNum(e.target.value) || 0; updateLive(); }
    if (e.target.id === 'p-meal') meal = e.target.value;
  });
  body.addEventListener('click', async (e) => {
    const g = e.target.closest('[data-g]');
    if (g) { grams = Number(g.dataset.g); render(); return; }
    if (e.target.closest('[data-fav]')) {
      try {
        if (p.isFavorite) await api.del(`/favorites/${p.id}`); else await api.post('/favorites', { productId: p.id });
        p.isFavorite = !p.isFavorite;
        render();
      } catch (err) { toast(err.code === 'OFFLINE' ? 'Brak połączenia' : err.message, 'error'); }
      return;
    }
    if (e.target.closest('[data-report]')) { openReport(p); return; }
    if (e.target.closest('[data-add]')) {
      const btn = e.target.closest('[data-add]');
      btn.disabled = true;
      const n = scaleProduct(p, grams);
      try {
        const { entry, queued } = await addEntry(
          { entryDate: date, meal, productId: p.id, amountG: grams },
          { name: p.name, brand: p.brand, ...n, servingG: p.servingG, servingLabel: p.servingLabel, unit });
        added = true;
        toast(queued ? 'Dodano offline — zsynchronizuję po powrocie sieci' : 'Dodano do dziennika', 'ok');
        sheet.close(entry);
        onAdded?.(entry);
      } catch (err) {
        toast(err instanceof ApiError ? err.message : 'Nie udało się dodać wpisu', 'error');
        btn.disabled = false;
      }
    }
  });

  const sheet = openSheet({ title: p.name, content: body, onClose: () => onClose?.(added) });
  render();
  // Odśwież szczegóły (ostatnia gramatura, ulubione) w tle — lista wyników ich nie zawiera.
  if (p.lastAmountG === undefined && p.id) {
    api.get(`/products/${p.id}`).then(({ product: full }) => {
      if (!sheet.el.isConnected) return;
      const wasDefault = grams === (p.servingG || 100);
      Object.assign(p, full);
      if (full.lastAmountG && wasDefault) grams = full.lastAmountG;
      render();
    }).catch(() => {});
  }
  return sheet;
}

function openReport(p) {
  const form = el(html`<p class="muted small">Co jest nie tak z produktem „${p.name}”?</p>
    <textarea class="input" rows="4" maxlength="1000" placeholder="np. błędna wartość kalorii względem etykiety"></textarea>
    <button class="btn primary block">Wyślij zgłoszenie</button>`, 'div', 'stack');
  const sheet = openSheet({ title: 'Zgłoś błąd', content: form });
  $('button', form).addEventListener('click', async () => {
    const message = $('textarea', form).value.trim();
    if (message.length < 3) return toast('Opisz problem', 'error');
    try { await api.post(`/products/${p.id}/report`, { message }); toast('Dziękujemy za zgłoszenie', 'ok'); sheet.close(); }
    catch (err) { toast(err.message, 'error'); }
  });
}

const NUM_FIELDS = [
  ['kcal', 'Kalorie (kcal)', true], ['proteinG', 'Białko (g)'], ['carbsG', 'Węglowodany (g)'], ['sugarsG', '… w tym cukry (g)'],
  ['fatG', 'Tłuszcz (g)'], ['saturatedFatG', '… w tym nasycone (g)'], ['fiberG', 'Błonnik (g)'], ['saltG', 'Sól (g)'],
];

/** Formularz „Dodaj nowy produkt” (wartości na 100 g/ml). */
export function openProductForm({ barcode = '', name = '', onCreated, onClose }) {
  const form = el(html`<div class="field"><label for="n-name">Nazwa</label><input class="input" id="n-name" name="name" required maxlength="120" value="${name}"><div class="field-error" data-e="name"></div></div>
    <div class="field"><label for="n-brand">Marka (opcjonalnie)</label><input class="input" id="n-brand" name="brand" maxlength="80"></div>
    <div class="field"><label for="n-barcode">Kod kreskowy (opcjonalnie)</label><input class="input" id="n-barcode" name="barcode" inputmode="numeric" maxlength="13" value="${barcode}"><div class="field-error" data-e="barcode"></div></div>
    <div class="field"><label>Wartości odżywcze na</label><div class="seg" role="group"><button type="button" data-unit="g" aria-pressed="true">100 g</button><button type="button" data-unit="ml" aria-pressed="false">100 ml</button></div></div>
    <div class="grid2">${NUM_FIELDS.map(([k, l, req]) => html`<div class="field"><label for="n-${k}">${l}</label><input class="input" id="n-${k}" name="${k}" type="number" inputmode="decimal" min="0" step="0.1" ${req ? 'required' : ''}><div class="field-error" data-e="${k}"></div></div>`)}</div>
    <div class="grid2"><div class="field"><label for="n-servingG">Porcja (g/ml)</label><input class="input" id="n-servingG" name="servingG" type="number" inputmode="decimal" min="0" step="1"></div>
      <div class="field"><label for="n-servingLabel">Opis porcji</label><input class="input" id="n-servingLabel" name="servingLabel" maxlength="60" placeholder="np. 1 baton"></div></div>
    <div class="notice warn" id="n-warn" hidden>Wartości się nie zgadzają — sprawdź etykietę (kcal ≈ 4×B + 4×W + 9×T).</div>
    <div class="form-error" id="n-error" role="alert"></div>
    <button class="btn primary block" type="submit">Zapisz produkt</button>`, 'form', 'stack');
  form.noValidate = true;
  let unit = 'g';
  const sheet = openSheet({ title: 'Nowy produkt', content: form, onClose });
  const val = (n) => { const v = form.elements[n].value.trim(); return v === '' ? null : parseNum(v); };

  const checkMacros = () => {
    const kcal = val('kcal');
    $('#n-warn', form).hidden = kcal === null || macrosMatchKcal({ kcal, proteinG: val('proteinG') || 0, carbsG: val('carbsG') || 0, fatG: val('fatG') || 0 });
  };
  form.addEventListener('input', checkMacros);
  form.addEventListener('click', (e) => {
    const u = e.target.closest('[data-unit]');
    if (u) { unit = u.dataset.unit; form.querySelectorAll('[data-unit]').forEach((b) => b.setAttribute('aria-pressed', String(b === u))); }
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    form.querySelectorAll('[data-e]').forEach((x) => { x.textContent = ''; });
    const bc = form.elements.barcode.value.trim();
    if (bc && !isValidEan(bc)) { $('[data-e=barcode]', form).textContent = 'Nieprawidłowy kod (błędna suma kontrolna)'; return; }
    if (val('kcal') === null || Number.isNaN(val('kcal'))) { $('[data-e=kcal]', form).textContent = 'Podaj kalorie'; return; }
    if (!form.elements.name.value.trim()) { $('[data-e=name]', form).textContent = 'Podaj nazwę'; return; }
    const body = { name: form.elements.name.value.trim(), brand: form.elements.brand.value.trim() || null, barcode: bc || null, unit,
      servingLabel: form.elements.servingLabel.value.trim() || null, servingG: val('servingG') || null };
    for (const [k] of NUM_FIELDS) { const v = val(k); if (v !== null) body[k] = v; }
    const btn = $('button[type=submit]', form);
    btn.disabled = true;
    try {
      const { product } = await api.post('/products', body);
      toast('Produkt zapisany', 'ok');
      sheet.close();
      onCreated?.(product);
    } catch (err) {
      if (err instanceof ApiError && err.fields) for (const [k, m] of Object.entries(err.fields)) { const t = $(`[data-e=${k}]`, form); if (t) t.textContent = m; }
      $('#n-error', form).textContent = err.code === 'OFFLINE' ? 'Brak połączenia z serwerem.' : err.message;
      btn.disabled = false;
    }
  });
  return sheet;
}

