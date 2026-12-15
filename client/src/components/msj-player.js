// <msj-player> — mini-odtwarzacz w górnym pasku (mobile) / z suwakiem i wyborem gatunku (web). Panel rozwijany po kliknięciu.
import { html, icon, openSheet, el, debounce } from '../lib/dom.js';
import { player } from '../music/player.js';
import { GENRES, genreByKey } from '../music/genres.js';
import { store } from '../store.js';
import { api } from '../api.js';

class MsjPlayer extends HTMLElement {
  #off = [];
  #panel = null;
  #persist = debounce(() => {
    api.patch('/profile', { musicVolume: Math.round(player.volume * 100) / 100 }).catch(() => {});
  }, 800);

  connectedCallback() {
    this.addEventListener('click', this.#click);
    this.addEventListener('input', this.#input);
    this.addEventListener('change', this.#change);
    player.addEventListener('state', this.#rerender);
    player.addEventListener('volume', this.#syncSliders);
    player.addEventListener('persist', this.#persist);
    this.#off.push(store.on('me', () => { this.#syncFromProfile(); this.#rerender(); }));
    this.#syncFromProfile();
    this.#render();
  }
  disconnectedCallback() {
    this.removeEventListener('click', this.#click);
    this.removeEventListener('input', this.#input);
    this.removeEventListener('change', this.#change);
    player.removeEventListener('state', this.#rerender);
    player.removeEventListener('volume', this.#syncSliders);
    player.removeEventListener('persist', this.#persist);
    this.#off.forEach((f) => f());
  }

  #syncFromProfile() {
    const p = store.profile;
    if (!p) return;
    if (localStorage.getItem('msj.volume') === null && p.musicVolume != null) player.volume = Number(p.musicVolume);
    if (p.musicGenre && p.musicGenre !== player.genre) player.setGenre(p.musicGenre);
    if (!p.musicGenre && player.genre) player.setGenre(null);
    if (p.musicEnabled === false && player.playing) player.pause();
  }

  #rerender = () => { this.#render(); this.#renderPanel(); };
  /** Aktualizuje pozycje suwaków głośności bez przerysowania (płynne przeciąganie; drugi suwak podąża za pierwszym). */
  #syncSliders = () => {
    for (const root of [this, this.#panel?.body]) {
      root?.querySelectorAll('[data-vol]').forEach((i) => { if (i !== document.activeElement) i.value = String(player.volume); });
    }
  };

  #render() {
    const p = store.profile;
    if (!p?.musicGenre) { this.hidden = true; this.innerHTML = ''; return; }
    this.hidden = false;
    if (p.musicEnabled === false) {
      this.innerHTML = html`<div class="player"><button class="icon-btn player-mini-icon" data-act="enable" aria-label="Włącz muzykę">${icon('music')}</button></div>`.toString();
      return;
    }
    const t = player.track;
    const long = (t?.title || '').length > 26;
    const playIcon = player.loading && !player.playing ? html`<span class="spinner"></span>` : icon(player.playing ? 'pause' : 'play', 24);
    this.innerHTML = html`<div class="player">
      <button class="cover" data-act="expand" aria-label="Rozwiń odtwarzacz" style="${t?.cover ? `background-image:url("${encodeURI(t.cover)}")` : ''}"></button>
      <button class="meta" data-act="expand" aria-label="Rozwiń odtwarzacz">
        <div class="title ${long ? 'scroll' : ''}"><span>${t?.title || (player.error ? 'Muzyka niedostępna' : 'Ładowanie…')}${long ? ` · ${t.title}` : ''}</span></div>
        <div class="artist">${player.error || (!player.hasInteracted && t ? html`<span class="hint">Włącz muzykę ▶</span>` : t?.artist || GENRES.find((g) => g.key === store.profile.musicGenre)?.label)}</div>
      </button>
      <div class="ctrl">
        <button class="icon-btn sm" data-act="prev" aria-label="Poprzedni utwór">${icon('prev', 20)}</button>
        <button class="icon-btn" data-act="toggle" aria-label="${player.playing ? 'Pauza' : 'Odtwórz'}">${playIcon}</button>
        <button class="icon-btn sm" data-act="next" aria-label="Następny utwór">${icon('next', 20)}</button>
      </div>
      ${this.#volumeControl('vol-inline')}
      <select class="input genre-select" data-genre aria-label="Gatunek muzyczny">${GENRES.map((g) => html`<option value="${g.key}" ${g.key === player.genre ? 'selected' : ''}>${g.label}</option>`)}</select>
      <button class="icon-btn sm vol-btn" data-act="expand" aria-label="Głośność">${icon(player.muted ? 'mute' : 'volume', 20)}</button>
    </div>`.toString();
  }

  /** iOS: brak programowej głośności → zamiast suwaka przycisk wyciszenia (§9.3). */
  #volumeControl(cls = 'vol') {
    if (!player.volumeSupported) {
      return html`<div class="${cls}"><button class="icon-btn sm" data-act="mute" aria-label="${player.muted ? 'Włącz dźwięk' : 'Wycisz'}">${icon(player.muted ? 'mute' : 'volume', 20)}</button></div>`;
    }
    return html`<div class="${cls}"><button class="icon-btn sm" data-act="mute" aria-label="${player.muted ? 'Włącz dźwięk' : 'Wycisz'}">${icon(player.muted ? 'mute' : 'volume', 20)}</button>
      <input type="range" min="0" max="1" step="0.001" value="${player.muted ? 0 : player.volume}" data-vol aria-label="Głośność" style="width:90px"></div>`;
  }

  #openPanel() {
    const body = el('', 'div', 'player-panel');
    this.#panel = { body, sheet: openSheet({ title: 'Muzyka', content: body, onClose: () => { this.#panel = null; } }) };
    body.addEventListener('click', this.#click);
    body.addEventListener('input', this.#input);
    body.addEventListener('change', this.#change);
    this.#renderPanel();
  }

  #renderPanel() {
    if (!this.#panel) return;
    const t = player.track;
    const g = genreByKey(player.genre);
    this.#panel.body.innerHTML = html`
      <div class="big-cover" style="${t?.cover ? `background-image:url("${encodeURI(t.cover)}")` : ''}"></div>
      <div><div style="font-weight:700">${t?.title || 'Ładowanie…'}</div><div class="muted small">${t?.artist || ''}</div>
        ${t?.license ? html`<div class="tiny muted">Licencja: ${t.licenseUrl ? html`<a href="${t.licenseUrl}" target="_blank" rel="noopener">${t.license}</a>` : t.license}</div>` : ''}</div>
      ${player.error ? html`<div class="notice warn">${player.error}</div>` : ''}
      <div class="row"><button class="icon-btn" data-act="prev" aria-label="Poprzedni utwór">${icon('prev', 26)}</button>
        <button class="btn primary" data-act="toggle" style="min-width:64px">${icon(player.playing ? 'pause' : 'play', 24)}</button>
        <button class="icon-btn" data-act="next" aria-label="Następny utwór">${icon('next', 26)}</button></div>
      ${this.#volumeControl('vol')}
      <div class="field" style="width:100%"><label for="pl-genre">Gatunek</label>
        <select id="pl-genre" class="input" data-genre>${GENRES.map((x) => html`<option value="${x.key}" ${x.key === g?.key ? 'selected' : ''}>${x.emoji} ${x.label}</option>`)}</select></div>
      <button class="btn ghost block" data-act="disable">Wyłącz muzykę</button>`.toString();
  }

  #click = (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    switch (b.dataset.act) {
      case 'toggle': player.toggle(); break;
      case 'next': player.next(); break;
      case 'prev': player.prev(); break;
      case 'mute': player.toggleMute(); break;
      case 'expand': this.#openPanel(); break;
      case 'enable': this.#setEnabled(true); break;
      case 'disable': this.#panel?.sheet.close(); this.#setEnabled(false); break;
      default:
    }
  };
  #input = (e) => { if (e.target.matches('[data-vol]')) player.setVolume(Number(e.target.value)); };
  #change = async (e) => {
    if (!e.target.matches('[data-genre]')) return;
    const genre = e.target.value;
    player.setGenre(genre); // zachowuje stan: gra → płynne przejście, pauza → nic nie startuje
    api.patch('/profile', { musicGenre: genre }).then((r) => store.setMe(r)).catch(() => {});
  };

  async #setEnabled(on) {
    if (!on) player.pause();
    try { store.setMe(await api.patch('/profile', { musicEnabled: on })); } catch { /* offline */ }
    if (on) player.play();
  }
}
customElements.define('msj-player', MsjPlayer);
