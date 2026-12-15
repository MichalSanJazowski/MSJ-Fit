// Cienki wrapper na IndexedDB: cache odpowiedzi API (offline) + kolejka zmian do synchronizacji (§12).
const DB_NAME = 'msjfit';
const VERSION = 1;
let dbPromise;

function open() {
  dbPromise ||= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore('cache', { keyPath: 'key' });
      db.createObjectStore('queue', { keyPath: 'seq', autoIncrement: true });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function run(store, mode, fn) {
  try {
    const db = await open();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const result = fn(tx.objectStore(store));
      tx.oncomplete = () => resolve(result?.result ?? result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } catch (err) {
    // IndexedDB może być niedostępne (tryb prywatny) — aplikacja działa dalej, tylko bez offline.
    console.warn('[idb]', err?.message || err);
    return undefined;
  }
}

export const idb = {
  get: (store, key) => run(store, 'readonly', (s) => s.get(key)),
  put: (store, value) => run(store, 'readwrite', (s) => s.put(value)),
  del: (store, key) => run(store, 'readwrite', (s) => s.delete(key)),
  all: async (store) => (await run(store, 'readonly', (s) => s.getAll())) || [],
  keys: async (store) => (await run(store, 'readonly', (s) => s.getAllKeys())) || [],
  clear: (store) => run(store, 'readwrite', (s) => s.clear()),
};
