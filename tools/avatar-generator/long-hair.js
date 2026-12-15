// Długie włosy kobiety jako osobna, gładka siatka (zamiast kolorowania trójkątów ciała — brak poszarpanych krawędzi):
//  • zasłona na plecach: zawisa na potylicy (najbardziej wysunięty do tyłu punkt nad danym poziomem), więc nad karkiem
//    opada prosto, a nie wciska się w szyję; kończy się zaokrąglonym „U” w połowie pleców;
// Powierzchnię ciała próbkujemy z siatki wierzchołków (siatka 2D x–y → min/max z).
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const CELL = 0.1;

function surfaceIndex(m) {
  const cells = new Map();
  const n = m.verts.length / 3;
  for (let i = 0; i < n; i++) {
    if (m.extras.arm[i] > 0.5 || m.extras.eye[i] > 0.5) continue;
    const x = m.verts[i * 3], y = m.verts[i * 3 + 1], z = m.verts[i * 3 + 2];
    const key = `${Math.round(x / CELL)},${Math.round(y / CELL)}`;
    const c = cells.get(key) || { min: Infinity, max: -Infinity };
    c.min = Math.min(c.min, z); c.max = Math.max(c.max, z);
    cells.set(key, c);
  }
  const query = (x, y, rx = 2, ry = 1) => {
    let min = Infinity, max = -Infinity;
    const cx = Math.round(x / CELL), cy = Math.round(y / CELL);
    for (let dx = -rx; dx <= rx; dx++) for (let dy = -ry; dy <= ry; dy++) {
      const c = cells.get(`${cx + dx},${cy + dy}`);
      if (c) { min = Math.min(min, c.min); max = Math.max(max, c.max); }
    }
    return min === Infinity ? null : { min, max };
  };
  return query;
}

/** Dodaje do `out` (pos w jednostkach siatki, idx) płat o siatce (cols+1)×(rows+1); `at(u, v)` → [x,y,z]; kierunek ścianek: `facing` (+1 / −1 po osi z). */
function addSheet(out, cols, rows, at, facing) {
  const base = out.pos.length / 3;
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) out.pos.push(...at(c / cols, r / rows));
  const tris = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const a = base + r * (cols + 1) + c, b = a + 1, d = a + cols + 1, e = d + 1;
    tris.push([a, d, b], [b, d, e]);
  }
  // wymuś zwrot normalnych na zewnątrz ciała
  const P = (i) => out.pos.slice(i * 3, i * 3 + 3);
  let dot = 0;
  for (const [a, b, c] of tris) {
    const A = P(a), B = P(b), C = P(c);
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    dot += u[0] * w[1] - u[1] * w[0] === 0 ? 0 : (u[0] * w[1] - u[1] * w[0]); // składowa z normalnej
  }
  for (const [a, b, c] of tris) out.idx.push(...(Math.sign(dot) === facing ? [a, b, c] : [a, c, b]));
}

export function longHair(m, eyeY) {
  const q = surfaceIndex(m);
  const out = { pos: [], idx: [] };

  // --- zasłona na plecach ---
  const TOP = -0.55, HALF = 0.98;
  const bottom = (u) => -3.55 + 1.15 * Math.min(1, u * u);             // u ∈ [−1, 1]: środek najdłuższy, boki krótsze
  // minimalne z (najdalej do tyłu) widziane powyżej danego poziomu — „zawieszenie” na potylicy
  const hang = (x, dyTarget) => {
    let z = Infinity;
    for (let dy = -0.1; dy >= dyTarget - 1e-6; dy -= 0.1) {
      const s = q(x, eyeY + dy);
      if (s) z = Math.min(z, s.min);
    }
    return z;
  };
  const rows = 44, cols = 30;
  addSheet(out, cols, rows, (cu, rv) => {
    const u = cu * 2 - 1;
    const dy = TOP + (bottom(u) - TOP) * rv;
    const half = HALF - 0.1 * smooth(0.2, 1, rv);                       // lekkie zwężenie ku dołowi
    const x = u * half;
    const th = 0.235 + 0.08 * rv + 0.03 * Math.sin(u * Math.PI * 4.5 + rv * 2.4) // pasma
      - 0.14 * smooth(0.8, 1, Math.abs(u)) - 0.12 * smooth(0.92, 1, rv);  // krawędzie przylegają do ciała
    return [x, eyeY + dy, hang(x, dy) - Math.max(0.04, th)];
  }, -1);

  return out;
}
