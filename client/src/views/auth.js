// Logowanie, rejestracja, reset hasła (§13).
import { html, el, $, pwToggle, raw } from '../lib/dom.js';
import { logoMark } from '../ui/logo.js';
import { api, ApiError } from '../api.js';
import { store } from '../store.js';
import { go } from '../router.js';
import { APP_NAME } from '../config.js';

const logo = html`<div class="logo">${raw(logoMark(84))}<span>MSJ <b>Fit</b></span></div>`;

function fieldError(root, fields = {}) {
  root.querySelectorAll('.field').forEach((f) => {
    const input = f.querySelector('input');
    const msg = fields[input?.name];
    f.querySelector('.field-error').textContent = msg || '';
    input?.setAttribute('aria-invalid', msg ? 'true' : 'false');
  });
}

async function afterAuth(resp) {
  store.setMe(await api.get('/me'));
  go(store.user.onboardingStep >= 7 ? '/' : '/onboarding', { replace: true });
  return resp;
}

function bindForm(root, submit) {
  const form = $('form', root);
  const err = $('.form-error', root);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('button[type=submit]', form);
    err.textContent = '';
    fieldError(root);
    btn.disabled = true;
    try {
      await submit(Object.fromEntries(new FormData(form)));
    } catch (ex) {
      if (ex instanceof ApiError) {
        err.textContent = ex.fields && Object.keys(ex.fields).length ? '' : ex.code === 'OFFLINE' ? 'Brak połączenia z serwerem.' : ex.message;
        fieldError(root, ex.fields);
      } else { err.textContent = 'Coś poszło nie tak. Spróbuj ponownie.'; console.error(ex); }
    } finally { btn.disabled = false; }
  });
}

const input = (name, label, type = 'text', extra = '') => html`<div class="field"><label for="f-${name}">${label}</label>
  ${type === 'password' ? html`<div class="pw-wrap"><input class="input" id="f-${name}" name="${name}" type="password" ${extra} required>${pwToggle}</div>` : html`<input class="input" id="f-${name}" name="${name}" type="${type}" ${extra} required>`}<div class="field-error" role="alert"></div></div>`;

export function login() {
  const root = el(html`<div class="page auth-card">${logo}
    <p class="muted center">Zaloguj się, aby kontynuować</p>
    <form class="card stack" novalidate>
      ${input('email', 'E-mail', 'email', 'autocomplete="email" inputmode="email"')}
      ${input('password', 'Hasło', 'password', 'autocomplete="current-password"')}
      <div class="form-error" role="alert"></div>
      <button class="btn primary block" type="submit">Zaloguj się</button>
      <a href="/forgot" class="center small">Nie pamiętasz hasła?</a>
    </form>
    <p class="center">Nie masz konta? <a href="/register">Zarejestruj się</a></p>
    <p class="disclaimer">${APP_NAME} • <a href="/privacy">Polityka prywatności</a></p></div>`);
  bindForm(root, async (v) => afterAuth(await api.post('/auth/login', v)));
  return root;
}

export function register() {
  const root = el(html`<div class="page auth-card">${logo}
    <p class="muted center">Załóż konto — to zajmie mniej niż 2 minuty</p>
    <form class="card stack" novalidate>
      ${input('displayName', 'Imię', 'text', 'autocomplete="given-name" maxlength="50"')}
      ${input('email', 'E-mail', 'email', 'autocomplete="email" inputmode="email"')}
      ${input('password', 'Hasło (min. 10 znaków)', 'password', 'autocomplete="new-password" minlength="10"')}
      <div class="form-error" role="alert"></div>
      <button class="btn primary block" type="submit">Utwórz konto</button>
    </form>
    <p class="center">Masz już konto? <a href="/login">Zaloguj się</a></p>
    <p class="disclaimer">Aplikacja jest przeznaczona dla osób pełnoletnich (18+).</p></div>`);
  bindForm(root, async (v) => afterAuth(await api.post('/auth/register', v)));
  return root;
}

export function forgot() {
  const root = el(html`<div class="page auth-card">${logo}
    <form class="card stack" novalidate>
      <p>Podaj e-mail — wyślemy link do ustawienia nowego hasła.</p>
      ${input('email', 'E-mail', 'email', 'autocomplete="email"')}
      <div class="form-error" role="alert"></div>
      <button class="btn primary block" type="submit">Wyślij link</button>
    </form>
    <p class="center"><a href="/login">Wróć do logowania</a></p></div>`);
  bindForm(root, async (v) => {
    await api.post('/auth/forgot-password', v);
    $('form', root).innerHTML = '<p class="notice">Jeśli konto istnieje, wysłaliśmy wiadomość z linkiem. Sprawdź skrzynkę.</p>';
  });
  return root;
}

export function reset(ctx) {
  const token = ctx.query.token || '';
  const root = el(html`<div class="page auth-card">${logo}
    <form class="card stack" novalidate>
      <p>Ustaw nowe hasło.</p>
      ${input('password', 'Nowe hasło (min. 10 znaków)', 'password', 'autocomplete="new-password" minlength="10"')}
      <div class="form-error" role="alert"></div>
      <button class="btn primary block" type="submit">Zapisz hasło</button>
    </form></div>`);
  bindForm(root, async (v) => {
    await api.post('/auth/reset-password', { token, password: v.password });
    $('form', root).innerHTML = '<p class="notice">Hasło zmienione. <a href="/login">Zaloguj się</a></p>';
  });
  return root;
}

export default function view(ctx) {
  const map = { '/login': login, '/register': register, '/forgot': forgot, '/reset': reset };
  return map[ctx.path](ctx);
}
