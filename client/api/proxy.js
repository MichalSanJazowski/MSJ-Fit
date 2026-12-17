// Przekaźnik /api/* → backend (Vercel Function, wywoływana rewrite'em z client/vercel.json — katalog [...path] nie łapał ścieżek wielosegmentowych; odpowiednik client/functions/api/[[path]].js z Cloudflare Pages).
// Przeglądarka widzi frontend i API pod jednym adresem (ciasteczko sesji działa na iOS/Safari), a backend dostaje X-Proxy-Secret.
// Zmienne środowiskowe projektu: API_ORIGIN (np. https://msj-fit-api.onrender.com), PROXY_SECRET (to samo co na backendzie).
export const config = { runtime: 'nodejs' };

const DROP_REQUEST = new Set(['host', 'connection', 'content-length', 'x-vercel-id', 'x-vercel-forwarded-for', 'x-vercel-deployment-url']);
const DROP_RESPONSE = new Set(['content-encoding', 'content-length', 'transfer-encoding', 'connection']);

async function proxy(request) {
  const origin = (process.env.API_ORIGIN || '').replace(/\/+$/, '');
  if (!origin) return new Response('API_ORIGIN nie jest ustawiony', { status: 500 });
  const url = new URL(request.url);
  const headers = new Headers();
  request.headers.forEach((v, k) => { if (!DROP_REQUEST.has(k)) headers.set(k, v); });
  const ip = request.headers.get('x-real-ip') || (request.headers.get('x-forwarded-for') || '').split(',')[0].trim();
  headers.set('X-Forwarded-Host', url.host);
  headers.set('X-Forwarded-For', ip);
  headers.set('X-Proxy-Secret', process.env.PROXY_SECRET || '');
  const init = { method: request.method, headers, redirect: 'manual' };
  if (!['GET', 'HEAD'].includes(request.method)) { init.body = request.body; init.duplex = 'half'; }
  let upstream;
  try { upstream = await fetch(origin + url.pathname + url.search, init); } catch { return new Response('Brak połączenia z serwerem', { status: 502 }); }
  const out = new Headers();
  upstream.headers.forEach((v, k) => { if (k !== 'set-cookie' && !DROP_RESPONSE.has(k)) out.set(k, v); });
  for (const c of upstream.headers.getSetCookie?.() || []) out.append('set-cookie', c);
  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: out });
}

export { proxy as GET, proxy as POST, proxy as PUT, proxy as PATCH, proxy as DELETE, proxy as HEAD, proxy as OPTIONS };
