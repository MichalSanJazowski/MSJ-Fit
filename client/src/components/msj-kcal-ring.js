// <msj-kcal-ring> — pierścień kalorii: w środku „Pozostało X kcal”. Ustaw: ring.setData({ target, eaten }).
import { esc } from '../lib/dom.js';
import { fmt } from '../lib/format.js';

class MsjKcalRing extends HTMLElement {
  setData({ target = 0, eaten = 0 }) {
    const left = Math.round(target - eaten);
    const over = left < 0;
    const size = 150;
    const stroke = 13;
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const ratio = target > 0 ? Math.min(1, eaten / target) : 0;
    this.innerHTML = `
      <div class="ring-wrap" role="img" aria-label="${esc(over ? `Przekroczono o ${-left} kcal` : `Pozostało ${left} kcal`)}">
        <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
          <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--card-2)" stroke-width="${stroke}"/>
          <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${over ? 'var(--danger)' : 'var(--accent)'}"
            stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - ratio)}"
            style="transition: stroke-dashoffset .6s ease"/>
        </svg>
        <div class="ring-center ${over ? 'over' : ''}">
          <div class="small muted">${over ? 'Przekroczono o' : 'Pozostało'}</div>
          <div class="big num">${fmt.int(Math.abs(left))}</div>
          <div class="small muted">kcal</div>
        </div>
      </div>
      <div class="ring-eq num"><span>Cel <b>${fmt.int(target)}</b></span><span>−</span><span>Jedzenie <b>${fmt.int(eaten)}</b></span><span>=</span><span>${over ? 'Nadmiar' : 'Pozostało'} <b>${fmt.int(Math.abs(left))}</b></span></div>`;
  }
}
customElements.define('msj-kcal-ring', MsjKcalRing);
