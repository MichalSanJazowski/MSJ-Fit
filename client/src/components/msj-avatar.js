// <msj-avatar sex="male" body="average" [width="100"] [frame="2"]>
// Obracająca się sylwetka z paska 72 klatek (co 5°, klatka 200×400). Obrót jest płynny: pętla requestAnimationFrame
// nakłada sąsiednie klatki z przezroczystością proporcjonalną do ułamka kąta (60 fps zamiast „skakania” co klatkę).
// Przeciągnięcie = ręczny obrót; po puszczeniu auto-obrót wraca po 2 s. `frame` (w krokach 10°) = pozycja statyczna.
export const FRAMES = 72;
const ROTATION_S = 12;       // pełny obrót
const PX_PER_FRAME = 3.5;    // czułość przeciągania
const urls = new Map();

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
  #a = null;
  #b = null;
  #angle = 0;          // w klatkach (ułamkowe)
  #raf = 0;
  #last = 0;
  #drag = null;
  #resumeAt = 0;
  #visible = true;
  #io = null;
  #onVis = () => this.#tick();

  connectedCallback() {
    this.#render();
    document.addEventListener('visibilitychange', this.#onVis);
    this.#io = new IntersectionObserver(([e]) => { this.#visible = e.isIntersecting; this.#tick(); });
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
    cancelAnimationFrame(this.#raf);
    this.#raf = 0;
  }
  attributeChangedCallback() { if (this.isConnected) this.#render(); }

  get #w() { return Number(this.getAttribute('width')) || 100; }
  get #animated() { return !this.hasAttribute('frame') && !reduced(); }

  async #render() {
    const w = this.#w;
    const h = w * 2;
    this.style.width = `${w}px`;
    this.style.height = `${h}px`;
    this.style.position = 'relative';
    this.setAttribute('role', 'img');
    this.setAttribute('aria-label', 'Animowana sylwetka — przeciągnij, aby obrócić');
    this.innerHTML = '<div class="avatar-sprite" style="position:absolute;inset:0"></div><div class="avatar-sprite" style="position:absolute;inset:0;opacity:0"></div>';
    [this.#a, this.#b] = this.children;
    const key = `${this.getAttribute('sex') || 'male'}-${this.getAttribute('body') || 'average'}`;
    const url = await spriteUrl(key);
    for (const l of [this.#a, this.#b]) {
      l.style.backgroundImage = `url(${url})`;
      l.style.backgroundSize = `${FRAMES * w}px ${h}px`;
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
    const frac = a - i;
    this.#a.style.backgroundPosition = `${-i * w}px 0`;
    this.#b.style.backgroundPosition = `${-((i + 1) % FRAMES) * w}px 0`;
    this.#b.style.opacity = String(frac);
  }

  #tick() {
    const run = this.#animated && this.#visible && document.visibilityState !== 'hidden';
    if (run && !this.#raf) { this.#last = performance.now(); this.#raf = requestAnimationFrame(this.#loop); }
    if (!run && this.#raf) { cancelAnimationFrame(this.#raf); this.#raf = 0; }
  }

  #loop = (now) => {
    this.#raf = 0;
    const dt = Math.min(0.1, (now - this.#last) / 1000);
    this.#last = now;
    if (!this.#drag && now >= this.#resumeAt) { this.#angle += (dt * FRAMES) / ROTATION_S; this.#paint(); }
    this.#tick();
    if (!this.#raf && this.#animated && this.#visible) this.#raf = requestAnimationFrame(this.#loop);
  };

  #down = (e) => {
    this.#drag = { x: e.clientX, start: this.#angle };
    this.classList.add('dragging');
    this.setPointerCapture?.(e.pointerId);
  };
  #move = (e) => {
    if (!this.#drag) return;
    this.#angle = this.#drag.start - (e.clientX - this.#drag.x) / PX_PER_FRAME; // przeciąganie w prawo obraca w prawo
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
