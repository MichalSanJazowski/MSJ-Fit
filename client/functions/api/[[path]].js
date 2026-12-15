// Przekaźnik /api/* → backend na Renderze (Cloudflare Pages Functions, SPEC §19.1).
// Dzięki temu przeglądarka widzi frontend i API pod jednym adresem (ciasteczko sesji działa na iOS/Safari).
export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const target = env.API_ORIGIN + url.pathname + url.search; // np. https://msj-fit-api.onrender.com
  const headers = new Headers(request.headers);
  headers.set('X-Forwarded-Host', url.host);
  headers.set('X-Forwarded-For', request.headers.get('CF-Connecting-IP') || '');
  headers.set('X-Proxy-Secret', env.PROXY_SECRET);
  const init = { method: request.method, headers, redirect: 'manual' };
  if (!['GET', 'HEAD'].includes(request.method)) init.body = request.body;
  return fetch(target, init);
}
