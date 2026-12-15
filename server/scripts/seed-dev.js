// Dane demonstracyjne do developmentu: konto demo@msjfit.local / demo-haslo-12345, 14 dni dziennika, wagi.
// Idempotentne: jeśli konto demo już istnieje, nic nie robi.
import { pool, tx } from '../db/pool.js';
import { migrate } from '../db/migrate.js';
import { hashPassword } from '../lib/security.js';
import { recalcGoal } from '../services/goals.js';
import { createEntry } from '../routes/diary.js';
import { addDays, todayIn } from '../lib/dates.js';

await migrate(pool);
const email = 'demo@msjfit.local';
const existing = await pool.query('SELECT 1 FROM users WHERE email = $1', [email]);
if (existing.rowCount) {
  console.log(`Konto ${email} już istnieje — pomijam.`);
  await pool.end();
  process.exit(0);
}
const today = todayIn('Europe/Warsaw');

await tx(async (c) => {
  const { rows } = await c.query(
    `INSERT INTO users (email, password_hash, display_name, health_consent_at, onboarding_step)
     VALUES ($1,$2,'Demo', now(), 7) RETURNING id`, [email, await hashPassword('demo-haslo-12345')]);
  const id = rows[0].id;
  await c.query(
    `INSERT INTO profiles (user_id, sex, birth_date, height_cm, body_type, activity_level, music_genre)
     VALUES ($1,'male','1992-04-12',180,'average','moderate','lofi')`, [id]);
  for (let i = 28; i >= 0; i -= 4) {
    await c.query('INSERT INTO weight_logs (user_id, log_date, weight_kg) VALUES ($1,$2,$3)',
      [id, addDays(today, -i), Math.round((86 - (28 - i) * 0.08) * 10) / 10]);
  }
  await recalcGoal(c, id, today, { goalType: 'lose', targetWeightKg: 78, paceKgWeek: 0.5 }, { explicit: true });

  const foods = (await c.query("SELECT id, name FROM products WHERE source = 'usda' ORDER BY id")).rows;
  if (!foods.length) { console.log('Brak produktów — uruchom najpierw `npm run seed:basic`.'); return; }
  const pick = (name) => foods.find((f) => f.name.startsWith(name));
  const plan = {
    breakfast: [['Płatki owsiane', 60], ['Mleko 2%', 200], ['Banan', 120]],
    lunch: [['Ryż biały (gotowany)', 200], ['Pierś z kurczaka (gotowana)', 150], ['Brokuły', 120]],
    dinner: [['Chleb razowy', 80], ['Jajko kurze', 110], ['Pomidor', 120]],
    snacks: [['Jogurt grecki', 150], ['Migdały', 25]],
  };
  for (let d = 13; d >= 0; d--) {
    for (const [meal, items] of Object.entries(plan)) {
      for (const [name, grams] of items) {
        const p = pick(name);
        if (!p) continue;
        const jitter = 0.8 + ((d * 7 + grams) % 5) * 0.1;
        await createEntry(c, id, { entryDate: addDays(today, -d), meal, productId: p.id, amountG: Math.round(grams * jitter) });
      }
    }
  }
});
console.log(`Gotowe. Zaloguj się: ${email} / demo-haslo-12345`);
await pool.end();
