import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRAISE_TO_MAN, PRAISE_TO_WOMAN, PRAISE_BY_KIND, PRAISE_KIND_OF, ALL_PRAISE_TO_MAN, ALL_PRAISE_TO_WOMAN, workoutPraise } from '../../shared/praise.js';

test('komplementy: forma gramatyczna zgodna z płcią adresata', () => {
  assert.ok(PRAISE_TO_MAN.some((t) => /poćwiczyłeś/.test(t)));
  assert.ok(PRAISE_TO_WOMAN.some((t) => /poćwiczyłaś/.test(t)));
  assert.ok(!PRAISE_TO_MAN.some((t) => /poćwiczyłaś|zasłużyłaś|dumna/.test(t)));
  assert.ok(!PRAISE_TO_WOMAN.some((t) => /poćwiczyłeś|zasłużyłeś|dumny|dałeś/.test(t)));
});

test('workoutPraise: wybór wg płci, bez powtórzenia pod rząd', () => {
  assert.ok(PRAISE_TO_WOMAN.includes(workoutPraise('female')));
  assert.ok(PRAISE_TO_MAN.includes(workoutPraise('male')));
  const first = workoutPraise('male', { rand: () => 0 });
  assert.notEqual(workoutPraise('male', { rand: () => 0, last: first }), first);
});

test('komplementy po różnych treningach: każdy rodzaj ma teksty, odmiana zgodna z płcią', () => {
  for (const [kind, { man, woman }] of Object.entries(PRAISE_BY_KIND)) {
    assert.ok(man.length >= 8 && woman.length >= 8, kind);
    assert.ok(!man.some((t) => /(łaś|ałaś|na|ana)[ .,!]|zmęczona|spocona|mokra|pełna energii|mistrzyni/.test(t) && /zmęczona|spocona|mokra|pełna energii|mistrzyni|łaś\b/.test(t)), kind + ' man');
    assert.ok(!woman.some((t) => /zmęczony|spocony|mokry|pełen energii|dałeś|zrobiłeś|wyszedłeś|pokonałeś|nagimnastykowałeś|byłeś|mistrz\b/.test(t)), kind + ' woman');
  }
  for (const type of Object.keys(PRAISE_KIND_OF)) {
    assert.ok(ALL_PRAISE_TO_WOMAN.includes(workoutPraise('female', { type })), type);
    assert.ok(ALL_PRAISE_TO_MAN.includes(workoutPraise('male', { type })), type);
  }
  assert.ok(ALL_PRAISE_TO_MAN.includes(workoutPraise('male', { type: 'coś-nieznanego' })));
  assert.ok(PRAISE_BY_KIND.run.man.includes(workoutPraise('male', { type: 'running' })));
  assert.ok(PRAISE_BY_KIND.swim.woman.includes(workoutPraise('female', { type: 'swimming' })));
});

test('lektor tej samej płci co użytkownik: tylko teksty neutralne płciowo', () => {
  for (const type of Object.keys(PRAISE_KIND_OF)) {
    for (let i = 0; i < 20; i += 1) {
      const m = workoutPraise('male', { type, narrator: 'male' });
      const f = workoutPraise('female', { type, narrator: 'female' });
      assert.ok(ALL_PRAISE_TO_MAN.includes(m) && ALL_PRAISE_TO_WOMAN.includes(m), 'man ' + type + ': ' + m);
      assert.ok(ALL_PRAISE_TO_MAN.includes(f) && ALL_PRAISE_TO_WOMAN.includes(f), 'woman ' + type + ': ' + f);
    }
  }
});

test('rozwinięte komplementy: brak form rodzaju przeciwnego (po obu stronach)', () => {
  const man = [...ALL_PRAISE_TO_MAN], woman = [...ALL_PRAISE_TO_WOMAN];
  assert.ok(man.length > 200 && woman.length > 200);
  assert.deepEqual(man.filter((x) => /łaś(?![a-ząćęłńóśźż])|\{|\}|\|/.test(x)), []);
  assert.deepEqual(woman.filter((x) => /łeś(?![a-ząćęłńóśźż])|\{|\}|\|/.test(x)), []);
  assert.deepEqual(man.filter((x) => /zmęczona|spocona|dumna\b|silniejsza|samej|zwyciężczyni/.test(x)), []);
  assert.deepEqual(woman.filter((x) => /zmęczony|spocony|dumny\b|silniejszy|samego|zwycięzca/.test(x)), []);
  assert.equal(new Set(man).size, man.length);
  assert.equal(new Set(woman).size, woman.length);
});
