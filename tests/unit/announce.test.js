import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plural, numberWords, ordinalWords, celebrationText, celebrationSentences, allSentences, splitSentences } from '../../shared/announce.js';
import { catalog } from '../../shared/achievements.js';
import { PRAISE_TO_MAN, PRAISE_TO_WOMAN } from '../../shared/praise.js';

test('plural: polska odmiana gwiazdek', () => {
  const f = (n) => plural(n, 'gwiazdkę', 'gwiazdki', 'gwiazdek');
  assert.deepEqual([1, 2, 4, 5, 12, 14, 22, 25].map(f), ['gwiazdkę', 'gwiazdki', 'gwiazdki', 'gwiazdek', 'gwiazdek', 'gwiazdek', 'gwiazdki', 'gwiazdek']);
});

test('komunikat: piona od Michała czyta wiadomość, bez emoji', () => {
  const t = celebrationText({ unseen: [{ title: 'Piona od Michała', special: 'proud', stars: 5, icon: '✋' }] });
  assert.match(t, /^Piona od Michała!/); assert.ok(!/dumny/.test(t));
  assert.match(t, /Zdobywasz pięć gwiazdek\./);
  assert.doesNotMatch(t, /[⭐✋]/u);
});

test('komunikat: odznaki pojedynczo, „I jeszcze N”, awans', () => {
  const unseen = ['A', 'B', 'C', 'D', 'E'].map((title) => ({ title, stars: 1 }));
  const s = celebrationSentences({ unseen, level: { level: 4, title: 'Amator' } }, true);
  assert.deepEqual(s.slice(0, 5), ['Nowa odznaka: A.', 'Nowa odznaka: B.', 'Nowa odznaka: C.', 'I jeszcze dwie odznaki.', 'Zdobywasz pięć gwiazdek.']);
  assert.equal(s.at(-1), 'Awans! Masz teraz poziom czwarty, Amator.');
});

test('lektor: każde zdanie komunikatu da się nagrać (należy do allSentences)', () => {
  for (const gender of ['female', 'male']) {
    const all = new Set(allSentences(gender));
    const titles = catalog().map((c) => c.title);
    const cases = [
      { unseen: [{ key: 'special:valentine:2026', title: 'Bieg — Walentynki', stars: 2 }] },
      { unseen: titles.slice(0, 5).map((title) => ({ title, stars: 3 })), level: { level: 7, title: 'Średniozaawansowany' } },
      { unseen: [{ key: 'pr:running:dist:1', title: 'Rekord dystansu', stars: 2 }, { title: 'Piona od Michała', special: 'proud', stars: 5 }] },
      { unseen: Array.from({ length: 50 }, (_, i) => ({ title: titles[i % titles.length], stars: 2 })) },
    ];
    for (const c of cases) for (const s of celebrationSentences(c, true)) assert.ok(all.has(s), `${gender}: brak nagrania dla „${s}”`);
  }
});

test('lektor: komplementy trafiają do właściwej płci lektora i dzielą się na zdania', () => {
  const fem = new Set(allSentences('female')), male = new Set(allSentences('male'));
  PRAISE_TO_MAN.flatMap(splitSentences).forEach((s) => { assert.ok(fem.has(s), s); });
  PRAISE_TO_WOMAN.flatMap(splitSentences).forEach((s) => { assert.ok(male.has(s), s); });
  assert.deepEqual(splitSentences('Poćwiczyłeś... i bardzo mi się to podoba.'), ['Poćwiczyłeś...', 'i bardzo mi się to podoba.']);
});


test('polszczyzna: liczebniki w rodzaju żeńskim i poprawna odmiana rzeczownika', () => {
  const stars = (n) => celebrationSentences({ unseen: [{ title: 'Piona od Michała', special: 'proud', message: 'x.', stars: n }] }).find((s) => s.startsWith('Zdobywasz'));
  assert.equal(stars(1), 'Zdobywasz jedną gwiazdkę.');
  assert.equal(stars(2), 'Zdobywasz dwie gwiazdki.');
  assert.equal(stars(4), 'Zdobywasz cztery gwiazdki.');
  assert.equal(stars(5), 'Zdobywasz pięć gwiazdek.');
  assert.equal(stars(12), 'Zdobywasz dwanaście gwiazdek.');
  assert.equal(stars(21), 'Zdobywasz dwadzieścia jeden gwiazdek.');
  assert.equal(stars(22), 'Zdobywasz dwadzieścia dwie gwiazdki.');
  assert.equal(stars(25), 'Zdobywasz dwadzieścia pięć gwiazdek.');
  assert.equal(numberWords(1), 'jedna');
  assert.equal(numberWords(32), 'trzydzieści dwie');
  assert.deepEqual([2, 4, 11, 21, 30].map(ordinalWords), ['drugi', 'czwarty', 'jedenasty', 'dwudziesty pierwszy', 'trzydziesty']);
  const more = (n) => celebrationSentences({ unseen: Array.from({ length: 3 + n }, (_, i) => ({ title: 'T' + i, stars: 0 })) }).find((s) => s.startsWith('I jeszcze'));
  assert.deepEqual([1, 2, 5, 22].map(more), ['I jeszcze jedna odznaka.', 'I jeszcze dwie odznaki.', 'I jeszcze pięć odznak.', 'I jeszcze dwadzieścia dwie odznaki.']);
});
