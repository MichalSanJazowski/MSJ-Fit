// Gotowa siatka wariantu (płeć × budowa): morfy MakeHuman, opuszczone ramiona, wyśrodkowana, stopy na y = 0.
import { buildBody, BODY_TYPES, BODY_VERTS } from './mesh.js';
import { computeNormals } from './render.js';
import { poseArms } from './look.js';
import { sculpt, straightenLegs, feminize, SCULPT, FEMININE } from './sculpt.js';

export async function prepare(sex, type) {
  const body = await buildBody({ sex, ...BODY_TYPES[type] });
  const { verts, tris } = body;
  const arm = poseArms(body, BODY_VERTS);
  const nv = verts.length / 3;
  let ymin = Infinity, ymax = -Infinity;
  for (let i = 0; i < BODY_VERTS; i++) { ymin = Math.min(ymin, verts[i * 3 + 1]); ymax = Math.max(ymax, verts[i * 3 + 1]); }
  let zs = 0, zc = 0;
  for (let i = 0; i < BODY_VERTS; i++) { const f = (verts[i * 3 + 1] - ymin) / (ymax - ymin); if (f > 0.25 && f < 0.8) { zs += verts[i * 3 + 2]; zc++; } }
  straightenLegs(body, arm, BODY_VERTS, ymax - ymin, ymin);
  const k = SCULPT[sex]?.[type] ?? 0;
  if (k > 0) sculpt(body, arm, BODY_VERTS, k, ymax - ymin, ymin);
  if (sex === 'female') feminize(body, arm, BODY_VERTS, FEMININE[type] ?? 1, ymax - ymin, ymin);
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
