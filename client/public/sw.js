// Service Worker MSJ Fit (SPEC §12).
//  • app shell (HTML/CSS/JS/ikony/avatary/WASM): cache first (zasoby z hashem w nazwie, więc bezpieczne),
//  • nawigacje: network first z fallbackiem do zapisanego index.html — aplikacja otwiera się offline,
//  • /api/*: NIE przechwytujemy — fallback offline dla dziennika i celów jest w IndexedDB (osobno dla każdego użytkownika
//    i czyszczony przy wylogowaniu, więc dane nie mieszają się między kontami na wspólnym urządzeniu),
//  • strumienie audio i zasoby zewnętrzne: NIE cache'ujemy.
const VERSION = 'v2';
const SHELL = `msj-shell-${VERSION}`;
const RUNTIME = `msj-runtime-${VERSION}`;
const PRECACHE = ['/', '/manifest.webmanifest', '/icons/icon.svg', '/icons/icon-192.png', '/icons/apple-touch-icon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (![SHELL, RUNTIME].includes(key)) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;            // muzyka, zdjęcia OFF — bez cache
  if (url.pathname.startsWith('/api/')) return;               // dane: sieć (+ IndexedDB w aplikacji)
  if (req.headers.has('range')) return;                       // strumienie / media

  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok) (await caches.open(SHELL)).put('/', res.clone());
        return res;
      } catch {
        return (await caches.match('/')) || Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(req);
    if (cached) return cached;
    const res = await fetch(req);
    if (res.ok && res.type === 'basic') (await caches.open(RUNTIME)).put(req, res.clone());
    return res;
  })());
});
