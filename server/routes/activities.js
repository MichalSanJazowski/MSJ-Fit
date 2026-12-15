// Aktywność fizyczna: treningi ręczne, dzienne kroki, podsumowanie do wykresów oraz integracja z Garmin Connect.
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError, notFound } from '../lib/errors.js';
import { todayIn } from '../lib/dates.js';
import { dateStr } from './schemas.js';
import { getProfile } from '../services/goals.js';
import { ACTIVITY_KEYS, STEP_GOAL, estimateKcal } from '../../shared/activity.js';
import { addDays } from '../../shared/nutrition-calc.js';
import { syncAwards } from '../services/awards.js';
import { exchangeToken, getConnection, saveConnection, syncUser } from '../services/garmin.js';

const router = Router();
router.use(requireAuth);

const activityDto = (r) => ({
  id: r.id, source: r.source, date: r.activity_date, startedAt: r.started_at, type: r.type, name: r.name,
  durationMin: Math.round((r.duration_s / 60) * 10) / 10, distanceKm: r.distance_m == null ? null : Math.round(r.distance_m / 10) / 100,
  caloriesKcal: r.calories_kcal, avgHr: r.avg_hr, maxHr: r.max_hr,
  elevationGainM: r.elevation_gain_m, steps: r.steps, avgSpeedMs: r.avg_speed_ms, aerobicTe: r.aerobic_te,
});

const activityBody = z.object({
  date: dateStr,
  type: z.enum(ACTIVITY_KEYS),
  name: z.string().trim().max(120).optional(),
  durationMin: z.number().min(1, 'Czas: minimum 1 minuta').max(24 * 60, 'Czas: maksymalnie 24 h'),
  distanceKm: z.number().min(0).max(1000).nullable().optional(),
  caloriesKcal: z.number().min(0).max(20000).nullable().optional(), // brak = szacujemy z MET × masa × czas
  avgHr: z.number().int().min(20).max(260).nullable().optional(),
});

async function latestWeight(userId) {
  const { rows } = await query('SELECT weight_kg FROM weight_logs WHERE user_id = $1 ORDER BY log_date DESC LIMIT 1', [userId]);
  return rows[0]?.weight_kg ?? 70;
}

/** Odznaki wynikają z aktywności — po każdej zmianie przeliczamy je od razu (usunięta aktywność = usunięte odznaki). */
async function refreshAwards(userId) {
  const profile = await getProfile({ query }, userId);
  await syncAwards({ query }, userId, { birthDate: profile.birth_date ? String(profile.birth_date).slice(0, 10) : undefined, today: todayIn(profile.timezone) });
}

router.get('/activities', async (req, res) => {
  const q = z.object({ from: dateStr.optional(), to: dateStr.optional(), limit: z.coerce.number().int().min(1).max(200).default(50) }).parse(req.query);
  const { rows } = await query(
    `SELECT * FROM activities WHERE user_id = $1 AND ($2::date IS NULL OR activity_date >= $2) AND ($3::date IS NULL OR activity_date <= $3)
      ORDER BY activity_date DESC, started_at DESC NULLS LAST, id DESC LIMIT $4`, [req.user.id, q.from ?? null, q.to ?? null, q.limit]);
  res.json({ activities: rows.map(activityDto) });
});

router.post('/activities', async (req, res) => {
  const b = activityBody.parse(req.body);
  const kcal = b.caloriesKcal ?? estimateKcal({ type: b.type, minutes: b.durationMin, weightKg: await latestWeight(req.user.id) });
  const { rows } = await query(
    `INSERT INTO activities (user_id, source, activity_date, type, name, duration_s, distance_m, calories_kcal, avg_hr)
     VALUES ($1,'manual',$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [req.user.id, b.date, b.type, b.name || 'Aktywność', Math.round(b.durationMin * 60), b.distanceKm != null ? b.distanceKm * 1000 : null, kcal, b.avgHr ?? null]);
  res.status(201).json({ activity: activityDto(rows[0]) });
});

router.patch('/activities/:id', async (req, res) => {
  const b = activityBody.partial().parse(req.body);
  const cur = (await query("SELECT * FROM activities WHERE id = $1 AND user_id = $2", [req.params.id, req.user.id])).rows[0];
  if (!cur) throw notFound('Nie znaleziono aktywności');
  if (cur.source !== 'manual') throw new AppError(403, 'READ_ONLY', 'Aktywności z Garmina są tylko do odczytu.');
  const durationS = b.durationMin != null ? Math.round(b.durationMin * 60) : cur.duration_s;
  const type = b.type ?? cur.type;
  const kcal = b.caloriesKcal ?? (b.durationMin != null || b.type ? estimateKcal({ type, minutes: durationS / 60, weightKg: await latestWeight(req.user.id) }) : cur.calories_kcal);
  const { rows } = await query(
    `UPDATE activities SET activity_date = $3, type = $4, name = $5, duration_s = $6, distance_m = $7, calories_kcal = $8, avg_hr = $9, updated_at = now()
      WHERE id = $1 AND user_id = $2 RETURNING *`,
    [cur.id, req.user.id, b.date ?? cur.activity_date, type, (b.name ?? cur.name) || 'Aktywność', durationS,
      b.distanceKm !== undefined ? (b.distanceKm == null ? null : b.distanceKm * 1000) : cur.distance_m, kcal, b.avgHr !== undefined ? b.avgHr : cur.avg_hr]);
  await refreshAwards(req.user.id);
  res.json({ activity: activityDto(rows[0]) });
});

router.delete('/activities/:id', async (req, res) => {
  const { rowCount } = await query("DELETE FROM activities WHERE id = $1 AND user_id = $2 AND source = 'manual'", [req.params.id, req.user.id]);
  if (!rowCount) throw notFound('Nie znaleziono aktywności (albo pochodzi z Garmina)');
  await refreshAwards(req.user.id); // odznaki zdobyte za tę aktywność znikają razem z nią
  res.json({ ok: true });
});

/** Ręczne wpisanie kroków (i ewentualnie spalonych kcal) za dzień. */
router.put('/activity/daily/:date', async (req, res) => {
  const date = dateStr.parse(req.params.date);
  const b = z.object({ steps: z.number().int().min(0).max(200000) }).parse(req.body);
  await query(
    `INSERT INTO daily_activity (user_id, day, steps, source) VALUES ($1,$2,$3,'manual')
     ON CONFLICT (user_id, day) DO UPDATE SET steps = EXCLUDED.steps, source = 'manual', updated_at = now()`, [req.user.id, date, b.steps]);
  res.json({ ok: true });
});

/** Dane do panelu „Aktywność”: ostatnie N dni (kroki, kcal, minuty), dziś i lista ostatnich treningów. */
router.get('/activity/overview', async (req, res) => {
  const profile = await getProfile({ query }, req.user.id);
  const q = z.object({ date: dateStr.optional(), days: z.coerce.number().int().min(1).max(60).default(7) }).parse(req.query);
  const end = q.date ?? todayIn(profile.timezone);
  const start = addDays(end, -q.days + 1);
  const [daily, acts, recent, conn, dayList] = await Promise.all([
    query('SELECT * FROM daily_activity WHERE user_id = $1 AND day BETWEEN $2 AND $3', [req.user.id, start, end]),
    query(`SELECT activity_date, count(*)::int AS n, sum(duration_s)::int AS dur, sum(calories_kcal)::float AS kcal, sum(distance_m)::float AS dist
             FROM activities WHERE user_id = $1 AND activity_date BETWEEN $2 AND $3 GROUP BY activity_date`, [req.user.id, start, end]),
    query('SELECT * FROM activities WHERE user_id = $1 AND activity_date <= $2 ORDER BY activity_date DESC, started_at DESC NULLS LAST, id DESC LIMIT 8', [req.user.id, end]),
    getConnection({ query }, req.user.id),
    query('SELECT * FROM activities WHERE user_id = $1 AND activity_date = $2 ORDER BY started_at DESC NULLS LAST, id DESC', [req.user.id, end]),
  ]);
  const dMap = new Map(daily.rows.map((r) => [r.day, r]));
  const aMap = new Map(acts.rows.map((r) => [r.activity_date, r]));
  const days = [];
  for (let i = 0; i < q.days; i++) {
    const date = addDays(start, i);
    const d = dMap.get(date), a = aMap.get(date);
    days.push({
      date,
      steps: d?.steps ?? null,
      activeKcal: Math.round(Math.max(d?.active_kcal ?? 0, a?.kcal ?? 0)),
      minutes: a ? Math.round(a.dur / 60) : 0,
      distanceKm: Math.round(((d?.distance_m ?? 0) > (a?.dist ?? 0) ? d.distance_m : a?.dist ?? 0) / 10) / 100,
      workouts: a?.n ?? 0,
      restingHr: d?.resting_hr ?? null,
      stepGoal: d?.step_goal ?? null,
      intensityMin: d?.intensity_min ?? null,
      stressAvg: d?.stress_avg ?? null,
      bodyBattery: d?.body_battery ?? null,
      floors: d?.floors ?? null,
      restingKcal: d?.resting_kcal ?? null,
    });
  }
  const goalDay = [...days].reverse().find((d) => d.stepGoal);
  // VO₂max: ostatnia wartość do wskazanego dnia + historia z ostatnich 120 dni (do wykresu trendu)
  const vo2Rows = (await query(
    'SELECT day, vo2max FROM daily_activity WHERE user_id = $1 AND vo2max IS NOT NULL AND day BETWEEN $2 AND $3 ORDER BY day',
    [req.user.id, addDays(end, -119), end])).rows;
  const vo2 = vo2Rows.at(-1)?.vo2max ?? null;
  const vo2Series = vo2Rows.map((r) => ({ date: r.day, value: Number(r.vo2max) }));
  res.json({
    date: end, stepGoal: goalDay?.stepGoal ?? STEP_GOAL, vo2max: vo2 == null ? null : Number(vo2), vo2Series, days, today: days.at(-1), recent: recent.rows.map(activityDto), dayActivities: dayList.rows.map(activityDto),
    garmin: { connected: Boolean(conn), lastSyncAt: conn?.last_sync_at ?? null, lastError: conn?.last_error ?? null },
  });
});

// ---------- Garmin Connect ----------
const garminDto = (c) => c ? ({
  connected: true, lastSyncAt: c.last_sync_at, lastError: c.last_error, keyExpiresAt: c.key_expires_at,
}) : { connected: false };

router.get('/integrations/garmin', async (req, res) => {
  res.json(garminDto(await getConnection({ query }, req.user.id)));
});

router.put('/integrations/garmin', async (req, res) => {
  const b = z.object({
    apiKey: z.string().trim().min(10, 'Wklej cały klucz API').max(600),
    keyExpiresAt: dateStr.nullable().optional(), // opcjonalnie: do kiedy ważny klucz (przypomnienie w aplikacji)
  }).parse(req.body);
  const token = await exchangeToken(b.apiKey); // walidacja: Garmin musi uznać klucz za poprawny
  await saveConnection({ query }, req.user.id, { apiKey: b.apiKey, keyExpiresAt: b.keyExpiresAt ? new Date(`${b.keyExpiresAt}T23:59:59Z`) : null, token });
  res.json(garminDto(await getConnection({ query }, req.user.id)));
});

router.delete('/integrations/garmin', async (req, res) => {
  const purge = req.query.purge === '1';
  await query('DELETE FROM garmin_connections WHERE user_id = $1', [req.user.id]);
  if (purge) {
    await query("DELETE FROM activities WHERE user_id = $1 AND source = 'garmin'", [req.user.id]);
    await query("DELETE FROM daily_activity WHERE user_id = $1 AND source = 'garmin'", [req.user.id]);
  }
  res.json({ ok: true });
});

const lastSync = new Map(); // userId → ms (ochrona API Garmina przed zalewem zapytań)
export const _resetThrottle = () => lastSync.clear(); // tylko testy
router.post('/integrations/garmin/sync', async (req, res) => {
  const b = z.object({ days: z.number().int().min(1).max(90).default(14), force: z.boolean().default(false) }).parse(req.body ?? {});
  const conn = await getConnection({ query }, req.user.id);
  if (!conn) throw new AppError(400, 'GARMIN_NOT_CONNECTED', 'Garmin nie jest połączony.');
  const last = lastSync.get(req.user.id) ?? (conn.last_sync_at ? new Date(conn.last_sync_at).getTime() : 0);
  const minGap = b.force ? 30_000 : 10 * 60_000;
  if (Date.now() - last < minGap) return res.json({ skipped: true, ...garminDto(conn) });
  lastSync.set(req.user.id, Date.now());
  const profile = await getProfile({ query }, req.user.id);
  const result = await syncUser({ query }, req.user.id, { days: b.days, today: todayIn(profile.timezone) });
  res.json({ skipped: false, ...result, ...garminDto(await getConnection({ query }, req.user.id)) });
});

export default router;
