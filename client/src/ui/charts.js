// Własne wykresy SVG (bez bibliotek): słupkowy z linią celu, liniowy (waga), donut.
import { raw } from '../lib/dom.js';
import { fmt, fmtDate } from '../lib/format.js';

const W = 340;

/** items: [{ label, value, goal?, over?, empty? }] — linia celu per słupek (cel obowiązujący w danym dniu). */
export function barChart({ items, height = 170, labelEvery = 1, valueFmt = fmt.int }) {
  const pad = { l: 34, r: 6, t: 10, b: 22 };
  const iw = W - pad.l - pad.r;
  const ih = height - pad.t - pad.b;
  const max = Math.max(1, ...items.map((i) => Math.max(i.value, i.goal || 0))) * 1.12;
  const bw = iw / items.length;
  const bar = Math.min(34, bw * 0.62);
  const y = (v) => pad.t + ih - (v / max) * ih;
  const ticks = [0, 0.5, 1].map((t) => t * max);
  const out = [`<svg class="chart" viewBox="0 0 ${W} ${height}" role="img" aria-label="Wykres słupkowy">`];
  for (const t of ticks) out.push(`<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${y(t)}" y2="${y(t)}"/><text x="${pad.l - 4}" y="${y(t) + 3}" text-anchor="end">${valueFmt(t)}</text>`);
  items.forEach((it, i) => {
    const cx = pad.l + bw * i + bw / 2;
    const h = Math.max(it.empty ? 2 : 0, ih - (y(it.value) - pad.t));
    out.push(`<rect class="bar ${it.over ? 'over' : ''} ${it.empty ? 'empty' : ''}" x="${cx - bar / 2}" y="${pad.t + ih - h}" width="${bar}" height="${h}" rx="4"><title>${it.label}: ${valueFmt(it.value)}</title></rect>`);
    if (it.goal) out.push(`<line class="goal-line" x1="${cx - bw / 2 + 1}" x2="${cx + bw / 2 - 1}" y1="${y(it.goal)}" y2="${y(it.goal)}"/>`);
    if (i % labelEvery === 0) out.push(`<text x="${cx}" y="${height - 6}" text-anchor="middle">${it.label}</text>`);
  });
  out.push('</svg>');
  return raw(out.join(''));
}

/** points: [{ date, value }] posortowane rosnąco; target — linia wagi docelowej. */
export function lineChart({ points, target = null, height = 170, unit = 'kg' }) {
  if (!points.length) return raw('');
  const pad = { l: 38, r: 10, t: 12, b: 22 };
  const iw = W - pad.l - pad.r;
  const ih = height - pad.t - pad.b;
  const vals = points.map((p) => p.value).concat(target ? [target] : []);
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  if (hi - lo < 1) { lo -= 0.5; hi += 0.5; }
  const margin = (hi - lo) * 0.12;
  lo -= margin; hi += margin;
  const t0 = new Date(`${points[0].date}T00:00:00Z`).getTime();
  const t1 = new Date(`${points.at(-1).date}T00:00:00Z`).getTime();
  const x = (d) => pad.l + (t1 === t0 ? iw / 2 : ((new Date(`${d}T00:00:00Z`).getTime() - t0) / (t1 - t0)) * iw);
  const y = (v) => pad.t + ih - ((v - lo) / (hi - lo)) * ih;
  const out = [`<svg class="chart" viewBox="0 0 ${W} ${height}" role="img" aria-label="Wykres wagi">`];
  for (const v of [lo + margin, (lo + hi) / 2, hi - margin]) out.push(`<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${pad.l - 4}" y="${y(v) + 3}" text-anchor="end">${fmt.num(v, 1)}</text>`);
  if (target) out.push(`<line class="goal-line" x1="${pad.l}" x2="${W - pad.r}" y1="${y(target)}" y2="${y(target)}"/><text x="${W - pad.r}" y="${y(target) - 4}" text-anchor="end">cel ${fmt.num(target, 1)} ${unit}</text>`);
  out.push(`<polyline class="line" points="${points.map((p) => `${x(p.date)},${y(p.value)}`).join(' ')}"/>`);
  for (const p of points) out.push(`<circle class="pt" cx="${x(p.date)}" cy="${y(p.value)}" r="3.5"><title>${fmtDate.short(p.date)}: ${fmt.num(p.value, 1)} ${unit}</title></circle>`);
  out.push(`<text x="${pad.l}" y="${height - 6}">${fmtDate.short(points[0].date)}</text>`);
  if (points.length > 1) out.push(`<text x="${W - pad.r}" y="${height - 6}" text-anchor="end">${fmtDate.short(points.at(-1).date)}</text>`);
  out.push('</svg>');
  return raw(out.join(''));
}

/** segments: [{ label, value, color }] */
export function donut({ segments, size = 150, center = '' }) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  const r = (size - 22) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const out = [`<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Wykres kołowy" class="chart" style="width:${size}px">`,
    `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--card-2)" stroke-width="20"/>`];
  if (total > 0) {
    for (const s of segments) {
      const len = (s.value / total) * c;
      out.push(`<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${s.color}" stroke-width="20" stroke-dasharray="${len} ${c - len}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${size / 2} ${size / 2})"><title>${s.label}: ${fmt.int(s.value)}</title></circle>`);
      offset += len;
    }
  }
  out.push(`<text x="${size / 2}" y="${size / 2 + 5}" text-anchor="middle" style="fill:var(--text);font-size:15px;font-weight:700">${center}</text></svg>`);
  return raw(out.join(''));
}
