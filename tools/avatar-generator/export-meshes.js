// Eksport siatek 3D sylwetek do przeglądarki (three.js): 8 wariantów (płeć × budowa) → client/public/avatars/3d/<płeć>-<budowa>.bin
//
//   node tools/avatar-generator/export-meshes.js              # wszystkie warianty
//   opcje: --only female-athletic   --out <katalog>
//
// Format .bin (little-endian), wysokość postaci znormalizowana do 1:
//   u32 magic 0x33445641 ('AV3D'), u32 nV, u32 nI, u32 nHV, u32 nHI, f32 H (wysokość w dm)
//   f32 pos[nV*3]   u8 color[nV*3] (sRGB: skóra/włosy/oczy)   u8 arm[nV] (maska ramion)   u16 idx[nI] (+ dopełnienia do 4 B)
//   f32 hairPos[nHV*3]   u16 hairIdx[nHI] (+ dopełnienie)      ← „czapka” włosów: bryła ponad skalpem
// Skórę/włosy/oczy kolorujemy per wierzchołek; ubranie i buty to strefy liczone w shaderze (czyste krawędzie), światło — PBR.
import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { BODY_TYPES } from './mesh.js';
import { prepare } from './prepare.js';
import { longHair } from './long-hair.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); if (i < 0) return d; const v = args[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (c0, c1, t) => [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, c0[2] + (c1[2] - c0[2]) * t];

const SKIN = [0.87, 0.65, 0.53];
const SHORTS = [0.13, 0.14, 0.19];
const TOP = [0.49, 0.36, 1.0];            // akcent aplikacji (#7C5CFF)
const SHOE = [0.93, 0.94, 0.97];
const SOLE = [0.16, 0.17, 0.2];
const HAIR = { male: [0.2, 0.13, 0.09], female: [0.36, 0.2, 0.1] };
const HAIR_THICKNESS = { male: 0.17, female: 0.21 };   // jednostki MakeHuman (dm): 1,7–2,1 cm

/** Waga włosów 0–1 względem oczu (te same reguły co w sprite'ach, ale z miękką krawędzią). */
function hairWeight(sex, x, y, z, eyeY, eyeZ) {
  const female = sex === 'female';
  const dy = y - eyeY;
  const dz = z - eyeZ;
  const top = smooth(-0.07, 0.07, dy - (0.45 + 0.9 * Math.max(0, dz + 0.1)));
  // Przód linii włosów: na skroniach (nad uchem) sięga do dz≈−0,9, wyżej coraz bardziej do przodu; uszu (dz −0,6…−1,2 przy dy<0,4) nie zakrywa.
  const edge = -1.25 + 1.35 * smooth(0.1, 0.8, dy);
  // Dół włosów: mężczyźni — krótko, tył do karku; kobiety — długie do łopatek.
  const ax = Math.abs(x);
  // kobiety: „czapka” kończy się przy karku — długą część robi osobna siatka (long-hair.js)
  const lower = female ? -0.75 : -1.05 + 0.25 * Math.min(1, Math.max(0, (dz + 1.2) / 1.2));
  const back = smooth(-0.07, 0.07, edge - dz) * smooth(-0.1, 0.1, 1.05 - ax) * smooth(-0.12, 0.12, dy - lower);
  return Math.max(top, back);
}

function vertexColor(sex, m, i, H, eyeC) {
  const x = m.verts[i * 3], y = m.verts[i * 3 + 1], z = m.verts[i * 3 + 2];
  if (m.extras.eye[i] > 0.5) {
    // Oko: twardówka, tęczówka i źrenica po stronie „do przodu”.
    const c = eyeC.reduce((b, e) => (Math.abs(e[0] - x) < Math.abs(b[0] - x) ? e : b));
    const q = [x - c[0], y - c[1], z - c[2]];
    const r = Math.hypot(...q) || 1;
    const fz = q[2] / r;
    return { color: fz > 0.965 ? [0.03, 0.03, 0.04] : fz > 0.82 ? [0.2, 0.36, 0.5] : [0.95, 0.94, 0.92], hair: 0 };
  }
  let c = SKIN;
  const hw = hairWeight(sex, x, y, z, eyeC.eyeY, eyeC.eyeZ);
  c = mix(c, HAIR[sex], smooth(0.35, 0.65, hw));
  // Rysy twarzy: brwi (nad oczami, od wewnętrznego kącika po skroń) i usta (pod nosem) — jednostki w dm, jak reszta reguł.
  const dyE = y - eyeC.eyeY, dzE = z - eyeC.eyeZ;
  const front = smooth(-0.05, 0.15, dzE);
  const brow = smooth(0.2, 0.235, dyE) * (1 - smooth(0.285, 0.32, dyE)) * smooth(0.08, 0.14, Math.abs(x)) * (1 - smooth(0.56, 0.64, Math.abs(x))) * front;
  c = mix(c, HAIR[sex].map((v) => v * 0.85), brow * 0.75);
  const lip = smooth(-0.86, -0.81, dyE) * (1 - smooth(-0.7, -0.65, dyE)) * (1 - smooth(0.14, 0.2, Math.abs(x))) * smooth(0.05, 0.25, dzE);
  c = mix(c, sex === 'female' ? [0.78, 0.33, 0.36] : [0.72, 0.4, 0.38], lip * 0.55);
  return { color: c, hair: hw };
}

async function build(sex, type) {
  const m = await prepare(sex, type);
  const H = m.height;
  const eyeC = m.eyes;
  eyeC.eyeY = (eyeC[0][1] + eyeC[1][1]) / 2;
  eyeC.eyeZ = (eyeC[0][2] + eyeC[1][2]) / 2;

  // Zwarta lista użytych wierzchołków.
  const used = new Map();
  const order = [];
  const use = (i) => { if (!used.has(i)) { used.set(i, order.length); order.push(i); } return used.get(i); };
  const idx = Array.from(m.tris, use);
  if (order.length > 65535) throw new Error('Za dużo wierzchołków na u16');

  const pos = new Float32Array(order.length * 3);
  const col = new Uint8Array(order.length * 3);
  const hw = new Float32Array(order.length);
  const arm = new Uint8Array(order.length);
  order.forEach((src, k) => {
    pos[k * 3] = m.verts[src * 3] / H; pos[k * 3 + 1] = m.verts[src * 3 + 1] / H; pos[k * 3 + 2] = m.verts[src * 3 + 2] / H;
    const { color, hair } = vertexColor(sex, m, src, H, eyeC);
    hw[k] = hair;
    arm[k] = m.extras.arm[src] > 0.5 ? 1 : 0;
    for (let j = 0; j < 3; j++) col[k * 3 + j] = Math.round(Math.min(1, Math.max(0, color[j])) * 255);
  });

  // „Czapka” włosów: trójkąty skalpu (bez oczu) przesunięte wzdłuż normalnych — daje objętość na sylwetce.
  const hUsed = new Map();
  const hOrder = [];
  const hIdx = [];
  const hUse = (i) => { if (!hUsed.has(i)) { hUsed.set(i, hOrder.length); hOrder.push(i); } return hUsed.get(i); };
  for (let t = 0; t < m.tris.length; t += 3) {
    const [a, b, c] = [m.tris[t], m.tris[t + 1], m.tris[t + 2]];
    if ([a, b, c].some((v) => m.extras.eye[v] > 0.5)) continue;
    const w = [a, b, c].map((v) => hw[used.get(v)]);
    if (Math.min(...w) >= 0.2) hIdx.push(hUse(a), hUse(b), hUse(c));
  }
  const extra = sex === 'female' ? longHair(m, eyeC.eyeY) : { pos: [], idx: [] };
  const hPos = new Float32Array(hOrder.length * 3 + extra.pos.length);
  hOrder.forEach((src, k) => {
    const w = hw[used.get(src)];
    const off = HAIR_THICKNESS[sex] * smooth(0.2, 0.9, w);
    for (let j = 0; j < 3; j++) hPos[k * 3 + j] = (m.verts[src * 3 + j] + m.normals[src * 3 + j] * off) / H;
  });
  // siatka długich włosów (jednostki siatki → znormalizowane H)
  extra.pos.forEach((v, k) => { hPos[hOrder.length * 3 + k] = v / H; });
  const hBase = hOrder.length;
  extra.idx.forEach((v) => hIdx.push(hBase + v));
  if (hBase + extra.pos.length / 3 > 65535) throw new Error('Za dużo wierzchołków włosów na u16');

  const pad4 = (n) => (4 - (n % 4)) % 4;
  const idxBytes = idx.length * 2, hIdxBytes = hIdx.length * 2;
  const total = 24 + pos.byteLength + col.length + pad4(col.length) + arm.length + pad4(arm.length) + idxBytes + pad4(idxBytes) + hPos.byteLength + hIdxBytes + pad4(hIdxBytes);
  const buf = Buffer.alloc(total);
  let o = 0;
  [0x33445641, order.length, idx.length, hOrder.length + extra.pos.length / 3, hIdx.length].forEach((v) => { buf.writeUInt32LE(v, o); o += 4; });
  buf.writeFloatLE(H, o); o += 4;                       // wysokość modelu w jednostkach MakeHuman (dm) — do reguł stref w shaderze
  Buffer.from(pos.buffer).copy(buf, o); o += pos.byteLength;
  Buffer.from(col.buffer).copy(buf, o); o += col.length + pad4(col.length);
  Buffer.from(arm.buffer).copy(buf, o); o += arm.length + pad4(arm.length);
  idx.forEach((v, k) => buf.writeUInt16LE(v, o + k * 2)); o += idxBytes + pad4(idxBytes);
  Buffer.from(hPos.buffer).copy(buf, o); o += hPos.byteLength;
  hIdx.forEach((v, k) => buf.writeUInt16LE(v, o + k * 2)); o += hIdxBytes + pad4(hIdxBytes);
  return { buf, stats: { verts: order.length, tris: idx.length / 3, hairVerts: hOrder.length, hairTris: hIdx.length / 3, bytes: total } };
}

const out = path.resolve(opt('out', path.join(root, 'client/public/avatars/3d')));
await mkdir(out, { recursive: true });
const only = opt('only', null);
for (const sex of ['male', 'female']) {
  for (const type of Object.keys(BODY_TYPES)) {
    if (only && only !== `${sex}-${type}`) continue;
    const { buf, stats } = await build(sex, type);
    await writeFile(path.join(out, `${sex}-${type}.bin`), buf);
    console.log(`${sex}-${type}: ${stats.verts} wierzchołków, ${stats.tris} trójkątów, włosy ${stats.hairTris} trójkątów, ${(stats.bytes / 1024).toFixed(0)} KB`);
  }
}
