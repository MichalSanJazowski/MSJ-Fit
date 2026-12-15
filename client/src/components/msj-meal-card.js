// <msj-meal-card meal="breakfast" name="Śniadanie" kcal="320"> — zdarzenia: 'open' (karta), 'add' (przycisk +).
import { esc } from '../lib/dom.js';
import { fmt } from '../lib/format.js';

class MsjMealCard extends HTMLElement {
  static observedAttributes = ['name', 'kcal', 'meal'];
  connectedCallback() { this.#render(); this.addEventListener('click', this.#click); }
  disconnectedCallback() { this.removeEventListener('click', this.#click); }
  attributeChangedCallback() { if (this.isConnected) this.#render(); }
  #click = (e) => {
    const add = e.target.closest('[data-add]');
    this.dispatchEvent(new CustomEvent(add ? 'add' : 'open', { bubbles: true, detail: { meal: this.getAttribute('meal') } }));
  };
  #render() {
    const name = this.getAttribute('name') || '';
    const kcal = Number(this.getAttribute('kcal')) || 0;
    this.className = 'card meal-card';
    this.setAttribute('role', 'group');
    this.innerHTML = `<span class="name">${esc(name)}</span>
      <span class="kcal num">${fmt.int(kcal)} <span class="small muted">kcal</span></span>
      <button class="add" data-add aria-label="Dodaj produkt do: ${esc(name)}">+</button>`;
  }
}
customElements.define('msj-meal-card', MsjMealCard);
