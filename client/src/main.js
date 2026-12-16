// Start aplikacji: motyw, powłoka (pasek górny, nawigacja), router z ochroną tras, synchronizacja offline, Service Worker.
import '@fontsource-variable/fraunces/opsz.css';
import '@fontsource-variable/figtree/wght.css';
import './styles/tokens.css';
import './styles/themes.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/motion.css';
import './styles/craft.css';
import { html, icon, raw, $, toast, el, initPasswordToggles } from './lib/dom.js';
import { initTheme, applyProfileAppearance } from './lib/theme.js';
import { openAppearance } from './ui/theme-picker.js';
import { logoMark } from './ui/logo.js';
import { api, apiEvents, pruneCache, ApiError } from './api.js';
import { idb } from './db/idb.js';
import { store } from './store.js';
import { router, go } from './router.js';
import { startSync, offlineEvents, pendingCount } from './offline.js';
import { openAddMenu } from './ui/add-menu.js';
import './components/msj-player.js';

initTheme();

// ——— Trasy ———
const routes = [
  { path: '/login', load: () => import('./views/auth.js'), access: 'guest', bare: true, title: 'Logowanie' },
  { path: '/register', load: () => import('./views/auth.js'), access: 'guest', bare: true, title: 'Rejestracja' },
  { path: '/forgot', load: () => import('./views/auth.js'), access: 'guest', bare: true, title: 'Reset hasła' },
  { path: '/reset', load: () => import('./views/auth.js'), access: 'any', bare: true, title: 'Nowe hasło' },
  { path: '/privacy', load: () => import('./views/legal.js'), access: 'any', bare: 'guest-only', title: 'Polityka prywatności' },
  { path: '/about', load: () => import('./views/legal.js'), access: 'any', bare: 'guest-only', title: 'O aplikacji' },
  { path: '/onboarding', load: () => import('./views/onboarding.js'), access: 'auth', bare: true, title: 'Onboarding' },
  { path: '/', load: () => import('./views/home.js'), access: 'app', nav: '/', wide: true, title: 'Start' },
  { path: '/diary', load: () => import('./views/diary.js'), access: 'app', nav: '/diary', title: 'Dziennik' },
  { path: '/add', load: () => import('./views/add-food.js'), access: 'app', nav: '/diary', title: 'Dodaj produkt' },
  { path: '/scan', load: () => import('./views/scan.js'), access: 'app', bare: true, title: 'Skaner' },
  { path: '/plans', load: () => import('./views/plans.js'), access: 'app', nav: '/plans', title: 'Plany' },
  { path: '/stats', load: () => import('./views/stats.js'), access: 'app', nav: '/stats', title: 'Statystyki' },
  { path: '/goals', load: () => import('./views/goals.js'), access: 'app', nav: '/goals', title: 'Cele' },
  { path: '/profile', load: () => import('./views/profile.js'), access: 'app', nav: '/profile', title: 'Profil' },
];

// ——— Powłoka ———
const NAV = [['/', 'Start', 'home'], ['/diary', 'Dziennik', 'book'], ['/plans', 'Plany', 'dumbbell'], null, ['/stats', 'Statystyki', 'chart'], ['/goals', 'Cele', 'target'], ['/profile', 'Profil', 'user']];
const app = $('#app');
app.innerHTML = html`
  <header class="topbar"><msj-player hidden></msj-player><span class="brand">${raw(logoMark(28))}<span>MSJ <b>Fit</b></span></span><span class="spacer"></span>
    <button class="icon-btn" data-open-appearance aria-label="Wygląd i motyw">${icon('palette')}</button>
    <a class="icon-btn" href="/profile" aria-label="Profil i ustawienia">${icon('user')}</a></header>
  <aside class="sidenav" aria-label="Menu główne"><div class="brand">${raw(logoMark(28))}<span>MSJ <b>Fit</b></span></div>
    <button class="navlink sidenav-add" data-open-add-menu>${icon('plus', 20)} Dodaj</button>
    ${NAV.filter((n) => n && n[0] !== '/profile').map(([href, label, ic]) => html`<a href="${href}" data-nav="${href}">${icon(ic)} ${label}</a>`)}
    <span class="spacer"></span><button class="navlink" data-open-appearance>${icon('palette')} Wygląd</button><a href="/profile" data-nav="/profile">${icon('user')} Profil</a></aside>
  <main class="view" id="view" tabindex="-1"></main>
  <nav class="tabbar" aria-label="Nawigacja">${NAV.map((n) => (n ? html`<a class="tab" href="${n[0]}" data-nav="${n[0]}">${icon(n[2])}<span>${n[1]}</span></a>`
    : html`<button class="tab-add" data-open-add-menu aria-label="Dodaj wpis">${icon('plus', 28)}</button>`))}</nav>
  <div id="banners"></div>`.toString();

const view = $('#view');
initPasswordToggles();
app.addEventListener('click', (e) => {
  if (e.target.closest("[data-open-add-menu]")) openAddMenu();
  if (e.target.closest("[data-open-appearance]")) openAppearance();
});

function setActiveNav(path) {
  const route = router.match(path)?.route;
  document.querySelectorAll('[data-nav]').forEach((a) => {
    if (a.dataset.nav === route?.nav) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

// ——— Banery: wolny serwer / offline ———
const banners = $('#banners');
function banner(id, content, cls = '') {
  let b = $(`#b-${id}`, banners);
  if (!content) { b?.remove(); return; }
  if (!b) { b = el('', 'div', `banner ${cls}`); b.id = `b-${id}`; b.setAttribute('role', 'status'); banners.append(b); }
  b.innerHTML = content;
}
apiEvents.addEventListener('slow', () => banner('slow', '<span class="spinner"></span> Łączę z serwerem… (pierwsze uruchomienie może potrwać chwilę)'));
apiEvents.addEventListener('fast', () => banner('slow', ''));
apiEvents.addEventListener('unauthorized', () => { if (store.me) { store.setMe(null); go('/login', { replace: true }); } });
async function offlineBanner() {
  const n = await pendingCount();
  banner('offline', navigator.onLine ? (n ? `⏳ Oczekuje na synchronizację: ${n}` : '') : `📴 Tryb offline${n ? ` — oczekuje: ${n}` : ' — dane z pamięci urządzenia'}`, 'warn');
}
window.addEventListener('online', offlineBanner);
window.addEventListener('offline', offlineBanner);
offlineEvents.addEventListener('queue', offlineBanner);
offlineEvents.addEventListener('synced', (e) => { toast(`Zsynchronizowano zmiany: ${e.detail.ok}`, 'ok'); offlineBanner(); });

// ——— Sesja ———
async function loadMe() {
  try {
    const me = await api.get('/me');
    idb.put('cache', { key: 'last-me', value: me });
    store.setMe(me);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) { store.setMe(null); return; }
    if (err.code === 'OFFLINE') {
      const last = (await idb.get('cache', 'last-me'))?.value;
      if (last) { store.setMe(last); return; }
    }
    if (err.status === 409 || err.code === 'ONBOARDING_REQUIRED') return;
    throw err;
  }
}

const done = () => store.me?.user?.onboardingStep >= 7 && store.me?.profile;
async function guard(ctx) {
  if (store.me === null && !guard.booted) { guard.booted = true; await loadMe(); }
  const a = ctx.route.access;
  const loggedIn = Boolean(store.user);
  if (!loggedIn) return a === 'guest' || a === 'any' ? null : '/login';
  if (a === 'guest') return done() ? '/' : '/onboarding';
  if (!done() && ctx.path !== '/onboarding' && !['/privacy', '/about'].includes(ctx.path)) return '/onboarding';
  if (done() && ctx.path === '/onboarding') return '/';
  return null;
}

router.addEventListener('route', (e) => {
  const { route, path } = e.detail;
  const bare = route.bare === true || (route.bare === 'guest-only' && !store.user);
  document.body.classList.toggle('bare', bare);
  view.classList.toggle('wide', Boolean(route.wide));
  document.title = `${route.title} • MSJ Fit`;
  setActiveNav(path);
});
router.addEventListener('rendered', () => view.focus({ preventScroll: true }));
router.addEventListener('error', (e) => {
  view.innerHTML = html`<div class="page"><div class="card center stack"><h2>Nie udało się wczytać ekranu</h2><p class="muted">${e.detail?.message || ''}</p>
    <button class="btn primary" onclick="location.reload()">Spróbuj ponownie</button></div></div>`.toString();
});

store.on('me', () => {
  applyProfileAppearance(store.profile);
  const hasApp = Boolean(done());
  $('.topbar').hidden = !hasApp;
});

// ——— Start ———
async function start() {
  // Service Worker tylko w produkcji; w dev wyrejestrowujemy stare, żeby nie cache'ować plików Vite.
  if ('serviceWorker' in navigator) {
    if (import.meta.env.PROD) navigator.serviceWorker.register('/sw.js').catch((err) => console.warn('[sw]', err));
    else navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister()));
  }
  await router.init({ routes, outlet: view, guard });
  offlineBanner();
  if (store.user) { pruneCache(); startSync(); }
  store.on('me', () => { if (store.user && !start.synced) { start.synced = true; startSync(); pruneCache(); } });
}
start();
