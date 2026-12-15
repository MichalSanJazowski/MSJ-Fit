// Odznaki są pochodną aktywności: wyliczamy je z aktywności, zapisujemy nowe i USUWAMY te, których aktywność już nie istnieje
// (np. po skasowaniu wpisu ręcznego znikają też odznaki zdobyte za niego).
import { addDays } from '../../shared/nutrition-calc.js';
import { evaluateAwards } from '../../shared/achievements.js';

const day = (v) => String(v).slice(0, 10);

export async function loadActivities(db, userId) {
  const { rows } = await db.query('SELECT id, activity_date, type, name, duration_s, distance_m FROM activities WHERE user_id = $1 ORDER BY activity_date, id', [userId]);
  return rows.map((r) => ({
    id: Number(r.id), date: day(r.activity_date), type: r.type, name: r.name,
    durationMin: r.duration_s / 60, distanceKm: r.distance_m == null ? null : Number(r.distance_m) / 1000,
  }));
}

/**
 * Doprowadza tabelę user_awards do zgodności z aktywnościami. Zwraca { acts, awards }.
 * `today` służy do ciszy przy pierwszym wyliczeniu (stara historia bez fajerwerków) i do wyciszania odznak starszych niż 7 dni.
 */
export async function syncAwards(db, userId, { birthDate, today }) {
  const acts = await loadActivities(db, userId);
  const derived = evaluateAwards(acts, { birthDate });
  const derivedKeys = new Set(derived.map((a) => a.key));

  const have = new Set((await db.query('SELECT award_key FROM user_awards WHERE user_id = $1', [userId])).rows.map((r) => r.award_key));
  const firstRun = have.size === 0;
  for (const a of derived) {
    if (have.has(a.key)) continue;
    const { key, date, stars, ...data } = a;
    const silent = firstRun && date < today;
    await db.query(
      `INSERT INTO user_awards (user_id, award_key, earned_on, stars, data, seen_at) VALUES ($1,$2,$3,$4,$5, ${silent ? 'now()' : 'NULL'}) ON CONFLICT DO NOTHING`,
      [userId, key, date, stars, JSON.stringify(data)]);
  }
  // odznaki, które nie wynikają już z żadnej aktywności (aktywność usunięta/zmieniona) — kasujemy
  for (const key of have) if (!derivedKeys.has(key)) await db.query('DELETE FROM user_awards WHERE user_id = $1 AND award_key = $2', [userId, key]);
  // stare, jeszcze niezobaczone (np. po zaimportowaniu historii z Garmina) — bez fajerwerków
  await db.query('UPDATE user_awards SET seen_at = now() WHERE user_id = $1 AND seen_at IS NULL AND earned_on < $2', [userId, addDays(today, -7)]);

  const stored = (await db.query('SELECT award_key, earned_on, stars, data, seen_at FROM user_awards WHERE user_id = $1 ORDER BY earned_on DESC, award_key', [userId])).rows;
  const awards = stored.map((r) => ({ key: r.award_key, ...r.data, date: day(r.earned_on), stars: r.stars, seen: r.seen_at != null }));
  return { acts, awards };
}
