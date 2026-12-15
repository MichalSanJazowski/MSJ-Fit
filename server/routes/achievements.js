// Gwiazdki, poziom i odznaki użytkownika. GET /achievements wylicza odznaki z aktywności (idempotentnie), zapisuje nowe
// i zwraca stan do wyświetlenia + „nowe” do pokazania gratulacji; POST /achievements/seen oznacza je jako zobaczone.
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { todayIn } from '../lib/dates.js';
import { dateStr } from './schemas.js';
import { getProfile } from '../services/goals.js';
import { syncAwards } from '../services/awards.js';
import { activityStars, catalog, levelFor, REPEATABLE } from '../../shared/achievements.js';

const router = Router();
router.use(requireAuth);

const day = (v) => String(v).slice(0, 10);

router.get('/achievements', async (req, res) => {
  const profile = await getProfile({ query }, req.user.id);
  const q = z.object({ date: dateStr.optional() }).parse(req.query);
  const today = q.date ?? todayIn(profile.timezone);

  const { acts, awards } = await syncAwards({ query }, req.user.id, { birthDate: profile.birth_date ? day(profile.birth_date) : undefined, today });

  const actStars = acts.reduce((s, a) => s + activityStars(a), 0);
  const badgeStars = awards.reduce((s, a) => s + a.stars, 0);
  const total = actStars + badgeStars;
  const todayStars = acts.filter((a) => a.date === today).reduce((s, a) => s + activityStars(a), 0)
    + awards.filter((a) => a.date === today).reduce((s, a) => s + a.stars, 0);

  const earnedKeys = new Set(awards.map((a) => a.key));
  const countOf = (prefix) => awards.filter((a) => a.key.startsWith(prefix)).length;
  res.json({
    stars: total, activityStars: actStars, badgeStars, level: levelFor(total), today: { date: today, stars: todayStars },
    activities: acts.length,
    awards,
    unseen: awards.filter((a) => !a.seen).sort((a, b) => (a.special === 'proud' ? 1 : 0) - (b.special === 'proud' ? 1 : 0)),
    catalog: [
      ...catalog().map((c) => ({ ...c, earned: earnedKeys.has(c.key), earnedOn: awards.find((a) => a.key === c.key)?.date ?? null })),
      ...REPEATABLE.map((c) => ({ ...c, repeatable: true, count: countOf(`${c.key}:`), earned: countOf(`${c.key}:`) > 0 })),
    ],
  });
});

router.post('/achievements/seen', async (req, res) => {
  const { rowCount } = await query('UPDATE user_awards SET seen_at = now() WHERE user_id = $1 AND seen_at IS NULL', [req.user.id]);
  res.json({ ok: true, marked: rowCount });
});

export default router;
