// Prosty router na History API. Widoki ładowane leniwie (dynamic import) — mały start aplikacji.
const compile = (pattern) => {
  const keys = [];
  const re = new RegExp(`^${pattern.replace(/\/:(\w+)/g, (_, k) => { keys.push(k); return '/([^/]+)'; })}/?$`);
  return { re, keys };
};

class Router extends EventTarget {
  routes = [];
  current = null;
  #token = 0;
  #destroy = null;
  #guard = null;
  #outlet = null;

  init({ routes, outlet, guard }) {
    this.routes = routes.map((r) => ({ ...r, ...compile(r.path) }));
    this.#outlet = outlet;
    this.#guard = guard;
    window.addEventListener('popstate', () => this.#resolve());
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest?.('a[href]');
      if (!a || a.target || a.hasAttribute('download') || a.origin !== location.origin) return;
      e.preventDefault();
      this.navigate(a.pathname + a.search);
    });
    return this.#resolve();
  }

  navigate(to, { replace = false } = {}) {
    if (to === location.pathname + location.search && !replace) return this.#resolve();
    history[replace ? 'replaceState' : 'pushState']({}, '', to);
    return this.#resolve();
  }

  match(pathname) {
    for (const r of this.routes) {
      const m = r.re.exec(pathname);
      if (m) return { route: r, params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) };
    }
    return null;
  }

  async #resolve() {
    const token = ++this.#token;
    const url = new URL(location.href);
    const hit = this.match(url.pathname);
    if (!hit) return this.navigate('/', { replace: true });
    const ctx = { path: url.pathname, query: Object.fromEntries(url.searchParams), params: hit.params, route: hit.route, navigate: (t, o) => this.navigate(t, o) };

    const redirect = await this.#guard?.(ctx);
    if (token !== this.#token) return;
    if (redirect && redirect !== url.pathname) return this.navigate(redirect, { replace: true });

    this.current = ctx;
    this.dispatchEvent(new CustomEvent('route', { detail: ctx }));
    try {
      const mod = await hit.route.load();
      const view = await mod.default(ctx);
      if (token !== this.#token) { view?.destroy?.(); return; }
      this.#destroy?.();
      const node = view instanceof Node ? view : view.el;
      this.#destroy = view instanceof Node ? null : view.destroy;
      this.#outlet.replaceChildren(node);
      this.#outlet.scrollTop = 0;
      window.scrollTo(0, 0);
      this.dispatchEvent(new CustomEvent('rendered', { detail: ctx }));
    } catch (err) {
      if (token !== this.#token) return;
      console.error('[router]', err);
      this.dispatchEvent(new CustomEvent('error', { detail: err }));
    }
  }
}

export const router = new Router();
export const go = (to, opts) => router.navigate(to, opts);
