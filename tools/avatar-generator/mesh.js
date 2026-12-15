// Siatka ciała MakeHuman (CC0) + morfy (targety) → pozycje wierzchołków dla wybranej płci/budowy.
// Źródła pobieramy z oficjalnego repozytorium MakeHuman do .cache/ (poza gitem).
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const CACHE = path.join(here, '.cache');
const RAW = 'https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data';
export const BODY_VERTS = 13380; // wierzchołki grupy „body”; dalej: pomocnicze (oczy, zęby, stawy…) — też morfujemy

const exists = (f) => access(f).then(() => true, () => false);

async function download(rel, dest) {
  if (await exists(dest)) return;
  await mkdir(path.dirname(dest), { recursive: true });
  const res = await fetch(`${RAW}/${rel}`);
  if (!res.ok) throw new Error(`Pobieranie ${rel}: HTTP ${res.status}`);
  await writeFile(dest, Buffer.from(await res.arrayBuffer()));
}

const level = (v) => ({ min: Math.max(0, 0.5 - v) * 2, max: Math.max(0, v - 0.5) * 2, average: Math.max(0, 1 - Math.abs(v - 0.5) * 2) });

/** Lista plików targetów (i wag) dla płci, mięśni (0–1, 0.5 = przeciętne) i wagi (0–1, 0.5 = przeciętna). */
function macroTargets(sex, muscle, weight) {
  const out = [{ file: `caucasian-${sex}-young.target`, w: 1 }];
  const m = level(muscle);
  const w = level(weight);
  for (const mk of ['min', 'average', 'max']) {
    for (const wk of ['min', 'average', 'max']) {
      const f = m[mk] * w[wk];
      if (f > 1e-4 && !(mk === 'average' && wk === 'average')) {
        out.push({ file: `universal-${sex}-young-${mk}muscle-${wk}weight.target`, w: f });
      }
    }
  }
  return out;
}

let baseMesh = null;
const JOINTS = ['joint-l-shoulder', 'joint-l-elbow', 'joint-l-hand', 'joint-r-shoulder', 'joint-r-elbow', 'joint-r-hand'];
/** Wczytuje base.obj: wszystkie wierzchołki (morfy dotyczą też stawów), ściany body + oczy, indeksy stawów. */
export async function loadBase() {
  if (baseMesh) return baseMesh;
  const objPath = path.join(CACHE, 'base.obj');
  await download('3dobjs/base.obj', objPath);
  const lines = (await readFile(objPath, 'utf8')).split('\n');
  const all = [];
  const tris = [];
  const joints = {};
  const eye = new Set();
  let group = '';
  for (const l of lines) {
    if (l.startsWith('v ')) { const p = l.split(' '); all.push(+p[1], +p[2], +p[3]); }
    else if (l.startsWith('g ')) group = l.slice(2).trim();
    else if (l.startsWith('f ')) {
      const idx = l.trim().split(/\s+/).slice(1).map((t) => parseInt(t, 10) - 1);
      if (group === 'body' || group === 'helper-l-eye' || group === 'helper-r-eye') {
        for (let i = 1; i + 1 < idx.length; i++) tris.push(idx[0], idx[i], idx[i + 1]);
        if (group !== 'body') idx.forEach((i) => eye.add(i));
      } else if (JOINTS.includes(group)) (joints[group] ||= new Set()).add(...idx) && idx.forEach((i) => joints[group].add(i));
    }
  }
  baseMesh = { verts: Float32Array.from(all), tris: Uint32Array.from(tris), joints: Object.fromEntries(Object.entries(joints).map(([k, v]) => [k, [...v]])), eye: [...eye] };
  return baseMesh;
}

const targetCache = new Map();
async function loadTarget(file) {
  if (!targetCache.has(file)) {
    const p = path.join(CACHE, 'targets', file);
    await download(`targets/macrodetails/${file}`, p);
    const rows = [];
    for (const l of (await readFile(p, 'utf8')).split('\n')) {
      if (!l || l[0] === '#') continue;
      const [i, x, y, z] = l.trim().split(/\s+/);
      rows.push([+i, +x, +y, +z]);
    }
    targetCache.set(file, rows);
  }
  return targetCache.get(file);
}

/** Zmorfowane pozycje wierzchołków (kopia). */
export async function buildBody({ sex, muscle, weight }) {
  const base = await loadBase();
  const verts = Float32Array.from(base.verts);
  for (const { file, w } of macroTargets(sex, muscle, weight)) {
    for (const [i, x, y, z] of await loadTarget(file)) {
      verts[i * 3] += x * w; verts[i * 3 + 1] += y * w; verts[i * 3 + 2] += z * w;
    }
  }
  const center = (idx) => { const c = [0, 0, 0]; for (const i of idx) for (let k = 0; k < 3; k++) c[k] += verts[i * 3 + k] / idx.length; return c; };
  const joints = Object.fromEntries(Object.entries(base.joints).map(([k, v]) => [k, center(v)]));
  return { verts, tris: base.tris, joints, eye: base.eye };
}

/** Parametry budowy → muscle/weight (skala MakeHuman). */
// Wartości poza 0–1 wyolbrzymiają morf (targety są liniowe) — dzięki temu różnice między budowami są czytelne w małej ramce.
export const BODY_TYPES = {
  slim: { muscle: 0.3, weight: -0.25 },      // ektomorfik: szczupły, długie kończyny
  average: { muscle: 0.62, weight: 0.45 },   // sportowa „zwykła” sylwetka
  athletic: { muscle: 1.6, weight: 0.35 },   // mezomorfik: szerokie barki, wyraźna muskulatura
  heavy: { muscle: 0.35, weight: 1.6 },      // endomorfik: nadwaga
};
