import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PALETTES, PALETTE_IDS, checkPalettes, themeCss, DEFAULT_PALETTE } from '../../shared/themes.js';

test('palety: unikalne id i istnieje domyślna', () => {
  assert.equal(new Set(PALETTE_IDS).size, PALETTES.length);
  assert.ok(PALETTE_IDS.includes(DEFAULT_PALETTE));
});

test('palety: spełniają reguły kontrastu WCAG', () => {
  assert.deepEqual(checkPalettes(), []);
});

test('themes.css jest aktualny (node tools/build-themes.js)', () => {
  const file = readFileSync(new URL('../../client/src/styles/themes.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(file, themeCss().replace(/\r\n/g, '\n'));
});
