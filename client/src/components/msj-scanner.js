// <msj-scanner> — pełnoekranowy skaner kodów kreskowych (SPEC §7.2).
// Zdarzenia: 'detect' {code}, 'manual' (wpisz kod ręcznie), 'close'.
import { icon, html } from '../lib/dom.js';
import { Scanner } from '../scanner/scanner.js';

class MsjScanner extends HTMLElement {
  #scanner = new Scanner();
  #torch = false;

  connectedCallback() {
    this.innerHTML = html`<div class="scanner" role="dialog" aria-modal="true" aria-label="Skaner kodów kreskowych">
      <video autoplay playsinline muted></video>
      <div class="scanner-top">
        <button class="icon-btn" data-close aria-label="Zamknij skaner" style="color:#fff">${icon('x', 26)}</button>
        <button class="icon-btn" data-torch aria-label="Włącz latarkę" hidden style="color:#fff">${icon('flash', 24)}</button>
      </div>
      <div class="frame" aria-hidden="true"></div>
      <div class="msg" role="status" hidden></div>
      <div class="scanner-bottom">
        <button class="btn" data-manual>${icon('keyboard', 20)} Wpisz kod ręcznie</button>
      </div>
    </div>`.toString();
    this.addEventListener('click', this.#click);
    this.#start();
  }

  disconnectedCallback() {
    this.removeEventListener('click', this.#click);
    this.#scanner.stop();
  }

  #msg(text, sticky = false) {
    const m = this.querySelector('.msg');
    m.innerHTML = text;
    m.hidden = !text;
    if (text && !sticky) setTimeout(() => { m.hidden = true; }, 2500);
  }

  async #start() {
    this.#scanner.addEventListener('detect', (e) => this.dispatchEvent(new CustomEvent('detect', { detail: e.detail })));
    this.#scanner.addEventListener('invalid', () => this.#msg('Nieprawidłowy kod (błędna suma kontrolna). Spróbuj ponownie.'));
    try {
      if (!(await Scanner.hasCamera())) throw Object.assign(new Error('no camera api'), { name: 'NotFoundError' });
      await this.#scanner.start(this.querySelector('video'));
      this.querySelector('[data-torch]').hidden = !this.#scanner.torchSupported;
    } catch (err) {
      const denied = err.name === 'NotAllowedError' || err.name === 'SecurityError';
      this.#msg(denied
        ? '<b>Brak zgody na kamerę.</b><br>Włącz dostęp do kamery dla tej strony w ustawieniach przeglądarki (ikona kłódki przy adresie), a następnie odśwież stronę. Możesz też wpisać kod ręcznie.'
        : '<b>Nie znaleziono kamery.</b><br>Wpisz kod kreskowy ręcznie.', true);
    }
  }

  #click = async (e) => {
    if (e.target.closest('[data-close]')) this.dispatchEvent(new Event('close'));
    else if (e.target.closest('[data-manual]')) this.dispatchEvent(new Event('manual'));
    else if (e.target.closest('[data-torch]')) {
      this.#torch = !this.#torch;
      if (!(await this.#scanner.setTorch(this.#torch))) this.#torch = !this.#torch;
    }
  };
}
customElements.define('msj-scanner', MsjScanner);
