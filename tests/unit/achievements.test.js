import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAwards, activityStars, levelFor, specialDays, starsForLevel, PROUD_MESSAGE } from '../../shared/achievements.js';

let id = 0;
const act = (date, type, durationMin, distanceKm = null) => ({ id: ++id, date, type, name: type, durationMin, distanceKm });
const keys = (list) => list.map((a) => a.key);

test('gwiazdki za aktywność: 1 + czas ≥30 min + dystans', () => {
  assert.equal(activityStars({ type: 'yoga', durationMin: 20 }), 1);
  assert.equal(activityStars({ type: 'yoga', durationMin: 45 }), 2);
  assert.equal(activityStars({ type: 'running', durationMin: 40, distanceKm: 6 }), 3);
  assert.equal(activityStars({ type: 'running', durationMin: 20, distanceKm: 3 }), 1);
});

test('poziomy: progi 12, 36, 72, 120', () => {
  assert.equal(levelFor(0).level, 1);
  assert.equal(levelFor(11).level, 1);
  assert.equal(levelFor(12).level, 2);
  assert.equal(levelFor(35).level, 2);
  assert.equal(levelFor(36).level, 3);
  assert.equal(starsForLevel(5), 120);
  const l = levelFor(24);
  assert.equal(l.level, 2);
  assert.ok(Math.abs(l.progress - 12 / 24) < 1e-9);
  assert.equal(levelFor(36).title, 'Amator');
  assert.equal(levelFor(160).level, 5);
  assert.equal(levelFor(160).title, 'Średniozaawansowany');
});

test('pierwszy bieg i pierwsza aktywność dostają odznaki, kolejne już nie', () => {
  const a = evaluateAwards([act('2026-03-01', 'running', 30, 4), act('2026-03-03', 'running', 30, 4)]);
  assert.ok(keys(a).includes('first:running'));
  assert.ok(keys(a).includes('count:1'));
  assert.equal(keys(a).filter((k) => k === 'first:running').length, 1);
});

test('„piona od Michała”: bieg > 10 km, wędrówka > 10 km, rower > 40 km — z komentarzem', () => {
  const list = [act('2026-04-01', 'running', 60, 10.2), act('2026-04-02', 'hiking', 200, 12), act('2026-04-03', 'cycling', 120, 41), act('2026-04-04', 'running', 50, 9.9), act('2026-04-05', 'cycling', 100, 39)];
  const proud = evaluateAwards(list).filter((a) => a.special === 'proud');
  assert.equal(proud.length, 3);
  assert.ok(proud.every((p) => p.message === PROUD_MESSAGE && p.title === 'Piona od Michała'));
  assert.deepEqual(proud.map((p) => p.activityId), [list[0].id, list[1].id, list[2].id]);
});

test('rekord dystansu dopiero po 3 wcześniejszych biegach i tylko gdy faktycznie lepszy', () => {
  const l = [act('2026-05-01', 'running', 30, 5), act('2026-05-03', 'running', 30, 5), act('2026-05-05', 'running', 30, 5), act('2026-05-07', 'running', 40, 6), act('2026-05-09', 'running', 30, 5.5)];
  const pr = evaluateAwards(l).filter((a) => a.key.startsWith('pr:running:dist'));
  assert.equal(pr.length, 1);
  assert.equal(pr[0].activityId, l[3].id);
});

test('seria dni z rzędu: 3 dni daje odznakę w dniu osiągnięcia, przerwa zeruje', () => {
  const l = [act('2026-06-01', 'yoga', 20), act('2026-06-02', 'yoga', 20), act('2026-06-03', 'yoga', 20), act('2026-06-05', 'yoga', 20), act('2026-06-06', 'yoga', 20)];
  const s = evaluateAwards(l).filter((a) => a.key.startsWith('streak:'));
  assert.deepEqual(keys(s), ['streak:3']);
  assert.equal(s[0].date, '2026-06-03');
});

test('dni szczególne: Sylwester, Wielkanoc 2027, urodziny, piątek 13.', () => {
  assert.deepEqual(specialDays('2026-12-31').map((d) => d.id), ['newyears_eve']);
  assert.ok(specialDays('2027-03-28').some((d) => d.id === 'easter'));
  assert.ok(specialDays('2027-03-29').some((d) => d.id === 'easter_monday'));
  assert.ok(specialDays('2026-11-13').some((d) => d.id === 'friday13'));
  assert.ok(specialDays('2026-05-20', '1990-05-20').some((d) => d.id === 'birthday'));
  assert.ok(!specialDays('1990-05-20', '1990-05-20').some((d) => d.id === 'birthday'));
  const a = evaluateAwards([act('2026-12-31', 'running', 30, 5)]).filter((x) => x.special === 'day');
  assert.equal(a.length, 1);
  assert.match(a[0].title, /^Bieg — Sylwester$/);
});

test('łączny dystans biegania i półmaraton', () => {
  const l = Array.from({ length: 11 }, (_, i) => act(`2026-07-${String(i + 1).padStart(2, '0')}`, 'running', 40, 5));
  l.push(act('2026-07-20', 'running', 120, 21.5));
  const k = keys(evaluateAwards(l));
  assert.ok(k.includes('cumrun:50'));
  assert.ok(k.includes('dist:running:21.0975'));
  assert.ok(k.includes('dist:running:10'));
});

test('wynik nie zależy od kolejności wejścia i jest stabilny (te same klucze)', () => {
  const l = [act('2026-08-03', 'running', 30, 5), act('2026-08-01', 'cycling', 60, 20), act('2026-08-02', 'yoga', 30)];
  assert.deepEqual(keys(evaluateAwards(l)), keys(evaluateAwards([...l].reverse())));
});
