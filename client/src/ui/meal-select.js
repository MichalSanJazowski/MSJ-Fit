import { html } from '../lib/dom.js';
import { store } from '../store.js';

export const mealOptions = (selected) => store.meals.map((m) => html`<option value="${m.key}" ${m.key === selected ? 'selected' : ''}>${m.name}</option>`);
export const mealName = (key) => store.meals.find((m) => m.key === key)?.name
  || ({ breakfast: 'Śniadanie', second_breakfast: 'Drugie śniadanie', lunch: 'Obiad', tea: 'Podwieczorek', dinner: 'Kolacja', snacks: 'Przekąski' })[key] || key;
