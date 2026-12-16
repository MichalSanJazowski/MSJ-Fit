// Generuje client/src/styles/themes.css z shared/themes.js i sprawdza kontrast WCAG każdej palety.
// Użycie: node tools/build-themes.js          (zapisuje plik; kończy się błędem, gdy kontrast jest za niski)
//         node tools/build-themes.js --report  (tylko tabela kontrastów)
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PALETTES, MODES, CONTRAST_RULES, checkPalettes, contrastRatio, themeCss, withFg } from '../shared/themes.js';

const target = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../client/src/styles/themes.css');
const bad = checkPalettes();

if (process.argv.includes('--report')) {
  for (const p of PALETTES) for (const m of MODES) {
    const t = withFg(p[m]);
    console.log(`${p.id.padEnd(9)} ${m.padEnd(6)} ${CONTRAST_RULES.map(([a, b]) => `${a}/${b} ${contrastRatio(t[a], t[b]).toFixed(1)}`).join(' | ')}`);
  }
}
if (bad.length) {
  console.error('Zbyt niski kontrast:');
  for (const b of bad) console.error(`  ${b.palette}/${b.mode} ${b.rule} (${b.why}): ${b.ratio} < ${b.min}`);
  process.exit(1);
}
if (!process.argv.includes('--report')) {
  await writeFile(target, themeCss());
  console.log('zapisano', path.relative(process.cwd(), target));
}
