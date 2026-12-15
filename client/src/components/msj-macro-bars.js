// <msj-macro-bars> — paski Białko / Węglowodany / Tłuszcz. Ustaw: el.setData({ totals, goal }).
import { fmt } from '../lib/format.js';

const ROWS = [
  ['proteinG', 'Białko', 'protein'],
  ['carbsG', 'Węglowodany', 'carbs'],
  ['fatG', 'Tłuszcz', 'fat'],
];

class MsjMacroBars extends HTMLElement {
  setData({ totals = {}, goal = {} }) {
    this.innerHTML = `<div class="macro">${ROWS.map(([key, label, cls]) => {
      const eaten = totals[key] || 0;
      const target = goal[key] || 0;
      const pct = target ? Math.min(100, (eaten / target) * 100) : 0;
      return `<div class="macro-row">
        <div class="head"><span class="c-${cls}"><b>${label}</b></span><span class="num">${fmt.int(eaten)} / ${fmt.int(target)} g</span></div>
        <div class="progress" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="${target}" aria-valuenow="${Math.round(eaten)}"><i class="bg-${cls}" style="width:${pct}%"></i></div>
      </div>`;
    }).join('')}</div>`;
  }
}
customElements.define('msj-macro-bars', MsjMacroBars);
