// Programowy rasteryzator (bez GPU): ortograficzna kamera, z-bufor, cieniowanie Phonga per piksel,
// supersampling → klatka RGBA. Wyrzuca surowe bufory, kodowanie robi build-avatars.js (sharp).

export function computeNormals(verts, tris) {
  const n = new Float32Array(verts.length);
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t] * 3, b = tris[t + 1] * 3, c = tris[t + 2] * 3;
    const ux = verts[b] - verts[a], uy = verts[b + 1] - verts[a + 1], uz = verts[b + 2] - verts[a + 2];
    const vx = verts[c] - verts[a], vy = verts[c + 1] - verts[a + 1], vz = verts[c + 2] - verts[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; // ważone polem
    for (const i of [a, b, c]) { n[i] += nx; n[i + 1] += ny; n[i + 2] += nz; }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
  }
  return n;
}

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

/**
 * Renderuje jedną klatkę.
 * mesh: { verts (x,y,z, y w górę, z do przodu), normals, tris }, yaw (rad), view: { w, h, scale, cx, cy }
 * shade(attrs) → [r,g,b] 0..1 (wołane per piksel): attrs = { x,y,z (model), nx,ny,nz (widok), … }
 */
export function renderFrame(mesh, yaw, view, shade) {
  const { w, h, scale, cx, cy } = view;
  const { verts, normals, tris, extras = {} } = mesh;
  const extraKeys = Object.keys(extras);
  const nv = verts.length / 3;
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const sx = new Float32Array(nv), sy = new Float32Array(nv), sz = new Float32Array(nv);
  const vnx = new Float32Array(nv), vny = new Float32Array(nv), vnz = new Float32Array(nv);
  for (let i = 0; i < nv; i++) {
    const x = verts[i * 3], y = verts[i * 3 + 1], z = verts[i * 3 + 2];
    const rx = x * cos + z * sin, rz = -x * sin + z * cos;
    sx[i] = cx + rx * scale; sy[i] = cy - y * scale; sz[i] = rz;
    const nx = normals[i * 3], ny = normals[i * 3 + 1], nz = normals[i * 3 + 2];
    vnx[i] = nx * cos + nz * sin; vny[i] = ny; vnz[i] = -nx * sin + nz * cos;
  }
  const depth = new Float32Array(w * h).fill(-1e9);
  const tri = new Int32Array(w * h).fill(-1);
  const bu = new Float32Array(w * h), bv = new Float32Array(w * h);

  for (let t = 0; t < tris.length; t += 3) {
    const i0 = tris[t], i1 = tris[t + 1], i2 = tris[t + 2];
    const x0 = sx[i0], y0 = sy[i0], x1 = sx[i1], y1 = sy[i1], x2 = sx[i2], y2 = sy[i2];
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (area >= 0) continue; // tylne ściany (kolejność wierzchołków po obrocie osi y)
    const inv = 1 / area;
    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2))), maxX = Math.min(w - 1, Math.ceil(Math.max(x0, x1, x2)));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2))), maxY = Math.min(h - 1, Math.ceil(Math.max(y0, y1, y2)));
    for (let py = minY; py <= maxY; py++) {
      const qy = py + 0.5;
      for (let px = minX; px <= maxX; px++) {
        const qx = px + 0.5;
        const w0 = ((x1 - qx) * (y2 - qy) - (x2 - qx) * (y1 - qy)) * inv;
        const w1 = ((x2 - qx) * (y0 - qy) - (x0 - qx) * (y2 - qy)) * inv;
        const w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = w0 * sz[i0] + w1 * sz[i1] + w2 * sz[i2];
        const o = py * w + px;
        if (z > depth[o]) { depth[o] = z; tri[o] = t; bu[o] = w0; bv[o] = w1; }
      }
    }
  }

  const rgba = new Uint8ClampedArray(w * h * 4);
  const attrs = {};
  for (let o = 0; o < w * h; o++) {
    const t = tri[o];
    if (t < 0) continue;
    const i0 = tris[t], i1 = tris[t + 1], i2 = tris[t + 2];
    const w0 = bu[o], w1 = bv[o], w2 = 1 - w0 - w1;
    attrs.x = w0 * verts[i0 * 3] + w1 * verts[i1 * 3] + w2 * verts[i2 * 3];
    attrs.y = w0 * verts[i0 * 3 + 1] + w1 * verts[i1 * 3 + 1] + w2 * verts[i2 * 3 + 1];
    attrs.z = w0 * verts[i0 * 3 + 2] + w1 * verts[i1 * 3 + 2] + w2 * verts[i2 * 3 + 2];
    for (const k of extraKeys) attrs[k] = w0 * extras[k][i0] + w1 * extras[k][i1] + w2 * extras[k][i2];
    let nx = w0 * vnx[i0] + w1 * vnx[i1] + w2 * vnx[i2];
    let ny = w0 * vny[i0] + w1 * vny[i1] + w2 * vny[i2];
    let nz = w0 * vnz[i0] + w1 * vnz[i1] + w2 * vnz[i2];
    const l = Math.hypot(nx, ny, nz) || 1;
    attrs.nx = nx / l; attrs.ny = ny / l; attrs.nz = nz / l;
    const c = shade(attrs);
    rgba[o * 4] = clamp01(c[0]) * 255; rgba[o * 4 + 1] = clamp01(c[1]) * 255; rgba[o * 4 + 2] = clamp01(c[2]) * 255; rgba[o * 4 + 3] = 255;
  }
  return rgba;
}
