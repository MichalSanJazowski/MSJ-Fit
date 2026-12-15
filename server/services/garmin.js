// Garmin Connect Personal API (oficjalny, dla własnych danych użytkownika).
//   1) osobisty klucz API (Garmin Connect → Ustawienia → Osobisty klucz API) wymieniamy na token dostępowy:
//        POST {base}/personalapitoken-service/personal-api/personal-api-key/token   Authorization: ApiKey <klucz>
//      (odpowiedź = surowy JWT, ważny 24 h lub do wygaśnięcia klucza; brak refresh tokenów)
//   2) dane pobieramy GET-ami z nagłówkiem Authorization: Bearer <token>
//        /activitylist-service/activities/search/activities  (start, limit, startDate, endDate)
//        /usersummary-service/v2/dailysummaries              (startDate, endDate)
//        /usersummary-service/stats/steps/daily/{start}/{end}
// Uwaga: ścieżki i nagłówki pochodzą z oficjalnego repozytorium garmin/connect-personal-api-python. Dokładnych
// nazw pól w odpowiedziach Garmin nie publikuje poza Swaggerem, więc mappery są tolerancyjne (kilka nazw pól),
// a gdy nic nie rozpoznają — synchronizacja zgłasza to czytelnym błędem z listą pól.
import { config } from '../config.js';
import { encryptSecret, decryptSecret } from '../lib/crypto.js';
import { mapGarminType } from '../../shared/activity.js';
import { addDays } from '../../shared/nutrition-calc.js';
import { AppError } from '../lib/errors.js';

const TOKEN_PATH = '/personalapitoken-service/personal-api/personal-api-key/token';
let fetchImpl = (...a) => globalThis.fetch(...a);
/** Do testów: podmiana fetch (bez wychodzenia do internetu). */
export const _setFetch = (f) => { fetchImpl = f ?? ((...a) => globalThis.fetch(...a)); };

export class GarminError extends AppError {
  constructor(status, code, message) { super(status, code, message); }
}

async function request(path, { method = 'GET', headers = {}, params } = {}) {
  const url = new URL(config.garminBaseUrl + path);
  for (const [k, v] of Object.entries(params || {})) if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  let res;
  try {
    res = await fetchImpl(url, { method, headers: { 'User-Agent': config.offUserAgent, ...headers }, signal: AbortSignal.timeout(20_000) });
  } catch (err) {
    throw new GarminError(502, 'GARMIN_UNREACHABLE', `Nie można połączyć się z Garmin Connect (${err.name === 'TimeoutError' ? 'przekroczono czas' : 'błąd sieci'})`);
  }
  return res;
}

/** JWT → czas wygaśnięcia (ms). Bez weryfikacji podpisu — to tylko podpowiedź do cache'owania. */
function jwtExpiry(token) {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    if (payload.exp) return payload.exp * 1000;
  } catch { /* nie-JWT */ }
  return Date.now() + 23 * 3600_000;
}

/** Wymienia klucz API na token dostępowy. */
export async function exchangeToken(apiKey) {
  const res = await request(TOKEN_PATH, { method: 'POST', headers: { Accept: '*/*', Authorization: `ApiKey ${apiKey}` } });
  if (res.status === 401 || res.status === 403) throw new GarminError(400, 'GARMIN_KEY_REJECTED', 'Garmin odrzucił klucz API (nieprawidłowy, usunięty lub wygasły).');
  if (!res.ok) throw new GarminError(502, 'GARMIN_ERROR', `Garmin zwrócił błąd ${res.status} przy wymianie klucza.`);
  const token = (await res.text()).trim();
  if (!token) throw new GarminError(502, 'GARMIN_ERROR', 'Garmin zwrócił pustą odpowiedź przy wymianie klucza.');
  return { token, expiresAt: new Date(jwtExpiry(token)) };
}

async function getJson(token, path, params) {
  const res = await request(path, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, params });
  if (res.status === 401) throw new GarminError(401, 'GARMIN_TOKEN_EXPIRED', 'Token Garmin wygasł.');
  if (res.status === 403) throw new GarminError(403, 'GARMIN_FORBIDDEN', 'Garmin odmówił dostępu (klucz wygasł lub został usunięty).');
  if (!res.ok) throw new GarminError(502, 'GARMIN_ERROR', `Garmin zwrócił błąd ${res.status} (${path}).`);
  try { return await res.json(); } catch { throw new GarminError(502, 'GARMIN_ERROR', `Garmin zwrócił nie-JSON (${path}).`); }
}

// ---------- mapowanie odpowiedzi (tolerancyjne) ----------
const pick = (o, ...keys) => { for (const k of keys) if (o?.[k] !== undefined && o[k] !== null) return o[k]; return undefined; };
const num = (v) => { const n = typeof v === 'string' ? parseFloat(v) : v; return Number.isFinite(n) ? n : null; };
const list = (j) => (Array.isArray(j) ? j : pick(j, 'activities', 'activityList', 'dailySummaries', 'summaries', 'items', 'data', 'values') ?? []);

/** "2026-12-14 07:30:00" (czas lokalny/GMT z Garmina) → { date, iso } */
function parseStamp(s, asUtc) {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/.exec(String(s || ''));
  return m ? { date: m[1], iso: `${m[1]}T${m[2]}${asUtc ? 'Z' : ''}` } : null;
}

export function mapActivity(a) {
  const id = pick(a, 'activityId', 'id', 'summaryId');
  const local = parseStamp(pick(a, 'startTimeLocal', 'startLocal'), false);
  const gmt = parseStamp(pick(a, 'startTimeGMT', 'startTimeGmt', 'startGMT'), true);
  const epoch = num(pick(a, 'startTimeInSeconds', 'beginTimestamp'));
  const date = local?.date ?? gmt?.date ?? (epoch ? new Date(epoch * (epoch > 1e11 ? 1 : 1000)).toISOString().slice(0, 10) : null);
  if (id == null || !date) return null;
  const typeKey = pick(a.activityType, 'typeKey') ?? pick(a.activityTypeDTO, 'typeKey') ?? (typeof a.activityType === 'string' ? a.activityType : null);
  const dur = num(pick(a, 'duration', 'durationInSeconds', 'elapsedDuration')) ?? 0;
  const startedAt = gmt ? new Date(gmt.iso) : epoch ? new Date(epoch * (epoch > 1e11 ? 1 : 1000)) : null;
  return {
    externalId: String(id),
    date,
    startedAt: startedAt && !Number.isNaN(startedAt.getTime()) ? startedAt : null,
    type: mapGarminType(typeKey),
    name: String(pick(a, 'activityName', 'name', 'title') || 'Aktywność Garmin').slice(0, 120),
    durationS: Math.max(0, Math.min(172800, Math.round(dur))),
    distanceM: num(pick(a, 'distance', 'distanceInMeters')),
    caloriesKcal: Math.max(0, Math.min(20000, num(pick(a, 'calories', 'activeKilocalories', 'activeKcal')) ?? 0)),
    avgHr: num(pick(a, 'averageHR', 'averageHeartRate', 'averageHeartRateInBeatsPerMinute')),
    maxHr: num(pick(a, 'maxHR', 'maxHeartRate', 'maxHeartRateInBeatsPerMinute')),
    elevationGainM: num(a.elevationGain),
    steps: num(a.steps),
    avgSpeedMs: num(pick(a, 'averageSpeed')),
    aerobicTe: num(a.aerobicTrainingEffect),
  };
}

/**
 * Dzienne podsumowanie. Format v2 (/usersummary-service/v2/dailysummaries, potwierdzony na prawdziwych danych):
 *   { calendarDate, movement:{steps:{goal,value,distanceInMeters}, floorsAscended:{value}}, calories:{burnedActive,burnedResting},
 *     heartRate:{restingValue}, intensityMinutes:{moderate,vigorous}, stress:{avgLevel}, bodyBattery:{maxValue} }
 * oraz płaski format /stats/steps/daily: { calendarDate, totalSteps, totalDistance, stepGoal }.
 */
export function mapDaily(d) {
  const day = String(pick(d, 'calendarDate', 'date', 'summaryDate', 'day') || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const intens = d.intensityMinutes;
  return {
    day,
    steps: num(pick(d.movement?.steps, 'value') ?? pick(d, 'totalSteps', 'steps')),
    stepGoal: num(pick(d.movement?.steps, 'goal') ?? d.stepGoal),
    activeKcal: num(pick(d.calories, 'burnedActive') ?? pick(d, 'activeKilocalories', 'activeKcal', 'activeCalories')),
    restingKcal: num(pick(d.calories, 'burnedResting')),
    distanceM: num(pick(d.movement?.steps, 'distanceInMeters') ?? pick(d, 'totalDistanceMeters', 'totalDistance', 'distanceInMeters')),
    restingHr: num(pick(d.heartRate, 'restingValue') ?? pick(d, 'restingHeartRate', 'restingHeartRateInBeatsPerMinute', 'restingHr')),
    intensityMin: intens ? (num(intens.moderate) ?? 0) + 2 * (num(intens.vigorous) ?? 0) : null,
    stressAvg: num(d.stress?.avgLevel),
    bodyBattery: num(d.bodyBattery?.maxValue),
    floors: num(d.movement?.floorsAscended?.value),
  };
}

/** Odpowiedź /metrics-service/metrics/maxmet/daily: [{ generic:{ calendarDate, vo2MaxPreciseValue } }] → [{ day, vo2max }] */
export function mapVo2(rows) {
  return list(rows).map((r) => ({ day: String(r?.generic?.calendarDate || '').slice(0, 10), vo2max: num(r?.generic?.vo2MaxPreciseValue ?? r?.generic?.vo2MaxValue) }))
    .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.day) && r.vo2max != null);
}

// ---------- połączenie (klucz + token w bazie) ----------
export async function getConnection(db, userId) {
  return (await db.query('SELECT * FROM garmin_connections WHERE user_id = $1', [userId])).rows[0] ?? null;
}

export async function saveConnection(db, userId, { apiKey, keyExpiresAt, token }) {
  await db.query(
    `INSERT INTO garmin_connections (user_id, api_key_enc, key_expires_at, token_enc, token_expires_at, last_error)
     VALUES ($1,$2,$3,$4,$5,NULL)
     ON CONFLICT (user_id) DO UPDATE SET api_key_enc = EXCLUDED.api_key_enc, key_expires_at = EXCLUDED.key_expires_at,
       token_enc = EXCLUDED.token_enc, token_expires_at = EXCLUDED.token_expires_at, last_error = NULL`,
    [userId, encryptSecret(apiKey), keyExpiresAt ?? null, encryptSecret(token.token), token.expiresAt]);
}

/** Zwraca ważny token (z cache albo wymieniając klucz). */
async function validToken(db, conn) {
  if (conn.key_expires_at && new Date(conn.key_expires_at) < new Date()) {
    throw new GarminError(400, 'GARMIN_KEY_EXPIRED', 'Klucz API Garmin wygasł. Wygeneruj nowy w Garmin Connect i zapisz go w ustawieniach.');
  }
  if (conn.token_enc && conn.token_expires_at && new Date(conn.token_expires_at).getTime() - Date.now() > 10 * 60_000) {
    return decryptSecret(conn.token_enc);
  }
  const t = await exchangeToken(decryptSecret(conn.api_key_enc));
  await db.query('UPDATE garmin_connections SET token_enc = $2, token_expires_at = $3 WHERE user_id = $1', [conn.user_id, encryptSecret(t.token), t.expiresAt]);
  return t.token;
}

async function fetchActivities(token, startDate, endDate) {
  const out = [];
  const limit = 100;
  for (let start = 0; start < 500; start += limit) {
    const rows = list(await getJson(token, '/activitylist-service/activities/search/activities', { start, limit, startDate, endDate }));
    out.push(...rows);
    if (rows.length < limit) break;
  }
  return out;
}

async function fetchDailies(token, startDate, endDate) {
  const out = [];
  for (let s = startDate; s <= endDate; s = addDays(s, 14)) {
    const e = addDays(s, 13) < endDate ? addDays(s, 13) : endDate;
    out.push(...list(await getJson(token, '/usersummary-service/v2/dailysummaries', { startDate: s, endDate: e })));
  }
  return out;
}

async function fetchStepsFallback(token, startDate, endDate) {
  return list(await getJson(token, `/usersummary-service/stats/steps/daily/${startDate}/${endDate}`));
}

/** Synchronizacja: aktywności + dzienne podsumowania z ostatnich `days` dni (wpisy ręczne nie są nadpisywane). */
export async function syncUser(db, userId, { days = 14, today }) {
  const conn = await getConnection(db, userId);
  if (!conn) throw new GarminError(400, 'GARMIN_NOT_CONNECTED', 'Garmin nie jest połączony.');
  const end = today;
  const start = addDays(end, -Math.max(1, Math.min(90, days)) + 1);
  const result = { activities: 0, days: 0, unrecognized: 0, warnings: [] };
  try {
    let token = await validToken(db, conn);
    const run = async (fn) => {
      try { return await fn(token); } catch (err) {
        if (err.code !== 'GARMIN_TOKEN_EXPIRED') throw err;
        const t = await exchangeToken(decryptSecret(conn.api_key_enc)); // token mógł wygasnąć wcześniej niż jwt.exp
        token = t.token;
        await db.query('UPDATE garmin_connections SET token_enc = $2, token_expires_at = $3 WHERE user_id = $1', [userId, encryptSecret(t.token), t.expiresAt]);
        return fn(token);
      }
    };

    const rawActs = await run((t) => fetchActivities(t, start, end));
    for (const raw of rawActs) {
      const a = mapActivity(raw);
      if (!a) { result.unrecognized++; continue; }
      await db.query(
        `INSERT INTO activities (user_id, source, external_id, activity_date, started_at, type, name, duration_s, distance_m, calories_kcal, avg_hr, max_hr,
                                elevation_gain_m, steps, avg_speed_ms, aerobic_te)
         VALUES ($1,'garmin',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
         ON CONFLICT (user_id, source, external_id) WHERE external_id IS NOT NULL DO UPDATE SET
           activity_date = EXCLUDED.activity_date, started_at = EXCLUDED.started_at, type = EXCLUDED.type, name = EXCLUDED.name,
           duration_s = EXCLUDED.duration_s, distance_m = EXCLUDED.distance_m, calories_kcal = EXCLUDED.calories_kcal,
           avg_hr = EXCLUDED.avg_hr, max_hr = EXCLUDED.max_hr, elevation_gain_m = EXCLUDED.elevation_gain_m, steps = EXCLUDED.steps,
           avg_speed_ms = EXCLUDED.avg_speed_ms, aerobic_te = EXCLUDED.aerobic_te, updated_at = now()`,
        [userId, a.externalId, a.date, a.startedAt, a.type, a.name, a.durationS, a.distanceM,
          a.caloriesKcal, a.avgHr != null ? Math.round(a.avgHr) : null, a.maxHr != null ? Math.round(a.maxHr) : null,
          a.elevationGainM, a.steps != null ? Math.round(a.steps) : null, a.avgSpeedMs, a.aerobicTe]);
      result.activities++;
    }
    if (rawActs.length && !result.activities) {
      throw new GarminError(502, 'GARMIN_FORMAT', `Nie rozpoznano formatu aktywności z Garmina (pola: ${Object.keys(rawActs[0]).slice(0, 12).join(', ')}).`);
    }

    let dailies = [];
    try {
      dailies = (await run((t) => fetchDailies(t, start, end))).map(mapDaily).filter(Boolean);
      if (!dailies.some((d) => d.steps != null)) dailies = (await run((t) => fetchStepsFallback(t, start, end))).map(mapDaily).filter(Boolean);
    } catch (err) {
      result.warnings.push(`Podsumowania dzienne (kroki): ${err.message}`);
    }
    const int = (v) => (v != null ? Math.round(v) : null);
    for (const d of dailies) {
      await db.query(
        `INSERT INTO daily_activity (user_id, day, steps, step_goal, active_kcal, resting_kcal, distance_m, resting_hr, intensity_min, stress_avg, body_battery, floors, source)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'garmin')
         ON CONFLICT (user_id, day) DO UPDATE SET
           -- Pomiar z zegarka ma pierwszeństwo przed ręcznym wpisem; ręczne kroki zostają tylko, gdy Garmin ich nie zwrócił.
           steps = COALESCE(EXCLUDED.steps, daily_activity.steps),
           source = CASE WHEN EXCLUDED.steps IS NOT NULL THEN 'garmin' ELSE daily_activity.source END,
           step_goal = COALESCE(EXCLUDED.step_goal, daily_activity.step_goal),
           active_kcal = COALESCE(EXCLUDED.active_kcal, daily_activity.active_kcal), resting_kcal = COALESCE(EXCLUDED.resting_kcal, daily_activity.resting_kcal),
           distance_m = COALESCE(EXCLUDED.distance_m, daily_activity.distance_m), resting_hr = COALESCE(EXCLUDED.resting_hr, daily_activity.resting_hr),
           intensity_min = COALESCE(EXCLUDED.intensity_min, daily_activity.intensity_min), stress_avg = COALESCE(EXCLUDED.stress_avg, daily_activity.stress_avg),
           body_battery = COALESCE(EXCLUDED.body_battery, daily_activity.body_battery), floors = COALESCE(EXCLUDED.floors, daily_activity.floors),
           updated_at = now()`,
        [userId, d.day, int(d.steps), int(d.stepGoal), d.activeKcal, d.restingKcal, d.distanceM, int(d.restingHr), int(d.intensityMin), int(d.stressAvg), int(d.bodyBattery), int(d.floors)]);
      result.days++;
    }
    try { // VO2max (nie krytyczne)
      const vo2 = mapVo2(await run((t) => getJson(t, `/metrics-service/metrics/maxmet/daily/${start}/${end}`)));
      for (const v of vo2) {
        await db.query(`INSERT INTO daily_activity (user_id, day, vo2max, source) VALUES ($1,$2,$3,'garmin')
          ON CONFLICT (user_id, day) DO UPDATE SET vo2max = EXCLUDED.vo2max`, [userId, v.day, v.vo2max]);
      }
    } catch (err) { result.warnings.push(`VO2max: ${err.message}`); }
    await db.query('UPDATE garmin_connections SET last_sync_at = now(), last_error = $2 WHERE user_id = $1', [userId, result.warnings[0] ?? null]);
    return result;
  } catch (err) {
    await db.query('UPDATE garmin_connections SET last_error = $2 WHERE user_id = $1', [userId, String(err.message).slice(0, 300)]);
    throw err;
  }
}
