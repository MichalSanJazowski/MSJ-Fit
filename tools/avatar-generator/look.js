// Poza (opuszczone ramiona) i wygląd (skóra, ubranie, włosy, oczy, oświetlenie) sylwetki.

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Najbliższy punkt na łamanej: zwraca { d: odległość, s: długość wzdłuż łamanej od jej początku }. */
function nearestOnChain(p, chain) {
  let best = { d: Infinity, s: 0 };
  let acc = 0;
  for (let k = 0; k + 1 < chain.length; k++) {
    const a = chain[k], b = chain[k + 1];
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const len2 = dot(ab, ab);
    const len = Math.sqrt(len2);
    const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
    const t = len2 ? dot(ap, ab) / len2 : 0;
    const tc = Math.min(1, Math.max(0, t));
    const q = [a[0] + ab[0] * tc, a[1] + ab[1] * tc, a[2] + ab[2] * tc];
    const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    // s może być ujemne przed barkiem (t<0 na pierwszym odcinku) — to korpus, nie ramię
    const s = acc + (k === 0 ? t * len : tc * len);
    if (d < best.d) best = { d, s };
    acc += len;
  }
  return best;
}

/**
 * Siatka MakeHuman jest w „A-pozie” (ramiona ~35° od tułowia). Opuszczamy je do ~ARM_DEG od pionu:
 * szkielet barek → łokieć → nadgarstek (stawy z siatki, już zmorfowane), obrót sztywny wokół barku,
 * waga rośnie wzdłuż ramienia i maleje z odległością od jego osi. Zwraca maskę ramion (0/1) do cieniowania.
 */
const ARM_DEG = 15;     // ramię od pionu
const FOREARM_DEG = 9;  // przedramię od pionu (prostuje „koślawy” łokieć z A-pozy)
export function poseArms({ verts, joints }, nBody) {
  const arm = new Float32Array(verts.length / 3);
  const rad = (d) => (d * Math.PI) / 180;
  const rot = (p, c, ang) => { const ca = Math.cos(ang), sa = Math.sin(ang), rx = p[0] - c[0], ry = p[1] - c[1]; return [c[0] + rx * ca - ry * sa, c[1] + rx * sa + ry * ca]; };
  for (const k of ['l', 'r']) {
    const S = joints[`joint-${k}-shoulder`], E = joints[`joint-${k}-elbow`], Wr = joints[`joint-${k}-hand`];
    const F = [Wr[0] + (Wr[0] - E[0]) * 0.55, Wr[1] + (Wr[1] - E[1]) * 0.55, Wr[2] + (Wr[2] - E[2]) * 0.55];
    const chain = [S, E, Wr, F];
    const side = Math.sign(S[0]) || 1;
    const len0 = Math.hypot(E[0] - S[0], E[1] - S[1], E[2] - S[2]);
    // 1) obrót całego ramienia wokół barku tak, by ramię miało ARM_DEG od pionu
    const fromVertical = (a, b) => Math.atan2(Math.abs(b[0] - a[0]), -(b[1] - a[1]));
    const phi1 = -side * (fromVertical(S, E) - rad(ARM_DEG));
    const E1 = rot(E, S, phi1), W1 = rot(Wr, S, phi1);
    // 2) obrót przedramienia wokół łokcia (po 1) — prosty łokieć zamiast wygiętego na zewnątrz
    const phi2 = -side * (fromVertical(E1, W1) - rad(FOREARM_DEG));
    for (let i = 0; i < nBody; i++) {
      const p = [verts[i * 3], verts[i * 3 + 1], verts[i * 3 + 2]];
      if (p[0] * side < 0.3) continue; // po drugiej stronie osi
      const { d, s } = nearestOnChain(p, chain);
      const near = 1 - smooth(1.7, 2.6, d);
      const w1 = smooth(0.5, 2.2, s) * near;
      if (w1 <= 0) continue;
      if (w1 > 0.6 && s > 1.2) arm[i] = 1;
      let [x, y] = rot(p, S, phi1 * w1);
      const w2 = smooth(len0 - 0.7, len0 + 0.9, s) * near;
      if (w2 > 0) [x, y] = rot([x, y], E1, phi2 * w2);
      verts[i * 3] = x;
      verts[i * 3 + 1] = y;
    }
  }
  return arm;
}

const KEY = norm([-0.45, 0.55, 0.7]);
const FILL = norm([0.8, 0.1, 0.45]);
const RIM = norm([0.5, 0.35, -0.8]);
const HALF = norm([KEY[0], KEY[1], KEY[2] + 1]);

const SKIN = [0.86, 0.64, 0.52];
const SHORTS = [0.14, 0.15, 0.2];
const TOP = [0.49, 0.36, 1.0]; // akcent aplikacji (#7C5CFF)
const HAIR = { male: [0.26, 0.17, 0.11], female: [0.4, 0.22, 0.1] };

/** Funkcja cieniująca piksel. `H` — wysokość modelu (y od stóp), `eyes` — środki oczu. */
export function makeShader(sex, H, eyes) {
  const female = sex === 'female';
  const eyeY = (eyes[0][1] + eyes[1][1]) / 2, eyeZ = (eyes[0][2] + eyes[1][2]) / 2;
  return (a) => {
    const f = a.y / H;
    const n = [a.nx, a.ny, a.nz];
    const isArm = a.arm > 0.5;
    let base = SKIN;
    let spec = 0.05;
    let rimK = 0.5;

    if (a.eye > 0.5) {
      // Oko: biała twardówka, tęczówka i źrenica po stronie „do przodu”.
      const c = eyes.reduce((b, e) => (Math.abs(e[0] - a.x) < Math.abs(b[0] - a.x) ? e : b));
      const q = [a.x - c[0], a.y - c[1], a.z - c[2]];
      const r = Math.hypot(...q) || 1;
      const fz = q[2] / r;
      base = fz > 0.965 ? [0.03, 0.03, 0.04] : fz > 0.82 ? [0.23, 0.38, 0.5] : [0.93, 0.92, 0.9];
      spec = 0.35;
    } else {
      // Szorty: od pasa do połowy uda.
      const waist = female ? 0.545 : 0.575;
      const hem = female ? 0.405 : 0.36;
      if (!isArm && f < waist && f > hem) { base = SHORTS; spec = 0.02; rimK = 0.3; }
      if (female && !isArm) {
        // Top sportowy: pod biustem → pod obojczyk + ramiączka.
        const body = f > 0.645 && f < 0.765 && Math.abs(a.x) < 1.95;
        const strap = f >= 0.765 && f < 0.84 && Math.abs(a.x) > 0.8 && Math.abs(a.x) < 1.75;
        if (body || strap) { base = TOP; spec = 0.02; rimK = 0.3; }
      }
      // Włosy (względem oczu): czubek powyżej linii włosów, tył i boki głowy za skroniami; kobiece dłuższe.
      const dy = a.y - eyeY;
      const dz = a.z - eyeZ;
      // linia włosów zaokrąglona: niżej na skroniach, wyżej na czole
      const hairTop = dy > 0.45 + 0.9 * Math.max(0, dz + 0.1);
      const edge = -0.5 + 0.6 * Math.min(1, Math.max(0, (dy - 0.1) / 0.5));
      const hairBack = dz < edge && Math.abs(a.x) < 0.8 && dy > (female ? -2.4 : -0.15 + 0.25 * Math.min(1, Math.max(0, -dz - 0.5)));
      if (hairTop || hairBack) { base = HAIR[sex]; spec = 0.12; }
    }

    const lk = Math.max(0, (dot(n, KEY) + 0.3) / 1.3);
    const lf = Math.max(0, dot(n, FILL)) * 0.35;
    const rim = Math.pow(1 - Math.max(0, n[2]), 3) * Math.max(0, dot(n, RIM)) * rimK;
    const hemi = 0.30 + 0.12 * n[1];
    const ao = 0.82 + 0.18 * Math.max(0, n[2]);
    const lum = (hemi + lk * 0.78 + lf) * ao;
    const sp = Math.pow(Math.max(0, dot(n, HALF)), 28) * spec;
    const warm = base === SKIN ? [1.04, 0.98, 0.95] : [1, 1, 1];
    return [0, 1, 2].map((i) => base[i] * warm[i] * lum + sp + rim * 0.5);
  };
}
