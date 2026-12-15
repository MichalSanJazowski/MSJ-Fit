// Silnik skanera: kamera + dekodowanie (natywny BarcodeDetector albo WASM w workerze), ~8–10 klatek/s.
import { normalizeBarcode } from './ean.js';

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
const INTERVAL_MS = 110;

export class Scanner extends EventTarget {
  stream = null;
  video = null;
  torchSupported = false;
  mode = null; // 'native' | 'wasm'
  #timer = null;
  #worker = null;
  #detector = null;
  #busy = false;
  #canvas = null;
  #reqId = 0;
  #stopped = false;
  #lastInvalid = 0;

  static async hasCamera() {
    return Boolean(navigator.mediaDevices?.getUserMedia);
  }

  async start(video) {
    this.video = video;
    this.#stopped = false;
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
    video.srcObject = this.stream;
    video.setAttribute('playsinline', '');
    video.muted = true;
    await video.play();

    const track = this.stream.getVideoTracks()[0];
    this.torchSupported = Boolean(track.getCapabilities?.().torch);

    await this.#pickDecoder();
    this.#timer = setInterval(() => this.#tick(), INTERVAL_MS);
  }

  async #pickDecoder() {
    if ('BarcodeDetector' in window) {
      try {
        const supported = await window.BarcodeDetector.getSupportedFormats();
        if (supported.includes('ean_13')) {
          this.#detector = new window.BarcodeDetector({ formats: FORMATS.filter((f) => supported.includes(f)) });
          this.mode = 'native';
          return;
        }
      } catch { /* przechodzimy na WASM */ }
    }
    this.mode = 'wasm';
    this.#worker = new Worker(new URL('./decoder.worker.js', import.meta.url), { type: 'module' });
    this.#worker.onmessage = ({ data }) => {
      this.#busy = false;
      if (data.id === this.#reqId) this.#handle(data.results.map((r) => ({ text: r.text, format: r.format })));
    };
    this.#worker.onerror = () => { this.#busy = false; };
  }

  async #tick() {
    const v = this.video;
    if (this.#stopped || this.#busy || !v || v.readyState < 2 || !v.videoWidth) return;
    this.#busy = true;
    try {
      if (this.mode === 'native') {
        const found = await this.#detector.detect(v);
        this.#busy = false;
        this.#handle(found.map((f) => ({ text: f.rawValue, format: f.format })));
      } else {
        const scale = Math.min(1, 800 / v.videoWidth);
        const w = Math.round(v.videoWidth * scale);
        const h = Math.round(v.videoHeight * scale);
        this.#canvas ||= document.createElement('canvas');
        this.#canvas.width = w;
        this.#canvas.height = h;
        const ctx = this.#canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(v, 0, 0, w, h);
        const { data } = ctx.getImageData(0, 0, w, h);
        this.#reqId += 1;
        this.#worker.postMessage({ id: this.#reqId, width: w, height: h, buffer: data.buffer }, [data.buffer]);
      }
    } catch {
      this.#busy = false;
    }
  }

  #handle(results) {
    if (this.#stopped) return;
    for (const r of results) {
      const n = normalizeBarcode(r.text, r.format);
      if (n?.code) {
        navigator.vibrate?.(80);
        this.stop();
        this.dispatchEvent(new CustomEvent('detect', { detail: { code: n.code } }));
        return;
      }
      if (n?.invalid && Date.now() - this.#lastInvalid > 2500) {
        this.#lastInvalid = Date.now();
        this.dispatchEvent(new CustomEvent('invalid'));
      }
    }
  }

  async setTorch(on) {
    const track = this.stream?.getVideoTracks()[0];
    if (!track) return false;
    try {
      await track.applyConstraints({ advanced: [{ torch: on }] });
      return true;
    } catch {
      return false;
    }
  }

  stop() {
    this.#stopped = true;
    clearInterval(this.#timer);
    this.#worker?.terminate();
    this.#worker = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    if (this.video) this.video.srcObject = null;
  }
}
