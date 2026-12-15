import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestEnv, ONBOARDING } from './helpers.js';

let env;
before(async () => { env = await startTestEnv(); });
after(async () => { await env.stop(); });

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' }).format(new Date());

async function newUser(email = `u${Math.random().toString(36).slice(2)}@test.pl`) {
  const c = env.client();
  const r = await c.post('/api/auth/register', { email, password: 'bardzo-tajne-haslo', displayName: 'Tester' });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return c;
}
async function onboarded() {
  const c = await newUser();
  const r = await c.put('/api/onboarding', ONBOARDING);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return c;
}

test('healthz bez logowania, /api wymaga CSRF i logowania', async () => {
  assert.equal((await fetch(`${env.base}/healthz`)).status, 200);
  const noHeader = await fetch(`${env.base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(noHeader.status, 403);
  assert.equal((await env.client().get('/api/me')).status, 401);
});

test('rejestracja, duplikat e-maila, logowanie, wylogowanie', async () => {
  const email = 'dup@test.pl';
  const c = await newUser(email);
  assert.equal((await c.get('/api/me')).status, 200);
  const again = await env.client().post('/api/auth/register', { email, password: 'bardzo-tajne-haslo', displayName: 'X' });
  assert.equal(again.status, 409);
  assert.equal(again.body.error.code, 'EMAIL_TAKEN');
  const short = await env.client().post('/api/auth/register', { email: 'a@b.pl', password: 'krotkie', displayName: 'X' });
  assert.equal(short.status, 400);
  assert.ok(short.body.error.fields.password);

  const c2 = env.client();
  assert.equal((await c2.post('/api/auth/login', { email, password: 'zle-haslo-123' })).status, 401);
  assert.equal((await c2.post('/api/auth/login', { email: email.toUpperCase(), password: 'bardzo-tajne-haslo' })).status, 200);
  assert.equal((await c2.get('/api/me')).status, 200);
  await c2.post('/api/auth/logout');
  assert.equal((await c2.get('/api/me')).status, 401);
});

test('limit prób logowania (5 / 15 min)', async () => {
  const c = await newUser('limit@test.pl');
  const attacker = env.client();
  for (let i = 0; i < 5; i++) {
    assert.equal((await attacker.post('/api/auth/login', { email: 'limit@test.pl', password: 'zle-haslo-1234' })).status, 401);
  }
  assert.equal((await attacker.post('/api/auth/login', { email: 'limit@test.pl', password: 'bardzo-tajne-haslo' })).status, 429);
  assert.equal((await c.get('/api/me')).status, 200);
});

test('onboarding liczy cel zgodnie z §3 i zapisuje profil', async () => {
  const c = await newUser();
  const bad = await c.put('/api/onboarding', { ...ONBOARDING, healthConsent: false });
  assert.equal(bad.status, 400);
  const minor = await c.put('/api/onboarding', { ...ONBOARDING, birthDate: `${new Date().getFullYear() - 10}-01-01` });
  assert.equal(minor.status, 400);

  const ok = await c.put('/api/onboarding', ONBOARDING);
  assert.equal(ok.status, 200);
  const me = (await c.get('/api/me')).body;
  assert.equal(me.user.onboardingStep, 7);
  assert.equal(me.profile.bodyType, 'average');
  assert.equal(me.profile.musicGenre, 'lofi');
  assert.equal(me.goal.goalType, 'lose');
  assert.equal(me.goal.targetWeightKg, 75);
  assert.equal(me.currentWeightKg, 85);
  assert.ok(me.goal.kcalTarget > 1500 && me.goal.kcalTarget < 3500);
  assert.equal(me.goal.proteinG, 136);
});

test('cele: podgląd, zmiana tworzy nowy wiersz, waga przelicza cel', async () => {
  const c = await onboarded();
  const before = (await c.get('/api/goals/current')).body;
  const prev = await c.post('/api/goals/preview', { goalType: 'lose', targetWeightKg: 70, paceKgWeek: 0.75 });
  assert.equal(prev.status, 200);
  assert.ok(prev.body.plan.kcalTarget < before.goal.kcalTarget);
  assert.equal((await c.get('/api/goals/current')).body.goal.kcalTarget, before.goal.kcalTarget, 'podgląd nie zapisuje');

  assert.equal((await c.post('/api/goals', { goalType: 'lose', targetWeightKg: 90, paceKgWeek: 0.5 })).status, 400);
  assert.equal((await c.post('/api/goals', { goalType: 'gain', targetWeightKg: 95, paceKgWeek: 1.0 })).status, 400);
  const saved = await c.post('/api/goals', { goalType: 'lose', targetWeightKg: 70, paceKgWeek: 0.75 });
  assert.equal(saved.status, 201);
  assert.equal(saved.body.goal.paceKgWeek, 0.75);

  const w = await c.post('/api/weights', { logDate: today(), weightKg: 80 });
  assert.equal(w.status, 201);
  assert.equal(w.body.currentWeightKg, 80);
  assert.ok(w.body.progress > 0);
  const list = (await c.get('/api/weights')).body.weights;
  assert.equal(list.length, 1);
  assert.equal((await c.del(`/api/weights/${list[0].id}`)).status, 409, 'nie usuwamy jedynego pomiaru');
});

test('PATCH /profile przelicza cel przy zmianie aktywności', async () => {
  const c = await onboarded();
  const k1 = (await c.get('/api/me')).body.goal.kcalTarget;
  const r = await c.patch('/api/profile', { activityLevel: 'sedentary' });
  assert.equal(r.status, 200);
  assert.equal(r.body.goalChanged, true);
  assert.ok(r.body.goal.kcalTarget < k1);
  const r2 = await c.patch('/api/profile', { musicVolume: 0.3, theme: 'dark', mealConfig: ['breakfast', { key: 'tea', name: 'Herbatka' }, 'dinner'] });
  assert.equal(r2.body.goalChanged, false);
  assert.equal(r2.body.profile.musicVolume, 0.3);
  assert.equal((await c.patch('/api/profile', { bogus: 1 })).status, 400);
});

test('produkty: własny produkt, wyszukiwanie bez ogonków i z literówką, ulubione', async () => {
  const c = await onboarded();
  const mk = (b) => c.post('/api/products', { kcal: 60, proteinG: 3, carbsG: 5, fatG: 3, ...b });
  const milk = await mk({ name: 'Mleko łaciate 2%', brand: 'Łaciate' });
  assert.equal(milk.status, 201);
  assert.equal(milk.body.product.verified, false);
  await mk({ name: 'Jabłko', kcal: 52, proteinG: 0.3, carbsG: 14, fatG: 0.2 });
  await mk({ name: 'Mąka pszenna', kcal: 340, proteinG: 10, carbsG: 70, fatG: 1 });

  for (const q of ['mleko lacia', 'mleko łaciate', 'MLEKO', 'mlkeo laciate']) {
    const r = await c.get(`/api/products/search?q=${encodeURIComponent(q)}`);
    assert.equal(r.status, 200);
    assert.equal(r.body.products[0]?.id, milk.body.product.id, `zapytanie: ${q}`);
  }
  assert.equal((await c.get('/api/products/search?q=jablko')).body.products[0].name, 'Jabłko');
  assert.equal((await c.get('/api/products/search?q=maka')).body.products[0].name, 'Mąka pszenna');
  assert.deepEqual((await c.get('/api/products/search?q=a')).body.products, []);

  // prywatny produkt nie jest widoczny dla innych
  const other = await onboarded();
  assert.equal((await other.get('/api/products/search?q=mleko')).body.products.length, 0);
  assert.equal((await other.get(`/api/products/${milk.body.product.id}`)).status, 404);

  const id = milk.body.product.id;
  assert.equal((await c.post('/api/favorites', { productId: id })).status, 201);
  assert.equal((await c.get('/api/favorites')).body.products[0].id, id);
  assert.equal((await c.get(`/api/products/${id}`)).body.product.isFavorite, true);
  await c.del(`/api/favorites/${id}`);
  assert.equal((await c.get('/api/favorites')).body.products.length, 0);

  const mismatch = await mk({ name: 'Dziwny', kcal: 500, proteinG: 1, carbsG: 1, fatG: 1 });
  assert.deepEqual(mismatch.body.warnings, ['MACROS_MISMATCH']);
  assert.equal((await mk({ name: 'Zły kod', barcode: '5901234567890' })).status, 400);
});

test('kod kreskowy: lokalny produkt znaleziony, zła suma kontrolna odrzucona', async () => {
  const c = await onboarded();
  const p = await c.post('/api/products', { name: 'Baton', kcal: 450, proteinG: 5, carbsG: 60, fatG: 20, barcode: '4006381333931' });
  assert.equal(p.status, 201, JSON.stringify(p.body));
  assert.equal((await c.post('/api/products', { name: 'Baton 2', kcal: 450, barcode: '4006381333931' })).status, 409);
  const hit = await c.get('/api/products/barcode/4006381333931');
  assert.equal(hit.status, 200);
  assert.equal(hit.body.product.name, 'Baton');
  assert.equal((await c.get('/api/products/barcode/4006381333932')).status, 400);
});

test('dziennik: dodanie, snapshot, edycja gramatury, usunięcie, kopiowanie, sumy, idempotencja', async () => {
  const c = await onboarded();
  const prod = (await c.post('/api/products', { name: 'Ryż', kcal: 350, proteinG: 7, carbsG: 78, fatG: 1, servingG: 75 })).body.product;
  const d = today();

  const add = await c.post('/api/diary', { entryDate: d, meal: 'lunch', productId: prod.id, amountG: 200 });
  assert.equal(add.status, 201);
  assert.equal(add.body.entry.kcal, 700);
  assert.equal(add.body.entry.proteinG, 14);

  const quick = await c.post('/api/diary', { entryDate: d, meal: 'snacks', quick: { name: 'Batonik', kcal: 250, carbsG: 30 } });
  assert.equal(quick.status, 201);
  assert.equal(quick.body.entry.amountG, null);
  assert.equal((await c.post('/api/diary', { entryDate: d, meal: 'lunch' })).status, 400);

  // idempotencja po clientId
  const clientId = crypto.randomUUID();
  const a1 = await c.post('/api/diary', { clientId, entryDate: d, meal: 'dinner', productId: prod.id, amountG: 100 });
  const a2 = await c.post('/api/diary', { clientId, entryDate: d, meal: 'dinner', productId: prod.id, amountG: 100 });
  assert.equal(a1.body.entry.id, a2.body.entry.id);

  let day = (await c.get(`/api/diary?date=${d}`)).body;
  assert.equal(day.entries.length, 3);
  assert.equal(day.totals.kcal, 700 + 250 + 350);
  assert.equal(day.byMeal.lunch.kcal, 700);
  assert.ok(day.goal.kcalTarget > 0);

  // zmiana gramatury skaluje snapshot; późniejsza zmiana produktu go nie rusza
  const upd = await c.patch(`/api/diary/${add.body.entry.id}`, { amountG: 100, meal: 'dinner' });
  assert.equal(upd.body.entry.kcal, 350);
  assert.equal(upd.body.entry.meal, 'dinner');
  await env.pool.query('UPDATE products SET kcal = 999 WHERE id = $1', [prod.id]);
  day = (await c.get(`/api/diary?date=${d}`)).body;
  assert.equal(day.totals.kcal, 350 + 250 + 350);

  const copy = await c.post('/api/diary/copy', { fromDate: d, toDate: '2020-01-01', fromMeal: 'dinner', toMeal: 'breakfast' });
  assert.equal(copy.body.copied, 2);
  const old = (await c.get('/api/diary?date=2020-01-01')).body;
  assert.equal(old.entries.length, 2);
  assert.equal(old.entries[0].meal, 'breakfast');

  assert.equal((await c.del(`/api/diary/${quick.body.entry.id}`)).status, 200);
  assert.equal((await c.del(`/api/diary/${quick.body.entry.id}`)).status, 404);

  // cudzych wpisów nie ruszamy
  const other = await onboarded();
  assert.equal((await other.patch(`/api/diary/${add.body.entry.id}`, { amountG: 1 })).status, 404);
  assert.equal((await other.del(`/api/diary/${add.body.entry.id}`)).status, 404);
});

test('synchronizacja kolejki offline', async () => {
  const c = await onboarded();
  const prod = (await c.post('/api/products', { name: 'Chleb', kcal: 250, proteinG: 8, carbsG: 48, fatG: 2 })).body.product;
  const d = today();
  const id1 = crypto.randomUUID();
  const r = await c.post('/api/diary/sync', { ops: [
    { op: 'add', clientId: id1, entryDate: d, meal: 'breakfast', productId: prod.id, amountG: 80 },
    { op: 'add', clientId: id1, entryDate: d, meal: 'breakfast', productId: prod.id, amountG: 80 },
    { op: 'add', clientId: crypto.randomUUID(), entryDate: d, meal: 'nope', productId: prod.id, amountG: 80 },
    { op: 'wat' },
  ] });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.results.map((x) => x.ok), [true, true, false, false]);
  assert.equal((await c.get(`/api/diary?date=${d}`)).body.entries.length, 1);
  const del = await c.post('/api/diary/sync', { ops: [{ op: 'delete', id: r.body.results[0].entry.id }] });
  assert.equal(del.body.results[0].ok, true);
});

test('statystyki: tydzień od poniedziałku, 7 dni, średnie; miesiąc z top produktami', async () => {
  const c = await onboarded();
  const prod = (await c.post('/api/products', { name: 'Owsianka', kcal: 370, proteinG: 13, carbsG: 60, fatG: 7 })).body.product;
  for (const date of ['2026-03-02', '2026-03-04', '2026-03-04', '2026-03-08']) {
    await c.post('/api/diary', { entryDate: date, meal: 'breakfast', productId: prod.id, amountG: 100 });
  }
  const week = (await c.get('/api/stats?range=week&date=2026-03-05')).body;
  assert.equal(week.from, '2026-03-02');
  assert.equal(week.to, '2026-03-08');
  assert.equal(week.days.length, 7);
  assert.equal(week.days[2].kcal, 740);
  assert.equal(week.summary.loggedDays, 3);
  assert.equal(week.days[0].goal.kcalTarget > 0, true);
  assert.equal(week.byMeal.breakfast.kcal, 4 * 370);

  const month = (await c.get('/api/stats?range=month&date=2026-03-15')).body;
  assert.equal(month.days.length, 31);
  assert.equal(month.topProducts[0].name, 'Owsianka');
  assert.equal(month.topProducts[0].count, 4);
  assert.ok(Array.isArray(month.weights));
  const day = (await c.get('/api/stats?range=day&date=2026-03-04')).body;
  assert.equal(day.days.length, 1);
  assert.equal(day.days[0].kcal, 740);
});

test('eksport i usunięcie konta (wymaga hasła)', async () => {
  const email = 'del@test.pl';
  const c = await newUser(email);
  await c.put('/api/onboarding', ONBOARDING);
  await c.post('/api/products', { name: 'Mój', kcal: 100 });
  const exp = await c.get('/api/account/export');
  assert.equal(exp.status, 200);
  assert.equal(exp.body.user.email, email);
  assert.equal(exp.body.customProducts.length, 1);
  assert.equal((await c.del('/api/account', { password: 'zle-haslo-1234' })).status, 403);
  assert.equal((await c.del('/api/account', { password: 'bardzo-tajne-haslo' })).status, 200);
  assert.equal((await c.get('/api/me')).status, 401);
  const { rows } = await env.pool.query('SELECT count(*)::int AS n FROM users WHERE email = $1', [email]);
  assert.equal(rows[0].n, 0);
  const left = await env.pool.query("SELECT count(*)::int AS n FROM products WHERE name = 'Mój'");
  assert.equal(left.rows[0].n, 0);
});

test('reset hasła: token jednorazowy, stare sesje unieważnione', async () => {
  const email = 'reset@test.pl';
  const c = await newUser(email);
  const anon = env.client();
  const logs = [];
  const orig = console.log;
  console.log = (...a) => logs.push(a.join(' '));
  try { assert.equal((await anon.post('/api/auth/forgot-password', { email })).status, 202); await new Promise((r) => setTimeout(r, 50)); }
  finally { console.log = orig; }
  assert.equal((await anon.post('/api/auth/forgot-password', { email: 'nie-ma@test.pl' })).status, 202);
  const token = decodeURIComponent(logs.join('\n').match(/token=([^\s]+)/)[1]);
  assert.equal((await anon.post('/api/auth/reset-password', { token, password: 'nowe-super-haslo' })).status, 200);
  assert.equal((await anon.post('/api/auth/reset-password', { token, password: 'inne-super-haslo' })).status, 400);
  assert.equal((await c.get('/api/me')).status, 401);
  assert.equal((await env.client().post('/api/auth/login', { email, password: 'nowe-super-haslo' })).status, 200);
});
