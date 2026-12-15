// Prosty stan aplikacji + zdarzenia (EventTarget). Bez frameworka.
import { normalizeMealConfig } from '@shared/nutrition-calc.js';
import { setTimeZone, todayStr } from './lib/dates.js';

class Store extends EventTarget {
  me = null;            // { user, profile, goal, plan, currentWeightKg, progress, reached }
  selectedDate = todayStr();

  get user() { return this.me?.user ?? null; }
  get profile() { return this.me?.profile ?? null; }
  get goal() { return this.me?.goal ?? null; }
  get meals() { return normalizeMealConfig(this.profile?.mealConfig); }
  get musicVisible() { return Boolean(this.profile?.musicGenre); }

  setMe(me) {
    this.me = me;
    if (me?.profile?.timezone) setTimeZone(me.profile.timezone);
    this.emit('me');
  }
  patchMe(partial) { this.setMe({ ...this.me, ...partial }); }

  setDate(d) {
    if (d === this.selectedDate) return;
    this.selectedDate = d;
    this.emit('date');
  }

  emit(name, detail) { this.dispatchEvent(new CustomEvent(name, { detail })); }
  on(name, fn) {
    this.addEventListener(name, fn);
    return () => this.removeEventListener(name, fn);
  }
}

export const store = new Store();

// Aplikacja bywa otwarta przez noc: po północy „Dziś” ma znaczyć nowy dzień (jeśli użytkownik nie przeglądał innej daty).
let lastToday = todayStr();
const rollover = () => {
  const t = todayStr();
  if (t === lastToday) return;
  const wasToday = store.selectedDate === lastToday;
  lastToday = t;
  if (wasToday) store.setDate(t);
};
document.addEventListener('visibilitychange', () => { if (!document.hidden) rollover(); });
setInterval(rollover, 60_000);
