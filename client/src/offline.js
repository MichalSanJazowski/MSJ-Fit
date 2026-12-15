// Dziennik z obsługą offline: zmiany trafiają do kolejki w IndexedDB i są wysyłane po powrocie sieci (§12).
// Nie polegamy na Background Sync (nie działa na iOS) — kolejka płynie przy zdarzeniu `online` i przy starcie.
import { api, cacheRead, cacheWrite } from './api.js';
import { idb } from './db/idb.js';
import { sumNutrients } from '@shared/nutrition-calc.js';

export const offlineEvents = new EventTarget();
const dayPath = (date) => `/diary?date=${date}`;

async function patchCachedDay(date, fn) {
  const day = await cacheRead(dayPath(date));
  if (!day) return;
  fn(day);
  day.totals = sumNutrients(day.entries);
  day.byMeal = {};
  for (const e of day.entries) (day.byMeal[e.meal] ||= []).push(e);
  for (const [k, list] of Object.entries(day.byMeal)) day.byMeal[k] = { ...sumNutrients(list), count: list.length };
  await cacheWrite(dayPath(date), day);
}

export const pendingCount = async () => (await idb.keys('queue')).length;

async function enqueue(op) {
  await idb.put('queue', op);
  offlineEvents.dispatchEvent(new Event('queue'));
}

const isTemp = (id) => typeof id === 'string' && id.startsWith('tmp:');

/** Dodaje wpis. `snapshot` = pola wpisu do podglądu offline (name, brand, amountG, kcal, proteinG…). */
export async function addEntry(body, snapshot) {
  const clientId = body.clientId || crypto.randomUUID();
  const payload = { ...body, clientId };
  try {
    const r = await api.post('/diary', payload);
    return { entry: r.entry, queued: false };
  } catch (err) {
    if (err.code !== 'OFFLINE') throw err;
    await enqueue({ op: 'add', ...payload });
    const entry = { id: `tmp:${clientId}`, entryDate: body.entryDate, meal: body.meal, productId: body.productId ?? null,
      amountG: body.amountG ?? null, ...snapshot, pending: true };
    await patchCachedDay(body.entryDate, (d) => d.entries.push(entry));
    return { entry, queued: true };
  }
}

export async function deleteEntry(entry) {
  if (isTemp(entry.id)) {
    const cid = entry.id.slice(4);
    for (const q of await idb.all('queue')) if (q.clientId === cid) await idb.del('queue', q.seq);
    await patchCachedDay(entry.entryDate, (d) => { d.entries = d.entries.filter((e) => e.id !== entry.id); });
    offlineEvents.dispatchEvent(new Event('queue'));
    return { queued: true };
  }
  try {
    await api.del(`/diary/${entry.id}`);
    return { queued: false };
  } catch (err) {
    if (err.code !== 'OFFLINE') throw err;
    await enqueue({ op: 'delete', id: entry.id });
    await patchCachedDay(entry.entryDate, (d) => { d.entries = d.entries.filter((e) => e.id !== entry.id); });
    return { queued: true };
  }
}

/** Zmiana gramatury / posiłku. `scaled` = nowe wartości wpisu do podglądu offline. */
export async function updateEntry(entry, patch, scaled = {}) {
  if (isTemp(entry.id)) {
    const cid = entry.id.slice(4);
    for (const q of await idb.all('queue')) {
      if (q.clientId === cid) { Object.assign(q, patch); await idb.put('queue', q); }
    }
  } else {
    try {
      const r = await api.patch(`/diary/${entry.id}`, patch);
      return { entry: r.entry, queued: false };
    } catch (err) {
      if (err.code !== 'OFFLINE') throw err;
      await enqueue({ op: 'update', id: entry.id, ...patch });
    }
  }
  await patchCachedDay(entry.entryDate, (d) => {
    const e = d.entries.find((x) => x.id === entry.id);
    if (e) Object.assign(e, patch, scaled, { pending: true });
  });
  return { queued: true };
}

let flushing = false;
/** Wysyła kolejkę. Zwraca liczbę zsynchronizowanych operacji. */
export async function flushQueue() {
  if (flushing) return 0;
  flushing = true;
  try {
    const items = (await idb.all('queue')).sort((a, b) => a.seq - b.seq);
    if (!items.length) return 0;
    const ops = items.map(({ seq, ...op }) => op); // eslint-disable-line no-unused-vars
    let results;
    try {
      ({ results } = await api.post('/diary/sync', { ops }));
    } catch (err) {
      if (err.code === 'OFFLINE' || err.status === 401) return 0;
      throw err;
    }
    let ok = 0;
    for (let i = 0; i < items.length; i++) {
      // Operacje odrzucone przez serwer (walidacja) nie mają sensu przy ponowieniu — usuwamy je z kolejki.
      await idb.del('queue', items[i].seq);
      if (results[i]?.ok) ok++;
    }
    offlineEvents.dispatchEvent(new Event('queue'));
    if (ok) offlineEvents.dispatchEvent(new CustomEvent('synced', { detail: { ok, total: items.length } }));
    return ok;
  } finally {
    flushing = false;
  }
}

export function startSync() {
  window.addEventListener('online', () => flushQueue());
  return flushQueue();
}
