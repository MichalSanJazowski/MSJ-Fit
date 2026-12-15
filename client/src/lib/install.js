// Instalacja PWA: Android przez `beforeinstallprompt`, iOS — instrukcja „Udostępnij → Do ekranu początkowego” (§12).
import { html, el } from './dom.js';

let deferred = null;
const target = new EventTarget();
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; target.dispatchEvent(new Event('change')); });
window.addEventListener('appinstalled', () => { deferred = null; target.dispatchEvent(new Event('change')); });

export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const onInstallChange = (fn) => { target.addEventListener('change', fn); return () => target.removeEventListener('change', fn); };

export async function promptInstall() {
  if (!deferred) return false;
  deferred.prompt();
  const { outcome } = await deferred.userChoice;
  deferred = null;
  return outcome === 'accepted';
}

/** Baner „Zainstaluj aplikację” albo null, gdy zainstalowana / odrzucona / niedostępna. */
export function installBanner({ force = false } = {}) {
  if (isStandalone()) return null;
  if (!force && localStorage.getItem('msj.install.dismissed')) return null;
  const ios = isIos();
  if (!ios && !deferred && !force) return null;
  const root = el(html`<div class="card install"><span style="font-size:1.6rem">📲</span>
    <div class="grow">${ios ? html`<b>Zainstaluj MSJ Fit</b><br><span class="muted small">Dotknij „Udostępnij” (kwadrat ze strzałką) → „Do ekranu początkowego”.</span>`
      : html`<b>Zainstaluj aplikację</b><br><span class="muted small">Szybszy dostęp z ekranu głównego, działa też offline.</span>`}</div>
    ${ios ? '' : html`<button class="btn primary small" data-install>Zainstaluj</button>`}
    <button class="icon-btn sm" data-dismiss aria-label="Ukryj">✕</button></div>`);
  root.addEventListener('click', async (e) => {
    if (e.target.closest('[data-install]') && (await promptInstall())) root.remove();
    if (e.target.closest('[data-dismiss]')) { localStorage.setItem('msj.install.dismissed', '1'); root.remove(); }
  });
  return root;
}
