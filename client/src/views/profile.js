// Profil i ustawienia: dane konta, motyw, muzyka, posiłki, eksport/usuwanie danych (RODO), o aplikacji.
import { html, el, $, openSheet, toast, confirmDialog, pwToggle } from '../lib/dom.js';
import { api, clearCache } from '../api.js';
import { store } from '../store.js';
import { go } from '../router.js';
import { themePicker } from '../ui/theme-picker.js';
import { GENRES } from '../music/genres.js';
import { MEALS, MEAL_ORDER, normalizeMealConfig } from '@shared/nutrition-calc.js';
import { installBanner, isIos, isStandalone } from '../lib/install.js';
import { player } from '../music/player.js';
import { announce, pickPraise, voiceEnabled, rememberVoice, voiceSupported, polishVoice, polishVoices, clipsFor, isMaleVoice, narratorGender, savedNarrator, saveNarrator, stopVoice, VOICE_STYLES, savedVoiceStyle, saveVoiceStyle, savedVoiceName, saveVoiceName, isFemaleVoice } from '../lib/voice.js';
import { ACTIVITY_TYPES } from '@shared/activity.js';
import { flushQueue, pendingCount } from '../offline.js';
import { BODY } from '../lib/labels.js';
import { openBodyPicker } from '../ui/body-picker.js';

const SAMPLE = 'Piona od Michała!';
/** Przycisk „losowy komplement”: losuje rodzaj treningu, żeby pokazać pełną różnorodność tekstów. */
const praiseDemoType = () => ACTIVITY_TYPES[Math.floor(Math.random() * ACTIVITY_TYPES.length)].key;

export default function profile(ctx) {
  const root = el('', 'div', 'page');
  let garmin = { connected: false };
  let garminBusy = false;
  let garminMsg = '';

  const garminKeyForm = () => html`<label for="gk-key">Osobisty klucz API Garmin</label>
      <div class="pw-wrap"><input class="input" id="gk-key" type="password" autocomplete="off" spellcheck="false" placeholder="Wklej klucz API">${pwToggle}</div>
      <label for="gk-exp">Klucz wygasa (opcjonalnie)</label><input class="input" id="gk-exp" type="date">
      <button class="btn primary" data-garmin-save>Połącz i sprawdź klucz</button>`;

  async function loadGarmin() {
    try { garmin = await api.get('/integrations/garmin'); } catch { /* offline */ }
    render();
    if (ctx?.query?.section === 'garmin') $('#garmin', root)?.scrollIntoView({ block: 'start' });
  }

  async function syncGarmin(days) {
    garminBusy = true; render();
    try {
      const r = await api.post('/integrations/garmin/sync', { days, force: true });
      garminMsg = r.skipped ? 'Dane są już aktualne (synchronizacja była przed chwilą).'
        : `Zsynchronizowano: ${r.activities} aktywności, ${r.days} dni z krokami.${r.warnings?.length ? ` Uwaga: ${r.warnings[0]}` : ''}`;
      garmin = await api.get('/integrations/garmin');
    } catch (err) { garminMsg = err.message; try { garmin = await api.get('/integrations/garmin'); } catch { /* offline */ } }
    garminBusy = false; render();
  }

  function render() {
    const p = store.profile;
    const meals = normalizeMealConfig(p.mealConfig);
    root.innerHTML = html`
      <div class="page-head"><h1>Profil i ustawienia</h1></div>
      <div id="install-slot"></div>
      <section class="card stack"><h2>Konto</h2>
        <div class="field"><label for="pf-name">Imię</label><div class="row"><input class="input" id="pf-name" value="${store.user.displayName}" maxlength="50"><button class="btn" data-save-name>Zapisz</button></div></div>
        <div class="row gap wrap"><span class="muted small">${store.user.email} • sylwetka: ${BODY[p.bodyType].short}</span>
          <button class="btn small" data-change-body>Zmień sylwetkę</button></div></section>

      <section class="card stack"><h2>Wygląd</h2><div id="appearance-slot"></div></section>

      <section class="card stack"><h2>Powiadomienia</h2>
        <label class="check"><input type="checkbox" id="pf-voice" ${voiceEnabled() ? 'checked' : ''}><span><b>Powiadomienia dźwiękowe</b><br><span class="muted small">Dzwonek i głos lektora przy nowych odznakach, awansie i „pionie od Michała”. Wyłącz, jeśli wolisz ciszę.</span></span></label>
        <div class="field"><label for="pf-narrator">Lektor</label><select class="input" id="pf-narrator">
          ${[['auto', 'Automatycznie — przeciwna do Twojej płci'], ['female', 'Kobieta'], ['male', 'Mężczyzna']].map(([k, l]) => html`<option value="${k}" ${savedNarrator() === k ? 'selected' : ''}>${l}</option>`)}</select></div>
        <div class="field"><label>Styl głosu — posłuchaj i wybierz</label><div class="stack" id="voice-styles">${Object.entries(VOICE_STYLES).map(([k, s]) => html`<div class="row gap"><button class="btn small" data-voice-style-play="${k}" aria-label="Posłuchaj: ${s.label}">▶</button>
          <label class="check" style="flex:1"><input type="radio" name="pf-voice-style" value="${k}" ${savedVoiceStyle() === k ? 'checked' : ''}><span><b>${s.label}</b>${s.hint ? html`<br><span class="muted small">${s.hint}</span>` : ''}<span class="chip ok" data-ai="${k}" hidden style="margin-left:6px">🎙 nagrania AI</span></span></label></div>`)}</div></div>
        <div class="field"><label for="pf-voice-name">Głos lektora</label><select class="input" id="pf-voice-name"></select></div>
        <div class="row gap wrap"><button class="btn small" data-voice-test>▶ Posłuchaj próbki</button><button class="btn small" data-voice-praise>🏋️ Komplement po treningu</button>
          ${!voiceSupported() ? html`<span class="small muted">Ta przeglądarka nie obsługuje czytania na głos.</span>` : !polishVoice() ? html`<span class="small muted">Nie znaleziono polskiego głosu — zainstaluj go w ustawieniach systemu (język i mowa).</span>` : ''}</div></section>

      <section class="card stack"><h2>Muzyka</h2>
        <div class="field"><label for="pf-genre">Ulubiony gatunek</label><select class="input" id="pf-genre">
          ${GENRES.map((g) => html`<option value="${g.key}" ${p.musicGenre === g.key ? 'selected' : ''}>${g.emoji} ${g.label}</option>`)}
          <option value="" ${p.musicGenre === null ? 'selected' : ''}>🔇 Nie chcę słuchać muzyki (ukryj odtwarzacz)</option></select></div></section>

      <section class="card stack"><h2>Posiłki w dzienniku</h2>
        ${MEAL_ORDER.map((k) => { const m = meals.find((x) => x.key === k); return html`<div class="row"><label class="check" style="flex:1"><input type="checkbox" data-meal="${k}" ${m ? 'checked' : ''} ${['breakfast', 'lunch', 'dinner', 'snacks'].includes(k) ? '' : ''}><span>${MEALS[k]}</span></label>
          <input class="input" style="max-width:180px" data-meal-name="${k}" value="${m?.name || MEALS[k]}" maxlength="30" aria-label="Nazwa: ${MEALS[k]}"></div>`; })}
        <button class="btn" data-save-meals>Zapisz posiłki</button></section>

      <section class="card stack" id="garmin"><h2>⌚ Aktywność i Garmin Connect</h2>
        ${garmin.connected ? html`
          <p class="chip ${garmin.lastError ? 'warn' : 'ok'}" style="align-self:flex-start">Połączono${garmin.lastSyncAt ? ` • ostatnia synchronizacja: ${new Date(garmin.lastSyncAt).toLocaleString('pl-PL')}` : ''}</p>
          ${garmin.lastError ? html`<p class="small" style="color:var(--danger)">${garmin.lastError}</p>` : ''}
          ${garmin.keyExpiresAt ? html`<p class="small muted">Klucz ważny do: ${new Date(garmin.keyExpiresAt).toLocaleDateString('pl-PL')}. Garmin wyśle przypomnienie e-mailem ok. tydzień wcześniej.</p>` : ''}
          <div class="row gap wrap"><button class="btn primary" data-garmin-sync ${garminBusy ? 'disabled' : ''}>${garminBusy ? 'Synchronizuję…' : 'Synchronizuj teraz (30 dni)'}</button>
            <button class="btn" data-garmin-replace>Zmień klucz</button><button class="btn danger" data-garmin-off>Rozłącz</button></div>
          <div class="stack" id="garmin-replace" hidden>${garminKeyForm()}</div>`
        : html`
          <p class="small">Połącz zegarek Garmin, a kroki, treningi i spalone kalorie będą pojawiać się na ekranie Start. <b>To opcjonalne</b> — bez Garmina aktywności i kroki dodajesz ręcznie (przycisk „+ Dodaj” w panelu Aktywność).</p>
          <ol class="small stack" style="padding-left:18px;margin:0">
            <li>Zaloguj się na <b>connect.garmin.com</b> (w przeglądarce, nie w aplikacji).</li>
            <li>Ustawienia → <b>Osobisty klucz API</b> → <b>Utwórz klucz</b> (wybierz okres ważności).</li>
            <li>Skopiuj klucz — Garmin pokazuje go <b>tylko raz</b> — i wklej poniżej.</li></ol>
          <div class="stack">${garminKeyForm()}</div>`}
        ${garminMsg ? html`<p class="small" role="status">${garminMsg}</p>` : ''}
        <p class="tiny muted">Klucz zapisujemy zaszyfrowany (AES-256) i używamy wyłącznie do odczytu Twoich danych o aktywności z Garmin Connect (kroki, treningi, tętno spoczynkowe). To dane o zdrowiu — przetwarzamy je za Twoją zgodą, a rozłączenie konta pozwala je usunąć.</p></section>

      <section class="card stack"><h2>Twoje dane (RODO)</h2>
        <button class="btn" data-export>Pobierz moje dane (JSON)</button>
        <button class="btn danger" data-delete>Usuń konto i wszystkie dane</button></section>

      <section class="card stack"><h2>O aplikacji</h2>
        <a href="/about">O aplikacji i licencje</a><a href="/privacy">Polityka prywatności</a>
        <p class="tiny muted">Dane produktów: Open Food Facts, licencja ODbL.</p></section>
      <button class="btn block" data-logout>Wyloguj się</button>`.toString();
    $('#appearance-slot', root).append(themePicker());
    fillVoices();
    refreshAi();
    const ib = installBanner({ force: !isStandalone() && isIos() });
    if (ib) $('#install-slot', root).append(ib);
  }

  function refreshAi() {
    Object.keys(VOICE_STYLES).forEach(async (k) => { const el = root.querySelector(`[data-ai="${k}"]`); if (el) el.hidden = !(await clipsFor(k)); });
  }
  function fillVoices() {
    const sel = root.querySelector('#pf-voice-name');
    if (!sel) return;
    const list = polishVoices(); const saved = savedVoiceName();
    const auto = `<option value="" ${saved ? '' : 'selected'}>Automatycznie — głos ${narratorGender() === 'female' ? 'kobiecy' : 'męski'}</option>`;
    sel.innerHTML = list.length ? auto + list.map((v) => `<option value="${v.name.replace(/"/g, '&quot;')}" ${saved === v.name ? 'selected' : ''}>${v.name.replace(/Microsoft |Online |\(Natural\)|Polish \(Poland\)/g, '').replace(/[\s-]+/g, ' ').trim()}${isFemaleVoice(v) ? ' — kobiecy' : isMaleVoice(v) ? ' — męski' : ''}</option>`).join('')
      : '<option>Domyślny głos systemu</option>';
    sel.disabled = !list.length;
  }
  const onVoices = () => { if (root.isConnected) fillVoices(); else window.removeEventListener('msj:voices', onVoices); };
  window.addEventListener('msj:voices', onVoices);

  async function save(patch, msg = 'Zapisano') {
    try { store.setMe(await api.patch('/profile', patch)); toast(msg, 'ok'); } catch (err) { toast(err.code === 'OFFLINE' ? 'Brak połączenia z serwerem' : err.message, 'error'); }
  }

  root.addEventListener('click', async (e) => {
    const sp = e.target.closest('[data-voice-style-play]');
    if (sp) return void announce(SAMPLE, { force: true, style: sp.dataset.voiceStylePlay });
    if (e.target.closest('[data-voice-praise]')) return void pickPraise(praiseDemoType()).then((t) => announce(t, { force: true }));
    if (e.target.closest('[data-voice-test]')) return void announce(SAMPLE, { force: true });
    if (e.target.closest('[data-change-body]')) return openBodyPicker({ onChange: render });
    if (e.target.closest('[data-save-name]')) return save({ displayName: $('#pf-name', root).value.trim() });
    if (e.target.closest('[data-save-meals]')) {
      const cfg = MEAL_ORDER.filter((k) => $(`[data-meal="${k}"]`, root).checked).map((k) => {
        const name = $(`[data-meal-name="${k}"]`, root).value.trim();
        return name && name !== MEALS[k] ? { key: k, name } : k;
      });
      if (!cfg.length) return toast('Włącz co najmniej jeden posiłek', 'error');
      await save({ mealConfig: cfg }); render(); return;
    }
    if (e.target.closest('[data-garmin-replace]')) { $('#garmin-replace', root).hidden = false; return; }
    if (e.target.closest('[data-garmin-save]')) {
      const apiKey = $('#gk-key', root).value.trim();
      if (apiKey.length < 10) { garminMsg = 'Wklej cały klucz API.'; return render(); }
      const keyExpiresAt = $('#gk-exp', root)?.value || null;
      garminBusy = true; garminMsg = 'Sprawdzam klucz w Garmin Connect…'; render();
      try {
        garmin = await api.put('/integrations/garmin', { apiKey, keyExpiresAt });
        garminMsg = 'Połączono. Pobieram aktywności z ostatnich 30 dni…';
        garminBusy = false; render();
        await syncGarmin(30);
      } catch (err) { garminBusy = false; garminMsg = err.code === 'OFFLINE' ? 'Brak połączenia z serwerem.' : err.message; render(); }
      return;
    }
    if (e.target.closest('[data-garmin-sync]')) return syncGarmin(30);
    if (e.target.closest('[data-garmin-off]')) {
      const purge = await confirmDialog('Rozłączyć Garmin? Usuniemy zapisany klucz. Czy usunąć też zaimportowane z Garmina aktywności i kroki?', { ok: 'Rozłącz i usuń dane', danger: true });
      const keep = !purge && await confirmDialog('Rozłączyć Garmin, ale zostawić zaimportowane dane?', { ok: 'Rozłącz, zostaw dane' });
      if (!purge && !keep) return;
      try { await api.del(`/integrations/garmin${purge ? '?purge=1' : ''}`); garmin = { connected: false }; garminMsg = 'Rozłączono.'; render(); } catch (err) { toast(err.message, 'error'); }
      return;
    }
    if (e.target.closest('[data-export]')) {
      try {
        const data = await api.get('/account/export');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
        a.download = 'msj-fit-dane.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      } catch (err) { toast(err.message, 'error'); }
      return;
    }
    if (e.target.closest('[data-delete]')) return deleteAccount();
    if (e.target.closest('[data-logout]')) return logout();
  });
  root.addEventListener('change', (e) => {
    if (e.target.id === 'pf-narrator') {
      saveNarrator(e.target.value);
      saveVoiceName('');                       // ręcznie wybrany głos przeglądarki mógłby być innej płci niż nowy lektor
      fillVoices(); refreshAi();
      announce(SAMPLE, { force: true });
    }
    if (e.target.id === 'pf-voice') {
      rememberVoice(e.target.checked);
      if (!e.target.checked) stopVoice();
      if (e.target.checked) announce('Powiadomienia dźwiękowe włączone.', { force: true });
      save({ voiceNotifications: e.target.checked }, e.target.checked ? 'Powiadomienia włączone' : 'Powiadomienia wyłączone');
    }
    if (e.target.name === 'pf-voice-style') {
      saveVoiceStyle(e.target.value);
      announce(SAMPLE, { force: true });
    }
    if (e.target.id === 'pf-voice-name') {
      saveVoiceName(e.target.value);
      announce(SAMPLE, { force: true });
    }
    if (e.target.id === 'pf-genre') {
      const v = e.target.value || null;
      player.setGenre(v);
      save({ musicGenre: v, ...(v ? { musicEnabled: true } : {}) });
    }
  });

  function deleteAccount() {
    const body = el(html`<p>Ta operacja jest <b>nieodwracalna</b>: usuniemy konto, dziennik, wagi, cele i Twoje produkty. Potwierdź hasłem.</p>
      <form class="stack"><div class="field"><label for="del-pw">Hasło</label><div class="pw-wrap"><input class="input" id="del-pw" type="password" autocomplete="current-password" required>${pwToggle}</div><div class="field-error" role="alert"></div></div>
      <button class="btn danger block" type="submit">Usuń konto na stałe</button></form>`);
    const sheet = openSheet({ title: 'Usuń konto', content: body });
    $('form', body).addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api.del('/account', { password: $('#del-pw', body).value });
        sheet.close();
        await clearAndLeave();
      } catch (err) { $('.field-error', body).textContent = err.code === 'WRONG_PASSWORD' ? 'Nieprawidłowe hasło' : err.message; }
    });
  }

  async function clearAndLeave() {
    player.stop();
    sessionStorage.clear();
    await clearCache();
    store.setMe(null);
    go('/login', { replace: true });
  }

  async function logout() {
    if (await pendingCount()) {
      await flushQueue();
      if (await pendingCount() && !(await confirmDialog('Masz niezsynchronizowane zmiany (offline). Po wylogowaniu zostaną utracone. Wylogować mimo to?', { ok: 'Wyloguj' }))) return;
    }
    try { await api.post('/auth/logout'); } catch { /* offline — ciasteczko wygaśnie samo */ }
    await clearAndLeave();
  }

  render();
  loadGarmin();
  return root;
}
