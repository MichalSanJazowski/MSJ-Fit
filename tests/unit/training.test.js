import test from 'node:test';
import assert from 'node:assert/strict';
import {
  paceFromTime, timeFromPace, distanceFromPace, speedKmh, predictTime, formatDuration, parseDuration,
  estimateOneRm, percentTable, roundToStep, strengthLevel, platesPerSide, maxHrTanaka, hrZones,
} from '../../shared/training.js';

test('tempo, czas i dystans są spójne: 10 km w 50:00 to 5:00/km', () => {
  assert.equal(paceFromTime(10, 3000), 300);
  assert.equal(timeFromPace(10, 300), 3000);
  assert.equal(distanceFromPace(3000, 300), 10);
  assert.equal(speedKmh(300), 12);
  assert.equal(paceFromTime(0, 3000), null);
});

test('formatDuration i parseDuration: g:mm:ss, mm:ss i same minuty', () => {
  assert.equal(formatDuration(3725), '1:02:05');
  assert.equal(formatDuration(299.6), '5:00');
  assert.equal(parseDuration('1:02:05'), 3725);
  assert.equal(parseDuration('25:30'), 1530);
  assert.equal(parseDuration('25,5'), 1530);
  assert.equal(parseDuration('abc'), null);
  assert.equal(parseDuration('1::5'), null);
  assert.equal(parseDuration(''), null);
});

test('prognoza Riegela: 5 km w 25:00 daje ok. 52:00 na 10 km i ok. 1:55 w półmaratonie', () => {
  const t10 = predictTime(5, 1500, 10);
  assert.ok(Math.abs(t10 - 3128) < 5, `10 km: ${t10}`);
  const half = predictTime(5, 1500, 21.0975);
  assert.ok(half > 6800 && half < 7100, `półmaraton: ${half}`);
  assert.equal(predictTime(5, 1500, 5), 1500);
});

test('1RM: 100 kg × 5 ≈ 115–120 kg, dla 1 powtórzenia wynik = ciężar, błędne dane → null', () => {
  const r = estimateOneRm(100, 5);
  assert.ok(r.avg > 113 && r.avg < 120, `avg ${r.avg}`);
  assert.ok(Math.abs(r.byFormula.epley - 116.67) < 0.01);
  assert.ok(Math.abs(r.byFormula.brzycki - 112.5) < 0.01);
  assert.equal(estimateOneRm(100, 1).avg, 100);
  assert.equal(estimateOneRm(100, 0), null);
  assert.equal(estimateOneRm(100, 16), null);
  assert.equal(estimateOneRm(-5, 5), null);
  assert.equal(estimateOneRm(100, 2.5), null);
});

test('tabela procentów zaokrągla do 2,5 kg i jest malejąca', () => {
  const t = percentTable(140);
  assert.equal(t[0].kg, 140);
  assert.equal(t.find((r) => r.pct === 80).kg, 112.5);
  assert.equal(t.find((r) => r.pct === 85).kg, 120);
  for (let i = 1; i < t.length; i++) assert.ok(t[i].kg <= t[i - 1].kg);
  assert.equal(roundToStep(101.3), 102.5);
  assert.deepEqual(percentTable(0), []);
});

test('poziom siły: mężczyzna 80 kg wyciska 100 kg (1,25×) = średnio zaawansowany, następny próg 120 kg', () => {
  const l = strengthLevel('bench', 'male', 100, 80);
  assert.equal(l.level, 3);
  assert.equal(l.label, 'Średnio zaawansowany');
  assert.equal(l.nextKg, 120);
  assert.equal(strengthLevel('bench', 'male', 92.2, 83.8).label, 'Nowicjusz'); // 1,10× → nowicjusz
  assert.equal(strengthLevel('bench', 'male', 30, 80).label, 'Start');
  assert.equal(strengthLevel('bench', 'male', 200, 80).nextKg, null);
  assert.equal(strengthLevel('bench', 'female', 60, 60).level, 3);
  assert.equal(strengthLevel('nieznane', 'male', 100, 80), null);
});

test('talerze: 100 kg na sztandze 20 kg = 25+15 po każdej stronie; 62,5 kg → 20+1,25+...', () => {
  assert.deepEqual(platesPerSide(100).plates, [{ plate: 25, count: 1 }, { plate: 15, count: 1 }]);
  assert.equal(platesPerSide(100).rest, 0);
  assert.deepEqual(platesPerSide(62.5).plates, [{ plate: 20, count: 1 }, { plate: 1.25, count: 1 }]);
  assert.equal(platesPerSide(20).plates.length, 0);
  assert.equal(platesPerSide(10), null);
  assert.ok(platesPerSide(21).rest > 0);   // 0,5 kg po stronie nie da się złożyć
});

test('strefy tętna: Tanaka dla 30 lat = 187; z tętnem spoczynkowym liczone z rezerwy (Karvonen)', () => {
  assert.equal(maxHrTanaka(30), 187);
  const z = hrZones(190, null);
  assert.equal(z.length, 5);
  assert.equal(z[1].lo, 114); assert.equal(z[1].hi, 133);
  const k = hrZones(190, 60);
  assert.equal(k[1].lo, 138); assert.equal(k[1].hi, 151);
  for (let i = 1; i < k.length; i++) assert.equal(k[i].lo, k[i - 1].hi);
  assert.deepEqual(hrZones(50), []);
});

import { PLANS, LEVELS, KINDS, GOALS, planById } from '../../shared/training-plans.js';

test('plany: unikalne id, poprawne etykiety i spójna struktura', () => {
  assert.equal(new Set(PLANS.map((p) => p.id)).size, PLANS.length);
  assert.ok(PLANS.some((p) => p.kind === 'run') && PLANS.some((p) => p.kind === 'gym'));
  assert.ok(PLANS.some((p) => p.goal === 'strength') && PLANS.some((p) => p.goal === 'mass'));
  for (const p of PLANS) {
    assert.ok(KINDS[p.kind] && LEVELS[p.level] && GOALS[p.goal], p.id);
    assert.ok(p.title && p.subtitle && p.summary && p.requirements, p.id);
    assert.ok(p.tips.length >= 2, p.id);
    assert.ok(Number.isInteger(p.weeks) && Number.isInteger(p.perWeek), p.id);
  }
});

test('plany biegowe: tyle tygodni, ile deklaruje plan, i tyle treningów w tygodniu, ile perWeek', () => {
  for (const p of PLANS.filter((x) => x.kind === 'run')) {
    assert.equal(p.plan.length, p.weeks, p.id);
    p.plan.forEach((wk, i) => {
      assert.equal(wk.week, i + 1, `${p.id} tydzień ${i + 1}`);
      assert.equal(wk.sessions.length, p.perWeek, `${p.id} tydzień ${wk.week}`);
      assert.ok(wk.sessions.every((s) => typeof s === 'string' && s.length > 3));
    });
  }
});

test('plany siłowe: dni z ćwiczeniami (serie, powtórzenia, przerwa) i zasady progresji', () => {
  for (const p of PLANS.filter((x) => x.kind === 'gym')) {
    assert.ok(p.days.length >= 2 && p.schedule && p.progression.length >= 2, p.id);
    for (const d of p.days) {
      assert.ok(d.exercises.length >= 3, `${p.id}/${d.name}`);
      for (const e of d.exercises) assert.ok(e.name && e.sets > 0 && e.reps && e.rest, `${p.id}/${d.name}/${e.name}`);
    }
  }
  assert.equal(planById('gym-strength-5x5').days[0].exercises[0].sets, 5);
  assert.equal(planById('nie-ma'), null);
});
