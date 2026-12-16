// Optymalizuje modele postaci z „Body models/” (Meshy, ~45 MB / 700 tys. trójkątów każdy) do wersji na web (~1–2 MB):
//  • upraszcza siatkę (meshopt, z zachowaniem szwów UV i normalnych), normalizuje: stopy na y=0, środek w osi, wysokość = 1,
//  • zmniejsza tekstury (kolor 1024, normalne 1024, metaliczność/chropowatość 512) i zapisuje jako WebP,
//  • kwantyzuje i kompresuje siatkę (EXT_meshopt_compression) — klient dekoduje ją MeshoptDecoderem z three.js.
// Użycie:  node tools/avatar-generator/optimize-glb.js ["Body models"] [client/public/avatars/3d] [--tris=30000]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune, quantize, textureCompress, weld, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const args = process.argv.slice(2);
const flag = (n, d) => Number((args.find((a) => a.startsWith(`--${n}=`)) || '').split('=')[1]) || d;
const pos = args.filter((a) => !a.startsWith('--'));
const SRC = path.resolve(pos[0] || 'Body models');
const OUT = path.resolve(pos[1] || 'client/public/avatars/3d');
const arg = (n) => (args.find((a) => a.startsWith(`--${n}=`)) || '').split('=')[1];
const TARGET_TRIS = arg('tris') !== undefined ? Number(arg('tris')) : 200000;   // 0 = bez upraszczania (do porównań z oryginałem)
const COLOR_TEX = flag('color', 2048);   // rozdzielczość tekstury koloru
const NORMAL_TEX = flag('normal', 2048); // … normalnych
const MR_TEX = flag('mr', 1024);          // … metaliczność/chropowatość
const QUALITY = flag('quality', 90);     // jakość WebP
const UV_WEIGHT = flag('uvw', 12);          // jak mocno upraszczanie chroni szwy UV (mniej artefaktów na teksturze)
const ONLY = (args.find((a) => a.startsWith('--only=')) || '').split('=')[1];

// plik źródłowy (fragment nazwy) → klucz modelu w aplikacji. Pliki bez dopasowania (np. stare krótkowłose kobiety) są pomijane.
const MAP = [
  [/Slim_Male/i, 'male-slim'],
  [/Average_Male/i, 'male-average'],
  [/Athletic_Male/i, 'male-athletic'],
  [/Plus_Size_Male/i, 'male-heavy'],
  [/Slim_Woman_Long/i, 'female-slim'],
  [/Average_Woman_Long/i, 'female-average'],
  [/Muscular_Athletic_Female/i, 'female-athletic'],   // zastąpił Athletic_Woman_Long (pliki z tą nazwą są pomijane)
  [/Plus_Size_Female/i, 'female-heavy'],
];
const done = new Set();   // ten sam model bywa w folderze dwa razy (różne nazwy) — przetwarzamy raz

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
fs.mkdirSync(OUT, { recursive: true });

/** Upraszcza prymityw (indeksowany, po weld) i przepisuje atrybuty bez nieużywanych wierzchołków. */
function simplifyPrimitive(doc, prim) {
  const pos = prim.getAttribute('POSITION'), nor = prim.getAttribute('NORMAL'), uv = prim.getAttribute('TEXCOORD_0');
  const P = pos.getArray(), N = nor.getArray(), T = uv.getArray();
  const n = pos.getCount();
  const indices = new Uint32Array(prim.getIndices().getArray());
  // atrybuty brane pod uwagę przy upraszczaniu: normalne i UV (UV mocniej — chronią teksturę)
  const attrs = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) attrs.set([N[i * 3], N[i * 3 + 1], N[i * 3 + 2], T[i * 2], T[i * 2 + 1]], i * 5);
  const targetIdx = Math.floor(TARGET_TRIS * 3);
  const [simp, err] = MeshoptSimplifier.simplifyWithAttributes(indices, P, 3, attrs, 5, [1.0, 1.0, 1.0, UV_WEIGHT, UV_WEIGHT], null, targetIdx, 0.02, ['Sparse']);
  // kompaktowanie: tylko używane wierzchołki, w kolejności pierwszego użycia
  const used = new Map();
  const newIdx = new Uint32Array(simp.length);
  const order = [];
  for (let i = 0; i < simp.length; i++) {
    const v = simp[i];
    let k = used.get(v);
    if (k === undefined) { k = order.length; used.set(v, k); order.push(v); }
    newIdx[i] = k;
  }
  const m = order.length;
  const P2 = new Float32Array(m * 3), N2 = new Float32Array(m * 3), T2 = new Float32Array(m * 2);
  order.forEach((v, k) => {
    P2.set(P.subarray(v * 3, v * 3 + 3), k * 3);
    N2.set(N.subarray(v * 3, v * 3 + 3), k * 3);
    T2.set(T.subarray(v * 2, v * 2 + 2), k * 2);
  });
  pos.setArray(P2); nor.setArray(N2); uv.setArray(T2);
  prim.getIndices().setArray(m <= 65535 ? new Uint16Array(newIdx) : newIdx);
  return { tris: simp.length / 3, verts: m, err };
}

/** Stopy na y=0, wyśrodkowanie w osiach x/z, wysokość = 1. */
function normalize(prim) {
  const pos = prim.getAttribute('POSITION');
  const a = pos.getArray();
  let minY = Infinity, maxY = -Infinity, minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < a.length; i += 3) {
    minX = Math.min(minX, a[i]); maxX = Math.max(maxX, a[i]);
    minY = Math.min(minY, a[i + 1]); maxY = Math.max(maxY, a[i + 1]);
    minZ = Math.min(minZ, a[i + 2]); maxZ = Math.max(maxZ, a[i + 2]);
  }
  const s = 1 / (maxY - minY), cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  for (let i = 0; i < a.length; i += 3) { a[i] = (a[i] - cx) * s; a[i + 1] = (a[i + 1] - minY) * s; a[i + 2] = (a[i + 2] - cz) * s; }
  pos.setArray(a);
  return { width: (maxX - minX) * s, depth: (maxZ - minZ) * s };
}

for (const file of fs.readdirSync(SRC).filter((f) => f.toLowerCase().endsWith('.glb'))) {
  const hit = MAP.find(([re]) => re.test(file));
  if (!hit) { console.warn('pominięto (brak mapowania):', file); continue; }
  const key = hit[1];
  if (ONLY && key !== ONLY) continue;
  if (done.has(key)) { console.log(`pominięto duplikat ${key}:`, file); continue; }
  done.add(key);
  const t0 = Date.now();
  const doc = await io.read(path.join(SRC, file));
  const root = doc.getRoot();
  // jedna siatka, jeden prymityw
  const prim = root.listMeshes()[0].listPrimitives()[0];
  const before = prim.getIndices() ? prim.getIndices().getCount() / 3 : prim.getAttribute('POSITION').getCount() / 3;

  await doc.transform(weld({ tolerance: 1e-6 }));
  const r = TARGET_TRIS > 0 ? simplifyPrimitive(doc, prim) : { tris: before, verts: prim.getAttribute('POSITION').getCount() };
  const dim = normalize(prim);
  // normalne po uproszczeniu zostają z oryginału (interpolowane przez simplifier); nie przeliczamy ich — tekstura normalnych ich oczekuje.

  // Materiał: zostaje PBR z teksturami; usuwamy metaliczność ustawioną przez generator (skóra/ubranie nie są metalem).
  for (const mat of root.listMaterials()) { mat.setMetallicFactor(0); }

  await doc.transform(
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [COLOR_TEX, COLOR_TEX], slots: /^baseColorTexture$/, quality: QUALITY }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [NORMAL_TEX, NORMAL_TEX], slots: /^normalTexture$/, quality: QUALITY }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [MR_TEX, MR_TEX], slots: /^(metallicRoughness|occlusion|emissive)Texture$/, quality: QUALITY }),
    dedup(), prune(),
    quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14 }),
  );
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });

  const out = path.join(OUT, `${key}.glb`);
  await io.write(out, doc);
  const mb = (fs.statSync(out).size / 1e6).toFixed(2);
  console.log(`${key.padEnd(16)} ${before} → ${r.tris} tri  ${(r.verts)} wierzch.  szer. ${dim.width.toFixed(3)}  gł. ${dim.depth.toFixed(3)}  ${mb} MB  (${((Date.now() - t0) / 1000).toFixed(1)} s)  ← ${file}`);
}
