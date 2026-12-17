// Silnik odtwarzacza. Element <audio> żyje poza widokiem routera, więc muzyka gra przy zmianie ekranów (§9.3).
// Bez zależności od API aplikacji — trwałość ustawień wstrzykuje komponent (onPersist).
import { createProvider } from './providers/index.js';
import { bindMediaSession } from './media-session.js';

// v2: poprzednie zapisane kolejki powstały przy luźnym doborze stacji (mieszały gatunki) — nie używamy ich.
const LS = { queue: (g) => `msj.queue.v2.${g}`, vol: 'msj.volume', muted: 'msj.muted' };
const MAX_CONSECUTIVE_ERRORS = 4;

export class MusicPlayer extends EventTarget {
  audio = new Audio();
  provider = createProvider();
  genre = null;
  playing = false;
  loading = false;
  error = '';
  volume = 0.6;
  muted = false;
  hasInteracted = false;
  #errors = 0;
  #abort = null;
  #genreSeq = 0;
  #bound = false;
  // Głośność jest płynna: suwak (0–1) → wzmocnienie percepcyjne (v²) → wygładzanie rampą, bez „schodków”.
  #gain = 0;          // aktualne wzmocnienie ustawione na <audio>
  #fade = 1;          // mnożnik przejść (wyciszanie/wejście przy zmianie gatunku)
  #fadeFrom = 1;
  #fadeTo = 1;
  #fadeStart = 0;
  #fadeMs = 0;
  #fadeDone = null;
  #raf = 0;
  #lastT = 0;
  #duckLevel = 1;     // przyciszenie na czas mówienia lektora (1 = bez przyciszenia)
  #duckTarget = 1;

  constructor() {
    super();
    const a = this.audio;
    a.preload = 'none';
    a.setAttribute('playsinline', '');
    a.crossOrigin = null; // strumienie radiowe nie wysyłają CORS — nie chcemy analizy audio
    // iOS: właściwość volume jest tylko do odczytu — wykrywamy testem (§9.3).
    const before = a.volume;
    a.volume = 0.5;
    this.volumeSupported = a.volume === 0.5;
    a.volume = before;

    const v = Number(localStorage.getItem(LS.vol));
    if (Number.isFinite(v) && localStorage.getItem(LS.vol) !== null) this.volume = Math.min(1, Math.max(0, v));
    this.muted = localStorage.getItem(LS.muted) === '1';
    this.#gain = this.#targetGain();
    this.#applyVolume();

    a.addEventListener('playing', () => { this.playing = true; this.loading = false; this.#errors = 0; this.error = ''; this.#emit(); });
    a.addEventListener('pause', () => { this.playing = false; this.#emit(); });
    a.addEventListener('waiting', () => { this.loading = true; this.#emit(); });
    a.addEventListener('ended', () => this.next());
    a.addEventListener('error', () => this.#onError());
    document.body.append(a); // poza routerem
    a.style.display = 'none';
  }

  get track() { return this.provider.current(); }
  #emit() { this.dispatchEvent(new Event('state')); }

  #targetGain() { return this.muted ? 0 : this.volume * this.volume * this.#duckLevel; }

  /** Przycisza muzykę (np. gdy mówi lektor) i płynnie ją przywraca. Na iOS (brak programowej głośności) nic nie robi. */
  duck(on, level = 0.2) {
    this.#duckTarget = on ? level : 1;
    if (this.volumeSupported) this.#animate();
  }

  #applyVolume() {
    if (this.volumeSupported) this.audio.volume = Math.min(1, Math.max(0, this.#gain * this.#fade));
    else this.audio.muted = this.muted; // iOS: brak programowej głośności — tylko wyciszenie
  }

  /** Pętla rAF: wygładza zmiany głośności (stała czasowa ~70 ms) i prowadzi liniowe przejścia (fade). */
  #animate() {
    if (this.#raf || !this.volumeSupported) return;
    this.#lastT = performance.now();
    const step = (now) => {
      this.#raf = 0;
      const dt = Math.min(0.1, (now - this.#lastT) / 1000);
      this.#lastT = now;
      this.#duckLevel += (this.#duckTarget - this.#duckLevel) * (1 - Math.exp(-dt / 0.3));   // wolniej niż suwak: miękkie wejście i powrót
      const duckBusy = Math.abs(this.#duckTarget - this.#duckLevel) >= 0.003;
      if (!duckBusy) this.#duckLevel = this.#duckTarget;
      const target = this.#targetGain();
      this.#gain += (target - this.#gain) * (1 - Math.exp(-dt / 0.07));
      if (Math.abs(target - this.#gain) < 0.0005) this.#gain = target;
      let busy = this.#gain !== target || duckBusy;
      if (this.#fadeMs) {
        const t = Math.min(1, (now - this.#fadeStart) / this.#fadeMs);
        this.#fade = this.#fadeFrom + (this.#fadeTo - this.#fadeFrom) * t;
        if (t >= 1) { this.#fadeMs = 0; this.#fadeDone?.(); this.#fadeDone = null; } else busy = true;
      }
      this.#applyVolume();
      if (busy) this.#raf = requestAnimationFrame(step);
    };
    this.#raf = requestAnimationFrame(step);
  }

  /** Płynnie zmienia mnożnik przejścia (0 = cisza, 1 = pełna). Na iOS (brak volume) kończy od razu. */
  #rampFade(to, ms) {
    if (!this.volumeSupported || document.visibilityState === 'hidden') { this.#fade = to; this.#applyVolume(); return Promise.resolve(); }
    return new Promise((resolve) => {
      this.#fadeDone?.();
      this.#fadeFrom = this.#fade; this.#fadeTo = to; this.#fadeStart = performance.now(); this.#fadeMs = ms; this.#fadeDone = resolve;
      this.#animate();
    });
  }

  setVolume(v) {
    this.volume = Math.min(1, Math.max(0, v));
    localStorage.setItem(LS.vol, String(this.volume));
    const wasMuted = this.muted;
    if (this.muted && this.volume > 0) { this.muted = false; localStorage.setItem(LS.muted, '0'); }
    if (!this.volumeSupported) this.#applyVolume(); else this.#animate();
    // 'volume' nie przerysowuje komponentu (inaczej suwak „gubi” przeciąganie); 'state' tylko gdy zmienił się stan wyciszenia
    this.dispatchEvent(new Event(wasMuted !== this.muted ? 'state' : 'volume'));
    this.dispatchEvent(new Event('persist'));
  }
  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem(LS.muted, this.muted ? '1' : '0');
    if (!this.volumeSupported) this.#applyVolume(); else this.#animate();
    this.#emit();
  }

  /** Ustawia gatunek i przygotowuje kolejkę (bez odtwarzania — przeglądarki blokują autoplay). */
  async setGenre(genre, { autoplay = false } = {}) {
    if (!genre) { this.stop(); this.genre = null; this.#emit(); return; }
    if (genre === this.genre && this.provider.queue.length) { if (autoplay) this.play(); return; }
    // Zmiana gatunku zachowuje stan: gra → płynnie wyciszamy starą muzykę i wchodzimy z nową; pauza → nic nie startuje.
    const wasPlaying = this.playing && this.hasInteracted;
    const seq = ++this.#genreSeq;
    if (wasPlaying) await this.#rampFade(0, 350);
    if (seq !== this.#genreSeq) return; // w międzyczasie wybrano inny gatunek — liczy się ostatni wybór
    this.genre = genre;
    this.#abort?.abort();
    this.#abort = new AbortController();
    this.error = '';
    // Kolejka poprzedniego gatunku nie może zostać: inaczej gra stary strumień pod nową etykietą.
    this.provider.setQueue([], 0);
    // Ostatnia kolejka tego gatunku z localStorage — od razu jest co grać (§9.1).
    let loadedSaved = false;
    try {
      const saved = JSON.parse(localStorage.getItem(LS.queue(genre)) || 'null');
      if (saved?.tracks?.length) { this.provider.setQueue(saved.tracks, saved.index || 0); this.#load(false); loadedSaved = true; }
    } catch { /* uszkodzony zapis */ }
    this.loading = !this.provider.queue.length;
    this.#emit();
    try {
      const fresh = await this.provider.getQueue(genre, { signal: this.#abort.signal });
      localStorage.setItem(LS.queue(genre), JSON.stringify({ tracks: fresh.slice(0, 50), index: 0 }));
      // Bez zapisanej kolejki <audio> wciąż ma stację poprzedniego gatunku — trzeba załadować nową.
      if (!loadedSaved || !this.playing) this.#load(false);
      this.loading = false;
      if (autoplay || wasPlaying) {
        this.#fade = 0; this.#applyVolume();
        await this.play();
        // łagodne wejście nowej muzyki — dopiero gdy zacznie faktycznie grać (bufor strumienia bywa wolny)
        const fadeIn = () => { clearTimeout(guard); this.#rampFade(1, 700); };
        const guard = setTimeout(() => { this.audio.removeEventListener('playing', fadeIn); this.#rampFade(1, 200); }, 8000);
        this.audio.addEventListener('playing', fadeIn, { once: true });
      }
    } catch (err) {
      if (seq !== this.#genreSeq) return; // przerwane przez nowszy wybór gatunku — nie ruszamy głośności
      this.#fade = 1; this.#applyVolume();
      if (err.name === 'AbortError') return;
      this.loading = false;
      if (!this.provider.queue.length) this.error = 'Nie udało się pobrać muzyki. Spróbuj ponownie.';
    }
    this.#emit();
  }

  #load(play) {
    const t = this.track;
    if (!t) return;
    this.audio.src = t.src;
    this.audio.load();
    if (play) this.audio.play().catch((e) => this.#onPlayReject(e));
    this.#emit();
  }

  #onPlayReject(e) {
    if (e?.name === 'NotAllowedError') { this.playing = false; this.error = 'Dotknij ▶, aby włączyć muzykę.'; this.#emit(); }
    else if (e?.name !== 'AbortError') this.#onError();
  }

  #onError() {
    this.#errors += 1;
    if (this.#errors > MAX_CONSECUTIVE_ERRORS) {
      this.playing = false; this.loading = false;
      this.error = 'Ten strumień nie działa. Spróbuj inny gatunek lub następny utwór.';
      this.#emit();
      return;
    }
    this.next();
  }

  async play() {
    this.hasInteracted = true;
    if (!this.bindOnce()) return;
    if (!this.provider.queue.length && this.genre) await this.setGenre(this.genre);
    if (!this.audio.src || this.audio.src === location.href) this.#load(false);
    this.loading = true; this.#emit();
    this.audio.play().catch((e) => this.#onPlayReject(e));
  }
  pause() { this.audio.pause(); }
  toggle() { return this.playing || this.loading ? this.pause() : this.play(); }
  next() { this.provider.next(); this.#load(this.hasInteracted); }
  prev() { this.provider.prev(); this.#load(this.hasInteracted); }
  stop() { this.audio.pause(); this.audio.removeAttribute('src'); this.audio.load(); this.playing = false; this.loading = false; this.#emit(); }

  bindOnce() {
    if (!this.#bound) { bindMediaSession(this); this.#bound = true; }
    return true;
  }
}

export const player = new MusicPlayer();
