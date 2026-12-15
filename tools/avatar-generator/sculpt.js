// Rzeźbienie muskulatury na zmorfowanej siatce (po opuszczeniu ramion, przed wyśrodkowaniem).
// Makro-morf MakeHuman „muscle” przy dużych wartościach zniekształca nogi, więc sylwetkę atletyczną dopracowujemy lokalnie:
//  • barki: poszerzenie klatki/obręczy barkowej (kształt litery V — wąska talia, szerokie barki),
//  • ramiona: pogrubienie wokół osi kończyny (biceps/triceps/naramiennik, przedramię),
//  • nogi: pogrubienie ud (czworogłowe) i łydek.
// Każdy plaster poziomy kończyny skalujemy względem własnego środka, więc kształt się nie rozjeżdża.
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bell = (x, c, w) => { const d = (x - c) / w; return Math.exp(-d * d); };

export const SCULPT = {
  // strength: 1 = pełna „atletyczna męska”; wartości pośrednie skalują wszystkie parametry
  male: { athletic: 1 },
  female: { athletic: 0.5 },
};

const PARAMS = {
  shoulders: 0.15,     // poszerzenie barków (frakcja)
  upperArm: 0.34,      // pogrubienie ramienia (biceps/triceps/naramiennik)
  foreArm: 0.24,
  thigh: 0.26,
  calf: 0.22,
  chest: 0.06,         // klatka: poszerzenie w dół od barków
};

/** @param {{verts:Float32Array}} body  @param {Float32Array} arm maska ramion  @param {number} nBody liczba wierzchołków ciała  @param {number} k siła 0–1 */
export function sculpt(body, arm, nBody, k, H, ymin) {
  const v = body.verts;
  const f = (i) => (v[i * 3 + 1] - ymin) / H;

  // 1) barki / klatka — skalowanie osi X (ramiona jadą razem z barkami)
  for (let i = 0; i < v.length / 3; i++) {
    const fi = f(i);
    const sh = smooth(0.6, 0.76, fi) * (1 - smooth(0.82, 0.9, fi));
    const ch = smooth(0.52, 0.66, fi) * (1 - smooth(0.7, 0.78, fi)) * PARAMS.chest / PARAMS.shoulders;
    v[i * 3] *= 1 + k * PARAMS.shoulders * Math.max(sh, ch);
  }

  // 1b) mięsień czworoboczny (trapez) i klatka piersiowa: wypełnienie linii barków i wypchnięcie przodu klatki
  let zc = 0, zn = 0;
  for (let i = 0; i < nBody; i++) { const fi = f(i); if (arm[i] < 0.5 && fi > 0.66 && fi < 0.77 && Math.abs(v[i * 3]) < 1.4) { zc += v[i * 3 + 2]; zn++; } }
  const zMid = zn ? zc / zn : 0;
  for (let i = 0; i < nBody; i++) {
    if (arm[i] > 0.5) continue;
    const fi = f(i), ax = Math.abs(v[i * 3]);
    v[i * 3 + 1] += k * 0.38 * bell(fi, 0.845, 0.03) * smooth(0.25, 0.6, ax) * (1 - smooth(1.5, 1.9, ax));
    v[i * 3 + 2] += k * 0.2 * smooth(zMid, zMid + 0.9, v[i * 3 + 2]) * bell(fi, 0.715, 0.04) * (1 - smooth(1.2, 1.7, ax));
  }

  // 2) kończyny: plastry co ~0,25 dm, skalowanie przekroju względem środka plastra danej strony
  const sliceH = 0.25;
  const limbs = [];
  for (let i = 0; i < nBody; i++) {
    const x = v[i * 3];
    const fi = f(i);
    if (arm[i] > 0.5) limbs.push({ i, kind: 'arm', side: Math.sign(x) || 1, key: Math.round(v[i * 3 + 1] / sliceH) });
    else if (fi < 0.5 && Math.abs(x) > 0.12) limbs.push({ i, kind: 'leg', side: Math.sign(x), key: Math.round(v[i * 3 + 1] / sliceH) });
  }
  const sums = new Map();
  for (const l of limbs) {
    const id = `${l.kind}|${l.side}|${l.key}`;
    const s = sums.get(id) || { x: 0, z: 0, n: 0 };
    s.x += v[l.i * 3]; s.z += v[l.i * 3 + 2]; s.n++;
    sums.set(id, s);
  }
  for (const l of limbs) {
    const s = sums.get(`${l.kind}|${l.side}|${l.key}`);
    if (s.n < 6) continue;
    const cx = s.x / s.n, cz = s.z / s.n;
    const fi = f(l.i);
    let g;
    if (l.kind === 'arm') {
      // od barku (f≈0,78) w dół: naramiennik/biceps (f≈0,70), przedramię (f≈0,60)
      g = PARAMS.upperArm * bell(fi, 0.705, 0.05) * smooth(0.64, 0.7, fi) + PARAMS.foreArm * bell(fi, 0.6, 0.045) * (1 - smooth(0.64, 0.68, fi));
      g += PARAMS.upperArm * 0.35 * bell(fi, 0.76, 0.03) * smooth(0.72, 0.76, fi); // naramiennik przy barku
    } else {
      g = PARAMS.thigh * bell(fi, 0.4, 0.075) * smooth(0.18, 0.28, fi) + PARAMS.calf * bell(fi, 0.155, 0.045);
    }
    const scale = 1 + k * g;
    v[l.i * 3] = cx + (v[l.i * 3] - cx) * scale;
    v[l.i * 3 + 2] = cz + (v[l.i * 3 + 2] - cz) * scale;
  }
}

/**
 * Poza bazowa MakeHuman ma nogi mocno rozstawione („V”). Prostujemy je przesunięciem ścinającym wzdłuż X (stopy zostają płasko):
 * środek przekroju nogi na wysokości kostki ma wypaść tuż poza środkiem przekroju uda (nogi prawie pionowe, stopy na szerokość bioder).
 */
export function straightenLegs(body, arm, nBody, H, ymin) {
  const v = body.verts;
  const slice = (side, fa, fb) => {
    let sx = 0, n = 0;
    for (let i = 0; i < nBody; i++) {
      if (arm[i] > 0.5) continue;
      const fi = (v[i * 3 + 1] - ymin) / H;
      if (fi >= fa && fi <= fb && Math.sign(v[i * 3]) === side && Math.abs(v[i * 3]) > 0.12) { sx += Math.abs(v[i * 3]); n++; }
    }
    return n ? sx / n : null;
  };
  const f0 = 0.47;
  const y0 = ymin + f0 * H;
  for (const side of [-1, 1]) {
    const hip = slice(side, 0.44, 0.47), ankle = slice(side, 0.04, 0.07);
    if (hip == null || ankle == null) continue;
    const k = (ankle - hip * 1.12) / ((f0 - 0.055) * H); // przesunięcie na jednostkę wysokości poniżej y0
    if (k <= 0) continue;
    for (let i = 0; i < nBody; i++) {
      if (arm[i] > 0.5) continue;
      const x = v[i * 3];
      if (Math.sign(x) !== side) continue;
      const below = y0 - v[i * 3 + 1];
      if (below <= 0) continue;
      const inner = smooth(0.0, 0.3, Math.abs(x)); // wierzchołki przy osi (krocze) nie jadą
      v[i * 3] = x - side * k * below * inner;
    }
  }
}

/** Siła kobiecych kształtów wg budowy (1 = pełne). */
export const FEMININE = { slim: 0.8, average: 1, athletic: 0.9, heavy: 0.75 };
const FEM = {
  bust: 0.62,        // wypukłość biustu (dm) — wysunięcie przodu klatki
  glute: 0.6,        // wypukłość pośladków (dm)
  hips: 0.11,        // poszerzenie bioder (frakcja)
  waist: 0.08,       // zwężenie talii (frakcja)
};

/**
 * Kobiece kształty: biust (kopuła z przodu klatki), pośladki (kopuła z tyłu miednicy), szersze biodra i węższa talia.
 * Działa lokalnie na gaussowskich plastrach wysokości, więc nie rozjeżdża nóg ani ramion (maska `arm` pomijana).
 */
export function feminize(body, arm, nBody, k, H, ymin) {
  const v = body.verts;
  const f = (i) => (v[i * 3 + 1] - ymin) / H;
  const mean = (lo, hi, maxX) => { let s = 0, n = 0; for (let i = 0; i < nBody; i++) { const fi = f(i); if (arm[i] < 0.5 && fi > lo && fi < hi && Math.abs(v[i * 3]) < maxX) { s += v[i * 3 + 2]; n++; } } return n ? s / n : 0; };
  const zChest = mean(0.66, 0.76, 1.4);
  const zPelvis = mean(0.46, 0.54, 1.3);

  for (let i = 0; i < nBody; i++) {
    if (arm[i] > 0.5) continue;
    const fi = f(i), ax = Math.abs(v[i * 3]), z = v[i * 3 + 2];
    // biust: kopuła po obu stronach osi, tylko na przedzie klatki
    v[i * 3 + 2] += k * FEM.bust * bell(fi, 0.708, 0.034) * bell(ax, 0.88, 0.45) * smooth(zChest, zChest + 0.7, z);
    // pośladki: kopuła z tyłu miednicy (z maleje), lekko ku górze nogi
    v[i * 3 + 2] -= k * FEM.glute * bell(fi, 0.522, 0.042) * bell(ax, 0.72, 0.5) * smooth(zPelvis, zPelvis - 0.7, z);
  }
  // biodra szersze, talia węższa (skalowanie osi X na wysokości; pomijamy ramiona)
  for (let i = 0; i < nBody; i++) {
    if (arm[i] > 0.5) continue;
    const fi = f(i);
    v[i * 3] *= 1 + k * FEM.hips * bell(fi, 0.5, 0.06) - k * FEM.waist * bell(fi, 0.605, 0.04);
  }
}
