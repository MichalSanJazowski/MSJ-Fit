// Generuje ikony PWA (PNG 192/512 + maskable 512) i icon.svg — bez zależności (zlib + własny rasteryzator).
// Uruchom: node tools/make-icons.js
import { deflateSync } from 'node:zlib';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../client/public/icons');
await mkdir(out, { recursive: true });

const BG = [15, 17, 21];
const ACCENT = [124, 92, 255];
const TEAL = [61, 214, 198];

function crc32(buf) {
  let c; const table = crc32.t ||= Array.from({ length: 256 }, (_, n) => { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  let crc = 0xffffffff;
  for (const b of buf) crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgba) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// Błyskawica w układzie 0..1 (środek 0.5)
const BOLT = [[0.56, 0.28], [0.40, 0.53], [0.50, 0.53], [0.44, 0.74], [0.62, 0.46], [0.52, 0.46]];
const inPoly = (x, y, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i]; const [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };

function sample(u, v, { maskable }) {
  // u,v ∈ [0,1]; zwraca [r,g,b,a] albo null
  const k = maskable ? 1 : 1; // pełny kolor tła
  const rr = 0.18; // zaokrąglenie rogów (tylko „any”)
  if (!maskable) {
    const dx = Math.max(Math.abs(u - 0.5) - (0.5 - rr), 0); const dy = Math.max(Math.abs(v - 0.5) - (0.5 - rr), 0);
    if (dx * dx + dy * dy > rr * rr) return null;
  }
  // zawartość: w strefie bezpiecznej 0.1..0.9 (maskable: 0.2..0.8)
  const s = maskable ? 0.62 : 0.8;
  const x = (u - 0.5) / s + 0.5; const y = (v - 0.5) / s + 0.5;
  const dx = x - 0.5; const dy = y - 0.5; const d = Math.hypot(dx, dy);
  let col = BG;
  const ringO = 0.43; const ringI = 0.33;
  if (d >= ringI && d <= ringO) {
    const ang = (Math.atan2(dy, dx) * 180) / Math.PI + 90; const a = (ang + 360) % 360; // 0° = góra, zgodnie z zegarem
    col = a <= 270 ? ACCENT : [38, 42, 51];
    if (a <= 270 && a > 215) col = TEAL;
  }
  if (inPoly(x, y, BOLT)) col = [242, 244, 247];
  return [...col.map((c) => c * k), 255];
}

for (const [name, size, maskable] of [['icon-192.png', 192, false], ['icon-512.png', 512, false], ['icon-maskable-512.png', 512, true]]) {
  const buf = Buffer.alloc(size * size * 4);
  const SS = 3;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const p = sample((x + (sx + 0.5) / SS) / size, (y + (sy + 0.5) / SS) / size, { maskable });
      if (p) { r += p[0]; g += p[1]; b += p[2]; a += 255; }
    }
    const n = SS * SS; const o = (y * size + x) * 4;
    const cov = a / (255 * n);
    buf[o] = cov ? r / (cov * n) : 0; buf[o + 1] = cov ? g / (cov * n) : 0; buf[o + 2] = cov ? b / (cov * n) : 0; buf[o + 3] = Math.round(cov * 255);
  }
  await writeFile(path.join(out, name), png(size, buf));
  console.log('zapisano', name);
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="92" fill="#0F1115"/>
<circle cx="256" cy="256" r="176" fill="none" stroke="#262A33" stroke-width="50"/>
<path d="M256 80A176 176 0 1 1 80 256" fill="none" stroke="#7C5CFF" stroke-width="50" stroke-linecap="butt" transform="rotate(0 256 256)"/>
<polygon points="${BOLT.map(([x, y]) => `${Math.round(((x - 0.5) / 0.8 + 0.5) * 512)},${Math.round(((y - 0.5) / 0.8 + 0.5) * 512)}`).join(' ')}" fill="#F2F4F7" transform="translate(0 0)"/></svg>`;
await writeFile(path.join(out, 'icon.svg'), svg);
console.log('zapisano icon.svg');
