// Generator sprite'ów avatara: model MakeHuman (CC0) → 8 wariantów × 36 klatek (obrót co 10°) → paski WebP 7200×400.
//
//   node tools/avatar-generator/build-avatars.js              # buduje wszystkie 8 plików do client/public/avatars/
//   node tools/avatar-generator/build-avatars.js --preview    # tylko podgląd (arkusz kontaktowy PNG) do podanej ścieżki
//   opcje: --only female-athletic   --out <katalog>   --preview <plik.png>
//
// Pierwsze uruchomienie pobiera siatkę i morfy z repozytorium MakeHuman do tools/avatar-generator/.cache (~5 MB).
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { buildBody, BODY_TYPES, BODY_VERTS } from './mesh.js';
import { computeNormals, renderFrame } from './render.js';
import { poseArms, makeShader } from './look.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); if (i < 0) return d; const v = args[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };

export const FRAMES = 72, FW = 200, FH = 400, SS = 3;
const W = FW * SS, H = FH * SS;

/** Gotowa siatka wariantu: opuszczone ramiona, wyśrodkowana, stopy na y=0. */
async function prepare(sex, type) {
  const body = await buildBody({ sex, ...BODY_TYPES[type] });
  const { verts, tris } = body;
  const arm = poseArms(body, BODY_VERTS);
  const nv = verts.length / 3;
  let ymin = Infinity, ymax = -Infinity;
  for (let i = 0; i < BODY_VERTS; i++) { ymin = Math.min(ymin, verts[i * 3 + 1]); ymax = Math.max(ymax, verts[i * 3 + 1]); }
  let zs = 0, zc = 0;
  for (let i = 0; i < BODY_VERTS; i++) { const f = (verts[i * 3 + 1] - ymin) / (ymax - ymin); if (f > 0.25 && f < 0.8) { zs += verts[i * 3 + 2]; zc++; } }
  const zmid = zs / zc;
  for (let i = 0; i < nv; i++) { verts[i * 3 + 1] -= ymin; verts[i * 3 + 2] -= zmid; }
  const eye = new Float32Array(nv);
  const sums = { l: [0, 0, 0, 0], r: [0, 0, 0, 0] };
  for (const i of body.eye) {
    eye[i] = 1;
    const c = sums[verts[i * 3] > 0 ? 'l' : 'r'];
    for (let k = 0; k < 3; k++) c[k] += verts[i * 3 + k];
    c[3]++;
  }
  const eyes = Object.values(sums).map((c) => [c[0] / c[3], c[1] / c[3], c[2] / c[3]]);
  return { verts, tris, normals: computeNormals(verts, tris), height: ymax - ymin, extras: { arm, eye }, eyes };
}

let SCALE = null;
async function scaleFor() {
  if (!SCALE) SCALE = (H * 0.955) / (await prepare('male', 'average')).height; // jedna skala dla wszystkich wariantów
  return SCALE;
}

async function frameBuffer(mesh, sex, k) {
  const scale = await scaleFor();
  const rgba = renderFrame(mesh, (k * 2 * Math.PI) / FRAMES, { w: W, h: H, scale, cx: W / 2, cy: H * 0.98 }, makeShader(sex, mesh.height, mesh.eyes));
  return sharp(Buffer.from(rgba.buffer), { raw: { width: W, height: H, channels: 4 } })
    .resize(FW, FH, { kernel: 'lanczos3' }).raw().toBuffer();
}

async function buildSprite(sex, type, outDir) {
  const mesh = await prepare(sex, type);
  const sheet = Buffer.alloc(FW * FRAMES * FH * 4);
  for (let k = 0; k < FRAMES; k++) {
    const f = await frameBuffer(mesh, sex, k);
    for (let y = 0; y < FH; y++) f.copy(sheet, (y * FW * FRAMES + k * FW) * 4, y * FW * 4, (y + 1) * FW * 4);
  }
  const file = path.join(outDir, `${sex}-${type}.webp`);
  await sharp(sheet, { raw: { width: FW * FRAMES, height: FH, channels: 4 } }).webp({ quality: 78, alphaQuality: 85, effort: 4 }).toFile(file);
  return file;
}

async function preview(file) {
  const types = Object.keys(BODY_TYPES);
  const angles = [0, 18, 36, 54];
  const sexes = ['male', 'female'];
  const cols = types.length * angles.length;
  const sheet = Buffer.alloc(FW * cols * FH * sexes.length * 4);
  let r = 0;
  for (const sex of sexes) {
    let c = 0;
    for (const type of types) {
      const mesh = await prepare(sex, type);
      for (const k of angles) {
        const f = await frameBuffer(mesh, sex, k);
        for (let y = 0; y < FH; y++) f.copy(sheet, ((r * FH + y) * FW * cols + c * FW) * 4, y * FW * 4, (y + 1) * FW * 4);
        c++;
      }
    }
    r++;
  }
  await sharp(sheet, { raw: { width: FW * cols, height: FH * sexes.length, channels: 4 } })
    .flatten({ background: '#eef0f6' }).png().toFile(file);
}

/** Powiększona głowa (do strojenia twarzy/włosów): 2 płcie × 4 kąty. */
async function headPreview(file) {
  const Z = 4.2, w = 360, h = 360;
  const cols = 4, sexes = ['male', 'female'];
  const sheet = Buffer.alloc(w * cols * h * sexes.length * 4);
  const scale = (await scaleFor()) * Z;
  for (let r = 0; r < sexes.length; r++) {
    const sex = sexes[r];
    const mesh = await prepare(sex, 'average');
    for (let c = 0; c < cols; c++) {
      const view = { w: w * 2, h: h * 2, scale: scale * 2 / SS * 0 + scale, cx: w, cy: h + mesh.height * scale * 0.93 - h * 0.1 };
      const rgba = renderFrame(mesh, [0, 0.35, 1.2, Math.PI / 2][c], view, makeShader(sex, mesh.height, mesh.eyes));
      const f = await sharp(Buffer.from(rgba.buffer), { raw: { width: w * 2, height: h * 2, channels: 4 } }).resize(w, h).raw().toBuffer();
      for (let y = 0; y < h; y++) f.copy(sheet, ((r * h + y) * w * cols + c * w) * 4, y * w * 4, (y + 1) * w * 4);
    }
  }
  await sharp(sheet, { raw: { width: w * cols, height: h * sexes.length, channels: 4 } }).flatten({ background: '#eef0f6' }).png().toFile(file);
}

const headTo = opt('head', false);
if (headTo) { await headPreview(headTo); console.log('Głowa:', headTo); process.exit(0); }
const previewTo = opt('preview', false);
if (previewTo) {
  await preview(typeof previewTo === 'string' ? previewTo : 'avatar-preview.png');
  console.log('Podgląd zapisany:', previewTo);
} else {
  const out = path.resolve(opt('out', path.join(root, 'client/public/avatars')));
  await mkdir(out, { recursive: true });
  const only = opt('only', null);
  for (const sex of ['male', 'female']) for (const type of Object.keys(BODY_TYPES)) {
    if (only && only !== `${sex}-${type}`) continue;
    const t0 = Date.now();
    console.log(`${sex}-${type}: ${await buildSprite(sex, type, out)} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  }
}
