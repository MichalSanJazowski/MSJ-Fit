// Gwiazdki, poziomy i odznaki. Czyste funkcje (serwer + testy): z listy aktywności wyliczamy odznaki deterministycznie,
// więc synchronizacja Garmina, edycja i usuwanie niczego nie dublują.
//
// Gwiazdki: każda aktywność 1 ⭐ (+1 za ≥ 30 min, +1 za „porządny” dystans), a odznaki dokładają własne.
// Poziom rośnie wraz z sumą gwiazdek (próg poziomu L = 5·L·(L−1)/2: 5, 15, 30, 50, 75 …).
import { activityType } from './activity.js';

const dateKey = (d) => String(d).slice(0, 10);
const utc = (d) => { const [y, m, day] = dateKey(d).split('-').map(Number); return Date.UTC(y, m - 1, day); };
const dayDiff = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
const km1 = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
const paceTxt = (speedKmh) => { const sec = Math.round(3600 / speedKmh); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} /km`; };

// ---------- gwiazdki i poziomy ----------
const NOTABLE_KM = { running: 5, cycling: 20, hiking: 8, walking: 8, swimming: 1 };
/** Gwiazdki za pojedynczą aktywność (1–3). */
export function activityStars(a) {
  let s = 1;
  if ((a.durationMin || 0) >= 30) s += 1;
  if (NOTABLE_KM[a.type] && (a.distanceKm || 0) >= NOTABLE_KM[a.type]) s += 1;
  return s;
}

export const LEVEL_TITLES = [
  [1, 'Początkujący'], [3, 'Amator'], [5, 'Średniozaawansowany'], [8, 'Zaawansowany'], [11, 'Weteran'], [15, 'Mistrz'], [20, 'Legenda'],
];
/** Próg poziomu L: 6·L·(L−1) gwiazdek (12, 36, 72, 120, 180, 252…). */
export const starsForLevel = (level) => 6 * level * (level - 1);
export function levelFor(stars) {
  let level = 1;
  while (starsForLevel(level + 1) <= stars) level += 1;
  const from = starsForLevel(level), to = starsForLevel(level + 1);
  const title = [...LEVEL_TITLES].reverse().find(([l]) => level >= l)[1];
  return { level, title, stars, fromStars: from, toStars: to, progress: Math.min(1, (stars - from) / (to - from)) };
}

// ---------- dni szczególne ----------
function easter(year) { // Wielkanoc (algorytm Meeusa/Jonesa/Butchera)
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
const addDaysStr = (s, n) => new Date(utc(s) + n * 864e5).toISOString().slice(0, 10);

const FIXED_DAYS = {
  '01-01': ['newyear', 'Nowy Rok'], '02-14': ['valentine', 'Walentynki'], '03-08': ['womensday', 'Dzień Kobiet'],
  '05-01': ['may1', 'Święto Pracy'], '05-03': ['may3', 'Święto Konstytucji 3 Maja'], '06-01': ['childrensday', 'Dzień Dziecka'],
  '08-15': ['aug15', '15 sierpnia'], '11-01': ['allsaints', 'Wszystkich Świętych'], '11-11': ['independence', 'Święto Niepodległości'],
  '12-06': ['mikolajki', 'Mikołajki'], '12-24': ['wigilia', 'Wigilia'], '12-25': ['christmas', 'Boże Narodzenie'],
  '12-26': ['christmas2', 'Drugi dzień świąt'], '12-31': ['newyears_eve', 'Sylwester'], '02-29': ['leapday', 'Dzień przestępny'],
};
/** Dni szczególne dla daty (YYYY-MM-DD): [{ id, label }]. */
export function specialDays(date, birthDate) {
  const d = dateKey(date);
  const year = Number(d.slice(0, 4));
  const out = [];
  const fixed = FIXED_DAYS[d.slice(5)];
  if (fixed) out.push({ id: fixed[0], label: fixed[1] });
  const e = easter(year);
  if (d === e) out.push({ id: 'easter', label: 'Wielkanoc' });
  if (d === addDaysStr(e, 1)) out.push({ id: 'easter_monday', label: 'Lany Poniedziałek' });
  if (new Date(utc(d)).getUTCDay() === 5 && d.slice(8) === '13') out.push({ id: 'friday13', label: 'Piątek 13.' });
  if (birthDate && dateKey(birthDate).slice(5) === d.slice(5) && Number(dateKey(birthDate).slice(0, 4)) < year) out.push({ id: 'birthday', label: 'Urodziny' });
  return out;
}

// ---------- katalog odznak jednorazowych ----------
const FIRST = {
  running: ['Pierwszy bieg', '🏃'], cycling: ['Pierwsza jazda na rowerze', '🚴'], walking: ['Pierwszy spacer', '🚶'], hiking: ['Pierwsza wędrówka', '🥾'],
  swimming: ['Pierwsze pływanie', '🏊'], strength: ['Pierwszy trening siłowy', '🏋️'], cardio: ['Pierwsze cardio', '🤸'], yoga: ['Pierwsza joga', '🧘'], other: ['Pierwszy trening', '⚡'],
};
const COUNTS = [[1, 'Pierwszy krok', 'Pierwsza zapisana aktywność', 1], [10, '10 aktywności', 'Dziesięć zapisanych aktywności', 3], [25, '25 aktywności', 'Dwadzieścia pięć aktywności', 4],
  [50, '50 aktywności', 'Pięćdziesiąt aktywności', 5], [100, 'Setka', 'Sto aktywności', 8], [250, '250 aktywności', 'Dwieście pięćdziesiąt aktywności', 12]];
const DIST = [
  ['running', 5, 'Bieg 5 km', '5 km w jednym biegu', 3, '🏃'], ['running', 10, 'Bieg 10 km', '10 km w jednym biegu', 5, '🏃'],
  ['running', 21.0975, 'Półmaraton', '21,1 km w jednym biegu', 8, '🏅'], ['running', 42.195, 'Maraton', '42,2 km w jednym biegu', 15, '🏆'],
  ['cycling', 20, 'Rower 20 km', '20 km na rowerze', 3, '🚴'], ['cycling', 40, 'Rower 40 km', '40 km na rowerze', 5, '🚴'], ['cycling', 100, 'Rower 100 km', 'Setka na rowerze', 10, '🚵'],
  ['hiking', 10, 'Wędrówka 10 km', '10 km w jednej wędrówce', 5, '🥾'], ['hiking', 20, 'Wędrówka 20 km', '20 km w jednej wędrówce', 8, '⛰️'],
  ['walking', 10, 'Spacer 10 km', '10 km marszu', 4, '🚶'], ['swimming', 2, 'Pływanie 2 km', '2 km w basenie lub na wodzie', 5, '🏊'],
];
const CUM_RUN = [[50, 3], [100, 4], [250, 5], [500, 8], [1000, 12]];
const STREAKS = [[3, 2], [7, 3], [14, 5], [30, 8], [60, 10], [100, 15]];

export const PROUD_MESSAGE = 'Michał jest z ciebie dumny, utrzymuj progres a forma będzie coraz lepsza!';
/** Wyjątkowe aktywności nagradzane „pionką od Michała”. */
export const PROUD_RULES = [
  { type: 'running', km: 10, label: 'bieg powyżej 10 km' },
  { type: 'hiking', km: 10, label: 'trasa górska / wędrówka powyżej 10 km' },
  { type: 'cycling', km: 40, label: 'jazda na rowerze powyżej 40 km' },
];

/** Katalog do wyświetlania (odznaki jednorazowe — także jeszcze niezdobyte) + opisy odznak powtarzalnych. */
export function catalog() {
  const items = [];
  for (const [type, [title, icon]] of Object.entries(FIRST)) items.push({ key: `first:${type}`, group: 'Pierwsze razy', title, description: `Pierwsza aktywność: ${activityType(type).label.toLowerCase()}`, icon, stars: 2 });
  for (const [n, title, description, stars] of COUNTS) items.push({ key: `count:${n}`, group: 'Regularność', title, description, icon: '🎯', stars });
  for (const [days, stars] of STREAKS) items.push({ key: `streak:${days}`, group: 'Regularność', title: `${days} dni z rzędu`, description: `Aktywność przez ${days} dni z rzędu`, icon: '🔥', stars });
  for (const [type, km, title, description, stars, icon] of DIST) items.push({ key: `dist:${type}:${km}`, group: 'Dystans', title, description, icon, stars });
  for (const [km, stars] of CUM_RUN) items.push({ key: `cumrun:${km}`, group: 'Dystans', title: `${km} km biegania`, description: `Łącznie ${km} km przebiegnięte`, icon: '👟', stars });
  return items;
}
export const REPEATABLE = [
  { key: 'proud', group: 'Wyjątkowe', title: 'Piona od Michała', icon: '✋', stars: 5, description: `Za wyjątkową aktywność: ${PROUD_RULES.map((r) => r.label).join(', ')}.` },
  { key: 'pr', group: 'Rekordy', title: 'Rekord życiowy', icon: '🏅', stars: 2, description: 'Za pobicie własnego rekordu: najdłuższy dystans, najszybsze tempo lub najdłuższy trening.' },
  { key: 'special', group: 'Szczególne dni', title: 'Ruch w szczególny dzień', icon: '🎉', stars: 2, description: 'Za aktywność w święta, w Sylwestra, w urodziny, w Piątek 13. i inne wyjątkowe dni.' },
];

const SHORT = { walking: 'Spacer', running: 'Bieg', cycling: 'Rower', swimming: 'Pływanie', strength: 'Trening siłowy', cardio: 'Cardio', hiking: 'Wędrówka', yoga: 'Joga', other: 'Trening' };
const MIN_PRIOR = 3; // rekord liczymy dopiero, gdy są co najmniej 3 wcześniejsze podobne aktywności

/**
 * @param {Array<{id:number,date:string,type:string,name?:string,durationMin:number,distanceKm:number|null}>} activities
 * @param {{birthDate?:string}} [ctx]
 * @returns {Array<{key,group,title,description,icon,stars,date,activityId,special?,message?}>} posortowane po dacie
 */
export function evaluateAwards(activities, { birthDate } = {}) {
  const acts = [...activities].sort((a, b) => dateKey(a.date).localeCompare(dateKey(b.date)) || a.id - b.id);
  const out = [];
  const given = new Set();
  const push = (key, o) => { if (given.has(key)) return; given.add(key); out.push({ key, ...o }); };

  const seenType = new Set();
  const best = {};
  const specialDone = new Set();
  let count = 0, cumRun = 0;
  const dates = new Set();

  for (const a of acts) {
    const date = dateKey(a.date), km = a.distanceKm || 0, dur = a.durationMin || 0, label = activityType(a.type).label;
    dates.add(date);
    count += 1;

    if (!seenType.has(a.type)) {
      seenType.add(a.type);
      const [title, icon] = FIRST[a.type] || FIRST.other;
      push(`first:${a.type}`, { group: 'Pierwsze razy', title, description: `Pierwsza aktywność: ${label.toLowerCase()}`, icon, stars: 2, date, activityId: a.id });
    }
    for (const [n, title, description, stars] of COUNTS) if (count === n) push(`count:${n}`, { group: 'Regularność', title, description, icon: '🎯', stars, date, activityId: a.id });
    for (const [type, need, title, description, stars, icon] of DIST) if (a.type === type && km >= need) push(`dist:${type}:${need}`, { group: 'Dystans', title, description, icon, stars, date, activityId: a.id });
    if (a.type === 'running') {
      const before = cumRun; cumRun += km;
      for (const [need, stars] of CUM_RUN) if (before < need && cumRun >= need) push(`cumrun:${need}`, { group: 'Dystans', title: `${need} km biegania`, description: `Łącznie ${need} km przebiegnięte`, icon: '👟', stars, date, activityId: a.id });
    }

    // rekordy życiowe (per typ aktywności)
    const st = (best[a.type] ||= { nd: 0, dist: 0, ns: 0, speed: 0, nt: 0, dur: 0 });
    if (km > 0) {
      if (st.nd >= MIN_PRIOR && km >= st.dist + 0.1) push(`pr:${a.type}:dist:${a.id}`, { group: 'Rekordy', title: 'Rekord dystansu', description: `${label}: nowy najdłuższy dystans — ${km1(km)} km (poprzednio ${km1(st.dist)} km)`, icon: '🏅', stars: 2, date, activityId: a.id, special: 'pr' });
      st.dist = Math.max(st.dist, km); st.nd += 1;
      const minKm = { running: 3, cycling: 10, walking: 2, hiking: 2 }[a.type];
      if (minKm && km >= minKm && dur > 0) {
        const speed = km / (dur / 60);
        if (st.ns >= MIN_PRIOR && speed >= st.speed * 1.01) {
          const txt = a.type === 'running' ? paceTxt(speed) : `${km1(speed)} km/h`;
          push(`pr:${a.type}:pace:${a.id}`, { group: 'Rekordy', title: 'Rekord tempa', description: `${label}: najszybsze średnie tempo — ${txt}`, icon: '⚡', stars: 2, date, activityId: a.id, special: 'pr' });
        }
        st.speed = Math.max(st.speed, speed); st.ns += 1;
      }
    } else if (dur > 0) {
      if (st.nt >= MIN_PRIOR && dur >= st.dur + 5) push(`pr:${a.type}:dur:${a.id}`, { group: 'Rekordy', title: 'Najdłuższy trening', description: `${label}: ${Math.round(dur)} min — najdłuższy trening tego typu (poprzednio ${Math.round(st.dur)} min)`, icon: '⏱️', stars: 2, date, activityId: a.id, special: 'pr' });
      st.dur = Math.max(st.dur, dur); st.nt += 1;
    }

    // „piona od Michała”
    const rule = PROUD_RULES.find((r) => r.type === a.type && km >= r.km);
    if (rule) push(`proud:${a.id}`, { group: 'Wyjątkowe', title: 'Piona od Michała', description: `${label}: ${km1(km)} km (${rule.label})`, icon: '✋', stars: 5, date, activityId: a.id, special: 'proud', message: PROUD_MESSAGE });

    // dni szczególne (raz na święto w danym roku)
    for (const s of specialDays(date, birthDate)) {
      const key = `special:${s.id}:${date.slice(0, 4)}`;
      if (!specialDone.has(key)) { specialDone.add(key); push(key, { group: 'Szczególne dni', title: `${SHORT[a.type] || 'Trening'} — ${s.label}`, description: `Aktywność w dniu: ${s.label} (${date})`, icon: s.id === 'birthday' ? '🎂' : '🎉', stars: 2, date, activityId: a.id, special: 'day' }); }
    }
  }

  // serie dni z rzędu
  const sorted = [...dates].sort();
  let run = 0;
  for (let i = 0; i < sorted.length; i++) {
    run = i > 0 && dayDiff(sorted[i - 1], sorted[i]) === 1 ? run + 1 : 1;
    for (const [days, stars] of STREAKS) if (run === days) {
      const act = acts.find((a) => dateKey(a.date) === sorted[i]);
      push(`streak:${days}`, { group: 'Regularność', title: `${days} dni z rzędu`, description: `Aktywność przez ${days} dni z rzędu`, icon: '🔥', stars, date: sorted[i], activityId: act?.id ?? null });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
