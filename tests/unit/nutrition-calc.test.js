import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ageFromBirthDate, calcBmr, calcTdee, computePlan, scaleNutrients, sumNutrients,
  macrosMatchKcal, isValidEan, addDays, normalizeMealConfig, dailyDeltaKcal,
} from '../../shared/nutrition-calc.js';

const base = {
  sex: 'male', birthDate: '1996-03-10', heightCm: 180, weightKg: 85,
  bodyType: 'average', activityLevel: 'moderate', today: '2026-06-01',
};

test('przykład kontrolny z §3.5', () => {
  const plan = computePlan({ ...base, goalType: 'lose', targetWeightKg: 75, paceKgWeek: 0.5 });
  assert.equal(plan.age, 30);
  assert.equal(plan.bmr, 1830);
  assert.equal(plan.tdee, 2837); // 2836,5
  assert.equal(plan.kcalTarget, 2290);
  assert.equal(plan.proteinG, 136);
  assert.equal(plan.fatG, 69);
  assert.equal(plan.carbsG, 281);
  assert.equal(plan.weeks, 20);
  assert.equal(plan.etaDate, '2026-10-19');
  assert.equal(plan.limited, false);
});

test('BMR kobiety i mężczyzny', () => {
  assert.equal(calcBmr({ sex: 'male', weightKg: 85, heightCm: 180, age: 30 }), 1830);
  assert.equal(calcBmr({ sex: 'female', weightKg: 60, heightCm: 165, age: 25 }), 1345.25); // 600+1031,25-125-161
  assert.equal(calcTdee(1830, 'moderate'), 2836.5);
});

test('1 kg/tydz. = 1100 kcal/dzień, 0,5 = 550', () => {
  assert.equal(dailyDeltaKcal(0.5), 550);
  assert.equal(dailyDeltaKcal(1), 1100);
});

test('wiek uwzględnia urodziny', () => {
  assert.equal(ageFromBirthDate('2000-06-15', '2026-06-14'), 25);
  assert.equal(ageFromBirthDate('2000-06-15', '2026-06-15'), 26);
});

test('bezpieczne minimum kcal ogranicza tempo i podaje nową datę', () => {
  const plan = computePlan({
    sex: 'female', birthDate: '1990-01-01', heightCm: 160, weightKg: 60, bodyType: 'slim',
    activityLevel: 'sedentary', goalType: 'lose', targetWeightKg: 55, paceKgWeek: 1.0, today: '2026-06-01',
  });
  assert.equal(plan.kcalTarget, 1200);
  assert.equal(plan.limited, true);
  assert.ok(plan.effectivePace < 1.0 && plan.effectivePace >= 0);
  assert.ok(plan.etaDate === null || plan.etaDate > '2026-06-01');
});

test('przytycie: tempo przycięte do 0,5, kcal powyżej TDEE', () => {
  const plan = computePlan({ ...base, goalType: 'gain', targetWeightKg: 90, paceKgWeek: 1.0 });
  assert.equal(plan.paceKgWeek, 0.5);
  assert.equal(plan.kcalTarget, 3390); // 2836,5 + 550 = 3386,5
});

test('maintain: cel = TDEE, brak daty', () => {
  const plan = computePlan({ ...base, goalType: 'maintain' });
  assert.equal(plan.kcalTarget, 2840);
  assert.equal(plan.etaDate, null);
  assert.equal(plan.weeks, 0);
});

test('heavy: białko liczone od wagi docelowej', () => {
  const plan = computePlan({ ...base, weightKg: 120, bodyType: 'heavy', goalType: 'lose', targetWeightKg: 90, paceKgWeek: 0.5 });
  assert.equal(plan.proteinG, Math.round(1.6 * 90));
});

test('scaleNutrients i sumNutrients', () => {
  const per100 = { kcal: 52, proteinG: 0.3, carbsG: 14, sugarsG: 10, fatG: 0.2, saturatedFatG: null, fiberG: 2.4, saltG: 0 };
  const s = scaleNutrients(per100, 150);
  assert.equal(s.kcal, 78);
  assert.equal(s.carbsG, 21);
  assert.equal(s.saturatedFatG, null);
  const sum = sumNutrients([s, s]);
  assert.equal(sum.kcal, 156);
});

test('walidacja kcal ≈ 4B+4W+9T', () => {
  assert.ok(macrosMatchKcal({ kcal: 52, proteinG: 0.3, carbsG: 12, fatG: 0.2 }));
  assert.ok(!macrosMatchKcal({ kcal: 500, proteinG: 1, carbsG: 1, fatG: 1 }));
});

test('suma kontrolna EAN', () => {
  assert.ok(isValidEan('4006381333931'));
  assert.ok(!isValidEan('4006381333932'));
  assert.ok(isValidEan('96385074')); // EAN-8
  assert.ok(isValidEan('036000291452')); // UPC-A
  assert.ok(!isValidEan('abc'));
});

test('addDays i konfiguracja posiłków', () => {
  assert.equal(addDays('2026-02-28', 1), '2026-03-01');
  assert.equal(addDays('2026-01-01', -1), '2025-12-31');
  const cfg = normalizeMealConfig(['dinner', { key: 'breakfast', name: 'Poranek' }, 'xyz']);
  assert.deepEqual(cfg, [{ key: 'breakfast', name: 'Poranek' }, { key: 'dinner', name: 'Kolacja' }]);
});
