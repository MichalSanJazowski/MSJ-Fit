import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { goalBundle, getProfile, recalcGoal } from '../services/goals.js';
import { profileDto, userDto } from '../lib/mappers.js';
import { todayIn } from '../lib/dates.js';
import { birthDate, activityLevel, bodyType, genre, heightCm, mealConfig, sex, timezone } from './schemas.js';
import { PALETTE_IDS } from '../../shared/themes.js';

const router = Router();
router.use(requireAuth);

async function meBody(userId, user) {
  const profile = await getProfile({ query }, userId);
  let bundle = null;
  if (profile) {
    const today = todayIn(profile.timezone);
    // Samoczynne przeliczenie (np. po urodzinach) — tworzy nowy wiersz tylko, gdy cel się zmienił.
    await recalcGoal({ query }, userId, today);
    bundle = await goalBundle({ query }, userId, today);
  }
  return {
    user: userDto(user),
    profile: profileDto(profile),
    goal: bundle?.goal ?? null,
    plan: bundle?.plan ?? null,
    currentWeightKg: bundle?.currentWeightKg ?? null,
    progress: bundle?.progress ?? null,
    reached: bundle?.reached ?? false,
  };
}

router.get('/me', async (req, res) => {
  const { rows } = await query(
    'SELECT id, email, display_name, onboarding_step, health_consent_at FROM users WHERE id = $1', [req.user.id]);
  res.json(await meBody(req.user.id, rows[0]));
});

const profilePatch = z.object({
  displayName: z.string().trim().min(1).max(50),
  sex, birthDate, heightCm, bodyType, activityLevel,
  musicGenre: genre.nullable(),
  musicEnabled: z.boolean(),
  musicVolume: z.number().min(0).max(1),
  timezone,
  mealConfig,
  theme: z.enum(['system', 'light', 'dark']),
  palette: z.enum(PALETTE_IDS),
  voiceNotifications: z.boolean(),
}).partial().strict();

const PLAN_FIELDS = ['sex', 'birthDate', 'heightCm', 'bodyType', 'activityLevel'];
const COLUMN = {
  sex: 'sex', birthDate: 'birth_date', heightCm: 'height_cm', bodyType: 'body_type', activityLevel: 'activity_level',
  musicGenre: 'music_genre', musicEnabled: 'music_enabled', musicVolume: 'music_volume',
  timezone: 'timezone', mealConfig: 'meal_config', theme: 'theme', palette: 'palette', voiceNotifications: 'voice_notifications',
};

router.patch('/profile', async (req, res) => {
  const body = profilePatch.parse(req.body);
  const profile = await getProfile({ query }, req.user.id);
  if (!profile) {
    return res.status(409).json({ error: { code: 'ONBOARDING_REQUIRED', message: 'Najpierw dokończ onboarding' } });
  }
  const sets = [];
  const vals = [];
  for (const [k, col] of Object.entries(COLUMN)) {
    if (body[k] === undefined) continue;
    vals.push(k === 'mealConfig' ? JSON.stringify(body[k]) : body[k]);
    sets.push(`${col} = $${vals.length}${k === 'mealConfig' ? '::jsonb' : ''}`);
  }
  if (sets.length) {
    vals.push(req.user.id);
    await query(`UPDATE profiles SET ${sets.join(', ')}, updated_at = now() WHERE user_id = $${vals.length}`, vals);
  }
  if (body.displayName) await query('UPDATE users SET display_name = $1 WHERE id = $2', [body.displayName, req.user.id]);

  let goalChanged = false;
  if (PLAN_FIELDS.some((f) => body[f] !== undefined)) {
    const tz = body.timezone ?? profile.timezone;
    ({ changed: goalChanged } = await recalcGoal({ query }, req.user.id, todayIn(tz)));
  }
  const { rows } = await query(
    'SELECT id, email, display_name, onboarding_step, health_consent_at FROM users WHERE id = $1', [req.user.id]);
  res.json({ ...(await meBody(req.user.id, rows[0])), goalChanged });
});

export default router;
