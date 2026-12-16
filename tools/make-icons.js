// Logo MSJ Fit: mosiężny kafel (motyw „Orzech”) z pierścieniem kalorii (postęp ~75%) i literą „M” w środku.
// Generuje client/public/icons/: icon.svg (favicon + logo w aplikacji), icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png.
// Uruchom: node tools/make-icons.js   (wymaga `sharp`, jest w devDependencies)
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../client/public/icons');
await mkdir(out, { recursive: true });

/**
 * @param {object} o
 * @param {boolean} o.round     kafel z zaokrąglonymi rogami (ikona „any”, favicon); false = pełne tło do krawędzi (maskable)
 * @param {number}  o.scale     skala zawartości (maskable potrzebuje strefy bezpiecznej ~0.8)
 */
const logoSvg = ({ round = true, scale = 1 } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#D9AE5C"/><stop offset="1" stop-color="#8A5F24"/></linearGradient>
<radialGradient id="glow" cx=".3" cy=".2" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
</defs>
<rect width="512" height="512" ${round ? 'rx="112"' : ''} fill="url(#bg)"/>
<rect width="512" height="512" ${round ? 'rx="112"' : ''} fill="url(#glow)"/>
<g transform="translate(256 256) scale(${scale}) translate(-256 -256)" fill="none" stroke-linecap="round" stroke-linejoin="round">
<circle cx="256" cy="256" r="178" stroke="#FFF6E2" stroke-opacity=".2" stroke-width="34"/>
<path d="M256 78A178 178 0 1 1 78 256" stroke="#FFF6E2" stroke-width="34"/>
<circle cx="78" cy="256" r="17" fill="#2E2013" stroke="none"/>
<path d="M170 326V192l86 98 86-98v134" stroke="#FFF6E2" stroke-width="44"/>
</g>
</svg>`;

await writeFile(path.join(out, 'icon.svg'), logoSvg());
console.log('zapisano icon.svg');

const png = (svg, size) => sharp(Buffer.from(svg), { density: Math.ceil((72 * size) / 512) * 2 }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();
for (const [name, size, opts] of [
  ['icon-192.png', 192, {}],
  ['icon-512.png', 512, {}],
  ['icon-maskable-512.png', 512, { round: false, scale: 0.78 }],
  ['apple-touch-icon.png', 180, { round: false }],   // iOS sam zaokrągla rogi
]) {
  await writeFile(path.join(out, name), await png(logoSvg(opts), size));
  console.log('zapisano', name);
}
