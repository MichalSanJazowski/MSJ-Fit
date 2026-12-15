// <msj-avatar sex="male" body="average" [width="100"] [frame="2"]>
// Sylwetka 3D renderowana w czasie rzeczywistym (three.js, modele z tools/avatar-generator/export-meshes.js).
//  • bez `frame`: obracająca się postać — obrót liczony z zegara, więc płynny przy 60/120/144 Hz; przeciąganie = ręczny obrót
//    z bezwładnością, a zmiana budowy płynnie „morfuje” model;
//  • z `frame` (w krokach 10°): statyczna miniatura (jeden wspólny renderer, bez osobnego kontekstu WebGL na element).
// Gdy WebGL jest niedostępny lub modele się nie wczytają, komponent wraca do pasków sprite'ów (72 klatki, obrót z mieszaniem klatek).
export const FRAMES = 72;
const ROTATION_S = 12;       // pełny obrót (sprite'y)
const PX_PER_FRAME = 3.5;    // czułość przeciągania (sprite'y)
const urls = new Map();

let mod3d = null;
const load3d = () => (mod3d ||= import('./avatar3d.js'));

/** Szuka docelowych grafik .webp; gdy ich nie ma — wbudowane placeholdery .svg. */
export function spriteUrl(key) {
  if (!urls.has(key)) {
    urls.set(key, new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(`/avatars/${key}.webp`);
      img.onerror = () => resolve(`/avatars/${key}.svg`);
      img.src = `/avatars/${key}.webp`;
    }));
  }
  return urls.get(key);
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

class MsjAvatar extends HTMLElement {
  static observedAttributes = ['sex', 'body', 'width', 'frame'];
  #hero = null;        // uchwyt 3D (obracająca się postać)
  #token = 0;          // unieważnia spóźnione, asynchroniczne renderowanie
  #mode = '';          // '3d' | 'sprite'
  // — tryb sprite'ów (zapas) —
  #a = null;
  #b = null;
  #angle = 0;
  #raf = 0;
  #last = 0;
  #drag = null;
  #resumeAt = 0;
  #visible = true;
  #io = null;
  #onVis = () => this.#sync();

  connectedCallback() {
    this.#render();
    document.addEventListener('visibilitychange', this.#onVis);
    this.#io = new IntersectionObserver(([e]) => { this.#visible = e.isIntersecting; this.#sync(); });
    this.#io.observe(this);
    if (!this.hasAttribute('frame')) {
      this.addEventListener('pointerdown', this.#down);
      this.addEventListener('pointermove', this.#move);
      this.addEventListener('pointerup', this.#up);
      this.addEventListener('pointercancel', this.#up);
    }
  }
  disconnectedCallback() {
    document.removeEventListener('visibilitychange', this.#onVis);
    this.#io?.disconnect();
    this.#token += 1;
    cancelAnimationFrame(this.#raf);
    this.#raf = 0;
    this.#hero?.destroy();
    this.#hero = null;
    this.#mode = '';
  }
  attributeChangedCallback(name, oldV, newV) {
    if (!this.isConnected || oldV === newV) return;
    // Zmiana budowy/płci/rozmiaru na żywej postaci 3D — bez przebudowy komponentu (budowa „morfuje” płynnie).
    if (this.#hero && !this.hasAttribute('frame') && (name === 'body' || name === 'sex')) {
      this.#hero.setVariant(this.getAttribute('sex') || 'male', this.getAttribute('body') || 'average').catch(() => this.#render());
      return;
    }
    if (this.#hero && name === 'width') {
      this.style.width = `${this.#w}px`; this.style.height = `${this.#w * 2}px`;
      this.#hero.setSize(this.#w);
      return;
    }
    this.#render();
  }

  get #w() { return Number(this.getAttribute('width')) || 100; }
  get #sex() { return this.getAttribute('sex') || 'male'; }
  get #type() { return this.getAttribute('body') || 'average'; }
  get #isThumb() { return this.hasAttribute('frame'); }
  get #animated() { return !this.#isThumb && !reduced(); }

  #frame() {
    const w = this.#w;
    this.style.width = `${w}px`;
    this.style.height = `${w * 2}px`;
    this.style.position = 'relative';
    this.setAttribute('role', 'img');
    this.setAttribute('aria-label', this.#isThumb ? 'Sylwetka' : 'Sylwetka 3D — przeciągnij, aby obrócić');
  }

  async #render() {
    const token = ++this.#token;
    this.#hero?.destroy();
    this.#hero = null;
    cancelAnimationFrame(this.#raf); this.#raf = 0;
    this.innerHTML = '';
    this.#frame();
    try {
      const m = await load3d();
      if (token !== this.#token) return;
      if (!m.webglSupported()) throw new Error('WebGL niedostępny');
      if (this.#isThumb) {
        const url = await m.renderThumb(this.#sex, this.#type, { width: this.#w, yawDeg: Number(this.getAttribute('frame')) * 10 });
        if (token !== this.#token) return;
        this.#mode = '3d';
        this.innerHTML = `<div style="position:absolute;inset:0;background:url(${url}) center/contain no-repeat"></div>`;
        return;
      }
      this.#mode = '3d';
      this.#hero = m.mountHero(this, { width: this.#w, sex: this.#sex, type: this.#type, still: reduced(), startYaw: reduced() ? 0.35 : 0 });
      await this.#hero.ready;
      if (token !== this.#token) return;
      this.#sync();
    } catch (err) {
      if (token !== this.#token) return;
      this.#hero?.destroy();
      this.#hero = null;
      if (err?.message !== 'WebGL niedostępny') console.warn('[msj-avatar] tryb 3D niedostępny, używam sprite\'ów:', err?.message || err);
      await this.#renderSprite(token);
    }
  }

  #sync() {
    const on = this.#visible && document.visibilityState !== 'hidden';
    if (this.#mode === '3d') this.#hero?.setActive(on);
    else this.#tick();
  }

  // ---------- zapas: paski sprite'ów ----------
  async #renderSprite(token) {
    this.#mode = 'sprite';
    this.innerHTML = '<div class="avatar-sprite" style="position:absolute;inset:0"></div><div class="avatar-sprite" style="position:absolute;inset:0;opacity:0"></div>';
    [this.#a, this.#b] = this.children;
    const w = this.#w;
    const url = await spriteUrl(`${this.#sex}-${this.#type}`);
    if (token !== this.#token) return;
    for (const l of [this.#a, this.#b]) {
      l.style.backgroundImage = `url(${url})`;
      l.style.backgroundSize = `${FRAMES * w}px ${w * 2}px`;
    }
    const f = this.getAttribute('frame');
    if (f !== null) this.#angle = (Number(f) * FRAMES) / 36;
    this.#paint();
    this.#tick();
  }

  #paint() {
    if (!this.#a) return;
    const w = this.#w;
    const a = ((this.#angle % FRAMES) + FRAMES) % FRAMES;
    const i = Math.floor(a);
    this.#a.style.backgroundPosition = `${-i * w}px 0`;
    this.#b.style.backgroundPosition = `${-((i + 1) % FRAMES) * w}px 0`;
    this.#b.style.opacity = String(a - i);
  }

  #tick() {
    const run = this.#mode === 'sprite' && this.#animated && this.#visible && document.visibilityState !== 'hidden';
    if (run && !this.#raf) { this.#last = performance.now(); this.#raf = requestAnimationFrame(this.#loop); }
    if (!run && this.#raf) { cancelAnimationFrame(this.#raf); this.#raf = 0; }
  }

  #loop = (now) => {
    this.#raf = 0;
    const dt = Math.min(0.1, (now - this.#last) / 1000);
    this.#last = now;
    if (!this.#drag && now >= this.#resumeAt) { this.#angle += (dt * FRAMES) / ROTATION_S; this.#paint(); }
    this.#tick();
    if (!this.#raf && this.#mode === 'sprite' && this.#animated && this.#visible) this.#raf = requestAnimationFrame(this.#loop);
  };

  #down = (e) => {
    if (this.#mode !== 'sprite') return;   // w trybie 3D przeciąganiem zajmuje się canvas
    this.#drag = { x: e.clientX, start: this.#angle };
    this.classList.add('dragging');
    this.setPointerCapture?.(e.pointerId);
  };
  #move = (e) => {
    if (!this.#drag) return;
    this.#angle = this.#drag.start - (e.clientX - this.#drag.x) / PX_PER_FRAME;
    this.#paint();
  };
  #up = () => {
    if (!this.#drag) return;
    this.#drag = null;
    this.classList.remove('dragging');
    this.#resumeAt = performance.now() + 2000;
  };
}

customElements.define('msj-avatar', MsjAvatar);
