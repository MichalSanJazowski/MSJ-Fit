import test from 'node:test';
import assert from 'node:assert/strict';
import { pickStations } from '../../client/src/music/station-filter.js';

const st = (name, tags, o = {}) => ({ stationuuid: name, name, tags, language: 'english', countrycode: 'US', votes: 10, ...o });

const manyTags = Array.from({ length: 30 }, (_, i) => `t${i}`).join(',');
const jazzList = [
  st('Jazz Radio', 'jazz', { countrycode: 'FR', language: '' }),
  st('Smooth Jazz Lounge', 'jazz,smooth jazz,smooth lounge', { countrycode: 'BR' }),
  st('Radio Swiss Jazz', 'jazz,srg ssr', { countrycode: 'CH', language: '' }),
  st('Christmas FM', 'advent,christmas,jazz,carols'),
  st('Wszystko gra', `${manyTags},jazz`),
  st('Arab Jazz', 'jazz,arabic', { countrycode: 'EG', language: 'arabic' }),
  st('Egipt bez tagu', 'jazz', { countrycode: 'EG', language: '' }),
  st('Rock i metal', 'jazz,rock,metal,hiphop'),
  st('Indyjskie hity', 'hits,jazz,pop', { countrycode: 'IN', language: 'hindi' }),
  st('Dubai Jazz', 'jazz', { countrycode: 'AE', language: 'english' }),
  st('Nie ten gatunek', 'rock,classic rock'),
];

test('jazz: zostają wyłącznie skupione stacje jazzowe', () => {
  const names = pickStations(jazzList, 'jazz', { minKeep: 3 }).map((s) => s.name);
  assert.ok(names.includes('Jazz Radio'));
  assert.ok(names.includes('Smooth Jazz Lounge'));
  assert.ok(names.includes('Radio Swiss Jazz'));
  assert.ok(names.includes('Dubai Jazz'), 'angielskojęzyczna stacja z ZEA zostaje');
  for (const bad of ['Christmas FM', 'Wszystko gra', 'Arab Jazz', 'Egipt bez tagu', 'Rock i metal', 'Nie ten gatunek']) {
    assert.ok(!names.includes(bad), `${bad} nie powinno trafić do jazzu`);
  }
});

test('tag musi być cały: „k-pop” nie jest „pop”', () => {
  const names = pickStations([st('K-pop FM', 'k-pop'), st('Pop FM', 'pop')], 'pop', { minKeep: 1 }).map((s) => s.name);
  assert.deepEqual(names, ['Pop FM']);
});

test('nazwa w alfabecie arabskim jest odrzucana', () => {
  const names = pickStations([st('إذاعة القرآن', 'classical', { countrycode: 'DE', language: '' }), st('Klassik Radio', 'classical', { countrycode: 'DE' })], 'classical', { minKeep: 1 }).map((s) => s.name);
  assert.deepEqual(names, ['Klassik Radio']);
});

test('klasyczna z krajów arabskich (lokalna muzyka klasyczna) jest odrzucana', () => {
  const names = pickStations([st('Tunis Classical', 'classical', { countrycode: 'TN', language: '' }), st('Vivaldi', 'classical')], 'classical', { minKeep: 1 }).map((s) => s.name);
  assert.deepEqual(names, ['Vivaldi']);
});
