import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestEnv, ONBOARDING } from './helpers.js';

let env;
let garmin;
let routes;
before(async () => {
  env = await startTestEnv({ port: 54330 });
  garmin = await import('../../server/services/garmin.js');
  routes = await import('../../server/routes/activities.js');
});
after(async () => { garmin._setFetch(null); await env.stop(); });

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' }).format(new Date());

async function onboarded() {
  const c = env.client();
  const r = await c.post('/api/auth/register', { email: `a${Math.random().toString(36).slice(2)}@test.pl`, password: 'bardzo-tajne-haslo', displayName: 'Tester' });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal((await c.put('/api/onboarding', ONBOARDING)).status, 200);
  return c;
}

test('aktywność ręczna: dodanie z szacowaniem kcal, edycja, usunięcie, walidacja', async () => {
  const c = await onboarded();
  const bad = await c.post('/api/activities', { date: today(), type: 'running', durationMin: 0 });
  assert.equal(bad.status, 400);
  const r = await c.post('/api/activities', { date: today(), type: 'running', name: 'Bieg poranny', durationMin: 30, distanceKm: 5 });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  // MET 9.8 × 85 kg × 0,5 h = 416,5 → 417 kcal
  assert.equal(Math.round(r.body.activity.caloriesKcal), 417);
  assert.equal(r.body.activity.distanceKm, 5);
  const upd = await c.patch(`/api/activities/${r.body.activity.id}`, { caloriesKcal: 350 });
  assert.equal(upd.status, 200);
  assert.equal(upd.body.activity.caloriesKcal, 350);
  assert.equal((await c.get(`/api/activities?from=${today()}`)).body.activities.length, 1);
  assert.equal((await c.del(`/api/activities/${r.body.activity.id}`)).status, 200);
  assert.equal((await c.get('/api/activities')).body.activities.length, 0);
});

test('kroki ręcznie + panel przeglądowy (overview) agreguje dni', async () => {
  const c = await onboarded();
  await c.put(`/api/activity/daily/${today()}`, { steps: 8123 });
  await c.post('/api/activities', { date: today(), type: 'cycling', durationMin: 60, caloriesKcal: 500 });
  const o = (await c.get('/api/activity/overview?days=7')).body;
  assert.equal(o.days.length, 7);
  assert.equal(o.today.steps, 8123);
  assert.equal(o.today.activeKcal, 500);
  assert.equal(o.today.minutes, 60);
  assert.equal(o.stepGoal, 10000);
  assert.equal(o.garmin.connected, false);
  assert.equal(o.recent.length, 1);
});

test('izolacja użytkowników: cudza aktywność nie jest widoczna ani edytowalna', async () => {
  const a = await onboarded();
  const b = await onboarded();
  const r = await a.post('/api/activities', { date: today(), type: 'yoga', durationMin: 20 });
  assert.equal((await b.get('/api/activities')).body.activities.length, 0);
  assert.equal((await b.del(`/api/activities/${r.body.activity.id}`)).status, 404);
  assert.equal((await b.patch(`/api/activities/${r.body.activity.id}`, { durationMin: 5 })).status, 404);
});

// ---- Garmin (z podmienionym fetch — bez internetu) ----
const jwt = (exp) => `h.${Buffer.from(JSON.stringify({ exp })).toString('base64url')}.s`;
function fakeGarmin({ activities, dailies, goodKey = 'GOOD-KEY-1234567890' } = {}) {
  const calls = [];
  const f = async (url, opts) => {
    const u = new URL(url);
    calls.push({ path: u.pathname, auth: opts.headers.Authorization, query: u.search });
    const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
    if (u.pathname.endsWith('/personal-api-key/token')) {
      return opts.headers.Authorization === `ApiKey ${goodKey}` ? new Response(jwt(Math.floor(Date.now() / 1000) + 86400)) : new Response('no', { status: 401 });
    }
    if (!opts.headers.Authorization?.startsWith('Bearer h.')) return new Response('no', { status: 401 });
    if (u.pathname === '/activitylist-service/activities/search/activities') return json(activities ?? []);
    if (u.pathname === '/usersummary-service/v2/dailysummaries') return json(dailies ?? []);
    return json({}, 404);
  };
  return { f, calls };
}

const sampleActs = () => [
  { activityId: 111, activityName: 'Poranny bieg', startTimeLocal: `${today()} 07:10:00`, startTimeGMT: `${today()} 06:10:00`,
    activityType: { typeKey: 'trail_running' }, duration: 1800.5, distance: 5200.4, calories: 410, averageHR: 148, maxHR: 171 },
  { activityId: 112, activityName: 'Siła', startTimeLocal: `${today()} 18:00:00`, activityType: { typeKey: 'strength_training' }, duration: 3600, calories: 300 },
];

test('Garmin: zły klucz jest odrzucany, dobry zapisany szyfrowany, sync idempotentny, wpisy ręczne nie są nadpisywane', async () => {
  const c = await onboarded();
  const { f, calls } = fakeGarmin({
    activities: sampleActs(),
    dailies: { dailySummaries: [{ calendarDate: today(), totalSteps: 12345, activeKilocalories: 640, restingHeartRate: 52 }] },
  });
  garmin._setFetch(f);

  const bad = await c.put('/api/integrations/garmin', { apiKey: 'ZLY-KLUCZ-0123456789' });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error.code, 'GARMIN_KEY_REJECTED');

  const KEY = 'GOOD-KEY-1234567890';
  const ok = await c.put('/api/integrations/garmin', { apiKey: KEY });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.connected, true);
  assert.ok(!JSON.stringify(ok.body).includes(KEY), 'API nie może zwracać klucza');
  const { rows } = await env.pool.query('SELECT api_key_enc, token_enc FROM garmin_connections');
  assert.ok(rows.length && rows.every((r) => !r.api_key_enc.includes(KEY) && r.api_key_enc.startsWith('v1.')), 'klucz musi być zaszyfrowany w bazie');

  const s1 = await c.post('/api/integrations/garmin/sync', { days: 7 });
  assert.equal(s1.status, 200, JSON.stringify(s1.body));
  assert.equal(s1.body.activities, 2);
  assert.equal(s1.body.days, 1);
  assert.ok(calls.some((x) => x.auth?.startsWith('Bearer h.')), 'dane pobierane z tokenem Bearer');
  assert.ok(calls.some((x) => x.path === '/activitylist-service/activities/search/activities' && /startDate=\d{4}-\d{2}-\d{2}/.test(x.query)));

  const list = (await c.get('/api/activities')).body.activities;
  assert.equal(list.length, 2);
  const run = list.find((a) => a.name === 'Poranny bieg');
  assert.equal(run.type, 'running'); // trail_running → running
  assert.equal(run.source, 'garmin');
  assert.equal(run.distanceKm, 5.2);
  assert.equal(run.avgHr, 148);
  assert.equal(list.find((a) => a.name === 'Siła').type, 'strength');
  assert.equal((await c.patch(`/api/activities/${run.id}`, { durationMin: 5 })).status, 403, 'wpisy z Garmina są tylko do odczytu');

  // ponowna synchronizacja (po wymuszeniu) nie dubluje
  routes._resetThrottle();
  await env.pool.query("UPDATE garmin_connections SET last_sync_at = now() - interval '1 hour'");
  const s2 = await c.post('/api/integrations/garmin/sync', { days: 7, force: true });
  assert.equal(s2.body.skipped, false);
  assert.equal((await c.get('/api/activities')).body.activities.length, 2);

  // kolejna próba zaraz po — pominięta (ochrona API)
  assert.equal((await c.post('/api/integrations/garmin/sync', { days: 7, force: true })).body.skipped, true);

  // overview widzi kroki z Garmina; ręczny wpis kroków wygrywa z kolejną synchronizacją
  assert.equal((await c.get('/api/activity/overview')).body.today.steps, 12345);
  await c.put(`/api/activity/daily/${today()}`, { steps: 999 });
  routes._resetThrottle();
  await env.pool.query("UPDATE garmin_connections SET last_sync_at = now() - interval '1 hour'");
  await c.post('/api/integrations/garmin/sync', { days: 7, force: true });
  assert.equal((await c.get('/api/activity/overview')).body.today.steps, 999);

  // rozłączenie (z usunięciem zaimportowanych danych)
  assert.equal((await c.del('/api/integrations/garmin?purge=1')).status, 200);
  assert.equal((await c.get('/api/integrations/garmin')).body.connected, false);
  assert.equal((await c.get('/api/activities')).body.activities.length, 0);
});

test('Garmin: nierozpoznany format odpowiedzi daje czytelny błąd z listą pól', async () => {
  const c = await onboarded();
  const { f } = fakeGarmin({ activities: [{ foo: 1, bar: 2 }], dailies: [] });
  garmin._setFetch(f);
  assert.equal((await c.put('/api/integrations/garmin', { apiKey: 'GOOD-KEY-1234567890' })).status, 200);
  routes._resetThrottle();
  await env.pool.query("UPDATE garmin_connections SET last_sync_at = now() - interval '1 hour'");
  const s = await c.post('/api/integrations/garmin/sync', { days: 3 });
  assert.equal(s.status, 502);
  assert.match(s.body.error.message, /foo, bar/);
});

test('eksport danych zawiera aktywności', async () => {
  const c = await onboarded();
  await c.post('/api/activities', { date: today(), type: 'walking', durationMin: 40 });
  const ex = (await c.get('/api/account/export')).body;
  assert.equal(ex.activities.length, 1);
  assert.ok(Array.isArray(ex.dailyActivity));
  assert.equal(ex.garmin, null);
});
