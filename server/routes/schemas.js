import { z } from 'zod';
import { ACTIVITY_LEVELS, BODY_TYPES, GENRE_KEYS, MIN_AGE } from '../../shared/constants.js';
import { GOAL_TYPES, MAX_GAIN_PACE, PACES, MEALS, ageFromBirthDate } from '../../shared/nutrition-calc.js';
import { isValidTimeZone } from '../lib/dates.js';

export const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data w formacie RRRR-MM-DD').refine((s) => {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}, 'Nieprawidłowa data');

export const email = z.string().trim().toLowerCase().max(200).email('Podaj poprawny adres e-mail');
export const password = z.string().min(10, 'Hasło musi mieć co najmniej 10 znaków').max(200);

export const sex = z.enum(['female', 'male'], 'Wybierz płeć');
export const bodyType = z.enum(BODY_TYPES);
export const activityLevel = z.enum(ACTIVITY_LEVELS);
export const goalType = z.enum(GOAL_TYPES);
export const genre = z.enum(GENRE_KEYS);
export const mealKey = z.enum(Object.keys(MEALS));
export const timezone = z.string().refine(isValidTimeZone, 'Nieznana strefa czasowa');

export const birthDate = dateStr.refine(
  (s) => ageFromBirthDate(s) >= MIN_AGE, `Aplikacja jest dla osób, które ukończyły ${MIN_AGE} lat`)
  .refine((s) => ageFromBirthDate(s) <= 110, 'Nieprawidłowa data urodzenia');

export const heightCm = z.number().min(120, 'Wzrost 120–230 cm').max(230, 'Wzrost 120–230 cm');
export const weightKg = z.number().min(35, 'Waga 35–300 kg').max(300, 'Waga 35–300 kg');

const mealItem = z.union([mealKey, z.object({ key: mealKey, name: z.string().trim().min(1).max(30).optional() })]);
export const mealConfig = z.array(mealItem).min(1).max(6);

const paceNum = z.number().refine((n) => PACES.includes(n), 'Tempo: 0,25 / 0,5 / 0,75 / 1 kg na tydzień');

/** Cel: typ + waga docelowa + tempo (waga docelowa i tempo opcjonalne przy maintain). */
export const goalInput = z.object({
  goalType,
  targetWeightKg: weightKg.optional(),
  paceKgWeek: paceNum.optional(),
}).superRefine((g, ctx) => {
  if (g.goalType !== 'maintain' && g.targetWeightKg === undefined) {
    ctx.addIssue({ code: 'custom', path: ['targetWeightKg'], message: 'Podaj wagę docelową' });
  }
  if (g.goalType === 'gain' && g.paceKgWeek !== undefined && g.paceKgWeek > MAX_GAIN_PACE) {
    ctx.addIssue({ code: 'custom', path: ['paceKgWeek'], message: 'Przy przybieraniu na wadze maksymalnie 0,5 kg tygodniowo' });
  }
});
