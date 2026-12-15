import test from 'node:test';
import assert from 'node:assert/strict';
import { vo2Rating, ageOn } from '../../shared/vo2max.js';

test('mężczyzna 30–39: 52,9 to „Doskonały” (próg 48,3, Wybitny od 54,0)', () => {
  const r = vo2Rating(52.9, 36, 'male');
  assert.equal(r.key, 'excellent');
  assert.equal(r.label, 'Doskonały');
  assert.equal(r.band, '30–39');
  assert.ok(r.pos > 0.6 && r.pos < 0.8);
});

test('wartość równa progowi trafia do wyższej kategorii, tuż pod progiem — do niższej', () => {
  assert.equal(vo2Rating(48.3, 35, 'male').key, 'excellent');
  assert.equal(vo2Rating(48.29, 35, 'male').key, 'good');
  assert.equal(vo2Rating(54, 35, 'male').key, 'superior');
  assert.equal(vo2Rating(40.49, 35, 'male').key, 'poor');
});

test('te same 52,9 dla starszego mężczyzny to „Wybitny”, a kobieta w wieku 20–29 jest „Wybitna” już od 49,6', () => {
  assert.equal(vo2Rating(52.9, 55, 'male').key, 'superior');
  assert.equal(vo2Rating(49.6, 25, 'female').key, 'superior');
  assert.equal(vo2Rating(43.9, 25, 'female').key, 'excellent');
});

test('poza zakresem tabel (wiek < 20 lub > 79) oraz przy złych danych — brak oceny', () => {
  assert.equal(vo2Rating(50, 19, 'male'), null);
  assert.equal(vo2Rating(50, 80, 'female'), null);
  assert.equal(vo2Rating(50, 30, 'other'), null);
  assert.equal(vo2Rating(NaN, 30, 'male'), null);
});

test('pozycja na skali rośnie monotonicznie z wartością', () => {
  let last = -1;
  for (let v = 20; v <= 70; v += 0.5) {
    const p = vo2Rating(v, 33, 'male').pos;
    assert.ok(p >= last, `pos spada przy ${v}`);
    last = p;
  }
  assert.equal(vo2Rating(5, 33, 'male').pos, 0);
  assert.equal(vo2Rating(90, 33, 'male').pos, 1);
});

test('ageOn liczy pełne lata', () => {
  assert.equal(ageOn('1990-05-20', '2026-05-19'), 35);
  assert.equal(ageOn('1990-05-20', '2026-05-20'), 36);
  assert.equal(ageOn('', '2026-05-20'), null);
});
