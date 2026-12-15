// Formatowanie liczb i dat po polsku (§11): `1 240 kcal`, `72,5 kg`.
const nf = (d) => new Intl.NumberFormat('pl-PL', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const cache = {};
const n = (d) => (cache[d] ||= nf(d));

export const fmt = {
  int: (x) => n(0).format(Math.round(Number(x) || 0)),
  num: (x, d = 1) => n(d).format(Number(x) || 0),
  kcal: (x) => `${n(0).format(Math.round(Number(x) || 0))} kcal`,
  g: (x, d = 0) => `${n(d).format(Number(x) || 0)} g`,
  kg: (x) => `${n(1).format(Number(x) || 0)} kg`,
  pct: (x) => `${n(0).format(Math.round(x))}%`,
};

const dayFmt = new Intl.DateTimeFormat('pl-PL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const shortFmt = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const monthFmt = new Intl.DateTimeFormat('pl-PL', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const wdFmt = new Intl.DateTimeFormat('pl-PL', { weekday: 'short', timeZone: 'UTC' });
const utc = (s) => new Date(`${s}T12:00:00Z`);

export const fmtDate = {
  long: (s) => dayFmt.format(utc(s)),
  short: (s) => shortFmt.format(utc(s)),
  month: (s) => monthFmt.format(utc(s)),
  weekday: (s) => wdFmt.format(utc(s)),
  dayNum: (s) => Number(s.slice(8, 10)),
};
