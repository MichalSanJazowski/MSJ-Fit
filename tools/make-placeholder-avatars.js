// Generuje tymczasowe paski 36 klatek (SVG) dla 8 wariantów sylwetki — placeholder do czasu podstawienia
// prawdziwych grafik MakeHuman (client/public/avatars/{male,female}-{slim,average,athletic,heavy}.webp).
// Komponent <msj-avatar> sam preferuje .webp, jeśli istnieje. Uruchom: node tools/make-placeholder-avatars.js
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../client/public/avatars');
await mkdir(out, { recursive: true });

const FRAMES = 36; const W = 200; const H = 400; const CX = 100;
const SKIN = '#E0AC83'; const SKIN_D = '#C98F66'; const HAIR = '#3B2B22'; const SHIRT = '#7C5CFF'; const SHIRT_D = '#5E43D6'; const SHORTS = '#22252E';

const BASE = {
  male:   { sh: [44, 22], ch: [40, 25], wa: [33, 21], hi: [35, 22], leg: 16, legOff: 17, head: [23, 26] },
  female: { sh: [37, 18], ch: [35, 23], wa: [27, 18], hi: [39, 23], leg: 15, legOff: 17, head: [22, 25] },
};
const TYPE = {
  slim:     { sh: 0.88, ch: 0.85, wa: 0.85, hi: 0.88, d: 0.9, arm: 0.85, leg: 0.88 },
  average:  { sh: 1, ch: 1, wa: 1, hi: 1, d: 1, arm: 1, leg: 1 },
  athletic: { sh: 1.15, ch: 1.15, wa: 0.97, hi: 1.02, d: 1.08, arm: 1.3, leg: 1.12 },
  heavy:    { sh: 1.08, ch: 1.3, wa: 1.6, hi: 1.35, d: 1.4, arm: 1.35, leg: 1.3 },
};

const f = (n) => Math.round(n * 10) / 10;
const proj = (a, b, th) => Math.sqrt((a * Math.cos(th)) ** 2 + (b * Math.sin(th)) ** 2);

function frame(sex, type, th) {
  const B = BASE[sex]; const T = TYPE[type];
  const prof = (k) => [B[k][0] * T[k], B[k][1] * T[k] * T.d];
  const sh = prof('sh'); const ch = prof('ch'); const wa = prof('wa'); const hi = prof('hi');
  const legR = B.leg * T.leg; const legOff = B.legOff * Math.max(1, T.hi * 0.95);
  const armR = 8.5 * T.arm; const armOff = sh[0] + armR * 0.6;
  const front = Math.cos(th) >= 0;
  const parts = [];

  // torso: plasterki od ramion do bioder
  const prof2 = [[104, sh], [128, ch], [178, wa], [212, hi], [236, hi]];
  const at = (y) => { for (let i = 0; i < prof2.length - 1; i++) { const [y0, p0] = prof2[i]; const [y1, p1] = prof2[i + 1]; if (y <= y1) { const t = (y - y0) / (y1 - y0); return [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t]; } } return hi; };
  const left = []; const right = [];
  for (let y = 104; y <= 236; y += 4) {
    let [a, b] = at(y);
    if (sex === 'female' && y > 128 && y < 150) { a += 2; b += 4 * Math.sin((y - 128) / 22 * Math.PI) * (front ? 1 : 0.3); }
    const w = proj(a, b, th);
    left.push(`${f(CX - w)},${y}`); right.unshift(`${f(CX + w)},${y}`);
  }
  const torsoShirt = `<polygon points="${left.join(' ')} ${right.join(' ')}" fill="${SHIRT}" stroke="${SHIRT_D}" stroke-width="1.5"/>`;
  // spodenki (od y=212)
  const sLeft = []; const sRight = [];
  for (let y = 208; y <= 252; y += 4) { const [a, b] = at(Math.min(y, 236)); const w = proj(a, b, th) + (y > 236 ? 0 : 0.5); sLeft.push(`${f(CX - w)},${y}`); sRight.unshift(`${f(CX + w)},${y}`); }
  const shorts = `<polygon points="${sLeft.join(' ')} ${sRight.join(' ')}" fill="${SHORTS}"/>`;

  // kończyny z głębią (z): bliższe rysujemy później
  const limbs = [];
  for (const s of [-1, 1]) {
    const x0 = s * legOff;
    limbs.push({ z: x0 * Math.sin(th), svg: () => {
      const x = CX + x0 * Math.cos(th); const w = proj(legR, legR * 0.95, th);
      return `<path d="M${f(x - w)} 240 L${f(x - w * 0.8)} 372 L${f(x + w * 0.8)} 372 L${f(x + w)} 240 Z" fill="${SKIN}" stroke="${SKIN_D}" stroke-width="1"/>
        <path d="M${f(x - w)} 240 L${f(x - w * 0.95)} 285 L${f(x + w * 0.95)} 285 L${f(x + w)} 240 Z" fill="${SHORTS}"/>
        <ellipse cx="${f(x + Math.sin(th) * 4)}" cy="378" rx="${f(w * 0.95 + 4 * Math.abs(Math.sin(th)))}" ry="7" fill="#EDEFF3" stroke="#B9BECA" stroke-width="1"/>`; } });
    const ax = s * armOff;
    limbs.push({ z: ax * Math.sin(th) + (Math.abs(Math.sin(th)) < 0.15 ? s * 0.01 : 0), svg: () => {
      const x = CX + ax * Math.cos(th); const w = proj(armR, armR * 0.95, th);
      return `<path d="M${f(x - w)} 108 L${f(x - w * 0.75)} 205 L${f(x + w * 0.75)} 205 L${f(x + w)} 108 Z" fill="${SKIN}" stroke="${SKIN_D}" stroke-width="1"/>
        <path d="M${f(x - w * 1.15)} 106 L${f(x - w * 1.05)} 150 L${f(x + w * 1.05)} 150 L${f(x + w * 1.15)} 106 Z" fill="${SHIRT}" stroke="${SHIRT_D}" stroke-width="1"/>
        <circle cx="${f(x)}" cy="210" r="${f(w * 0.85)}" fill="${SKIN}" stroke="${SKIN_D}" stroke-width="1"/>`; } });
  }
  limbs.sort((p, q) => p.z - q.z);
  const behind = limbs.filter((l) => l.z < 0).map((l) => l.svg()).join('');
  const inFront = limbs.filter((l) => l.z >= 0).map((l) => l.svg()).join('');

  // szyja i głowa
  const neckW = proj(10 * T.arm ** 0.5, 9, th);
  const neck = `<rect x="${f(CX - neckW)}" y="82" width="${f(neckW * 2)}" height="26" fill="${SKIN_D}"/>`;
  const hx = proj(B.head[0], B.head[1], th);
  const head = `<ellipse cx="${CX}" cy="56" rx="${f(hx)}" ry="${B.head[1] + 4}" fill="${SKIN}" stroke="${SKIN_D}" stroke-width="1"/>`
    + (front
      ? `<path d="M${f(CX - hx)} 52 Q${CX} ${sex === 'female' ? 14 : 22} ${f(CX + hx)} 52 Q${f(CX + hx * 0.7)} 36 ${CX} 34 Q${f(CX - hx * 0.7)} 36 ${f(CX - hx)} 52Z" fill="${HAIR}"/>
         <ellipse cx="${f(CX + Math.sin(th) * (B.head[1] - 2))}" cy="60" rx="${f(3 + 2 * Math.cos(th))}" ry="4" fill="${SKIN_D}"/>
         <circle cx="${f(CX + Math.sin(th) * 12 - 8 * Math.cos(th))}" cy="52" r="2" fill="#2a2a2a"/><circle cx="${f(CX + Math.sin(th) * 12 + 8 * Math.cos(th))}" cy="52" r="2" fill="#2a2a2a"/>`
      : `<ellipse cx="${CX}" cy="54" rx="${f(hx + 0.5)}" ry="${B.head[1] + 3}" fill="${HAIR}"/>`)
    + (sex === 'female' ? `<ellipse cx="${CX}" cy="${front ? 74 : 80}" rx="${f(hx * 0.9)}" ry="12" fill="${HAIR}" opacity="${front ? 0.0 : 1}"/>` : '');
  parts.push(behind, torsoShirt, shorts, neck, head, inFront);
  return parts.join('');
}

for (const sex of ['male', 'female']) for (const type of Object.keys(TYPE)) {
  const frames = [];
  for (let i = 0; i < FRAMES; i++) frames.push(`<g transform="translate(${i * W} 0)">${frame(sex, type, (i * 10 * Math.PI) / 180)}</g>`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${FRAMES * W}" height="${H}" viewBox="0 0 ${FRAMES * W} ${H}"><desc>Placeholder ${sex}-${type}: podmień na .webp z MakeHuman</desc>${frames.join('')}</svg>`;
  await writeFile(path.join(out, `${sex}-${type}.svg`), svg);
  console.log(`${sex}-${type}.svg`, Math.round(svg.length / 1024), 'KB');
}
