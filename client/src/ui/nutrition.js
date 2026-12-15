import { html } from '../lib/dom.js';
import { fmt } from '../lib/format.js';
import { scaleNutrients } from '@shared/nutrition-calc.js';

/** Podgląd kcal i makro dla gramatury (karta produktu / edycja wpisu). */
export function nutrientsGrid(n) {
  return html`<div class="live-nutr num">
    <div><b>${fmt.num(n.kcal, 0)}</b><span>kcal</span></div>
    <div><b class="c-protein">${fmt.num(n.proteinG, 1)}</b><span>Białko g</span></div>
    <div><b class="c-carbs">${fmt.num(n.carbsG, 1)}</b><span>Węgl. g</span></div>
    <div><b class="c-fat">${fmt.num(n.fatG, 1)}</b><span>Tłuszcz g</span></div></div>`;
}

export function extraLine(n) {
  const parts = [];
  if (n.sugarsG != null) parts.push(`cukry ${fmt.num(n.sugarsG, 1)} g`);
  if (n.saturatedFatG != null) parts.push(`nasycone ${fmt.num(n.saturatedFatG, 1)} g`);
  if (n.fiberG != null) parts.push(`błonnik ${fmt.num(n.fiberG, 1)} g`);
  if (n.saltG != null) parts.push(`sól ${fmt.num(n.saltG, 2)} g`);
  return parts.join(' • ');
}

export const productPer100 = (p) => ({
  kcal: p.kcal, proteinG: p.proteinG, carbsG: p.carbsG, sugarsG: p.sugarsG, fatG: p.fatG,
  saturatedFatG: p.saturatedFatG, fiberG: p.fiberG, saltG: p.saltG,
});

export const scaleProduct = (p, grams) => scaleNutrients(productPer100(p), grams);

export const parseNum = (v) => {
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
};
