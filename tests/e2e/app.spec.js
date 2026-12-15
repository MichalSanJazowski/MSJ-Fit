import { test, expect } from '@playwright/test';

const uid = () => Math.random().toString(36).slice(2, 8);

async function register(page, email) {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole('link', { name: 'Zarejestruj się' }).click();
  await page.getByLabel('Imię').fill('Test');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel(/^Hasło/).fill('bardzo-tajne-haslo');
  await page.getByRole('button', { name: 'Utwórz konto' }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
}

async function onboard(page) {
  const next = page.getByRole('button', { name: /^(Dalej|Zaczynamy)$/ });
  await expect(next).toBeDisabled();
  await page.getByRole('button', { name: /Mężczyzna/ }).click();
  await next.click();
  await page.getByLabel('Data urodzenia').fill('1990-05-20');
  await page.getByLabel('Wzrost').fill('180');
  await page.getByLabel('Waga').fill('85');
  await next.click();
  await page.getByRole('button', { name: /Zwykła/ }).click();
  await next.click();
  await page.getByRole('button', { name: /Umiarkowana aktywność/ }).click();
  await next.click();
  await expect(page.getByText('85 kg →')).toBeVisible();
  await next.click();
  await page.getByRole('button', { name: /Lo-fi/ }).click();
  await next.click();
  await expect(page.getByText('kcal / dzień')).toBeVisible();
  await expect(next).toBeDisabled(); // brak zgody RODO
  await page.getByLabel(/Wyrażam wyraźną zgodę/).check();
  await next.click();
  await expect(page.getByRole('heading', { name: 'Cześć, Test' })).toBeVisible();
}

test('rejestracja → onboarding → dziennik → statystyki → cele → wylogowanie', async ({ page }) => {
  const errors = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log('[browser]', m.type(), m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await register(page, `e2e-${uid()}@test.pl`);
  await onboard(page);

  // Strona główna: pierścień kalorii, paski makro, karty posiłków, sylwetka, odtwarzacz
  await expect(page.locator('msj-kcal-ring')).toContainText('Pozostało');
  await expect(page.locator('msj-macro-bars')).toContainText('Białko');
  await expect(page.locator('msj-meal-card')).toHaveCount(4);
  await expect(page.locator('msj-avatar')).toBeVisible();
  await expect(page.locator('msj-player')).toBeVisible();
  // Zmiana typu sylwetki z ekranu głównego
  const avatar = page.locator('msj-avatar').first();
  const before = await avatar.getAttribute('body');
  await page.locator('#body-btn').click();
  await page.getByRole('dialog').locator('[data-body="athletic"]').click();
  await expect(avatar).toHaveAttribute('body', 'athletic');
  expect(before).not.toBe('athletic');
  await expect(page.locator('#body-btn')).toContainText('atletyczna');
  const goalKcal = await page.locator('.ring-eq b').first().innerText();
  expect(Number(goalKcal.replace(/\s/g, ''))).toBeGreaterThan(1500);

  // Dodanie produktu z wyszukiwarki (bez ogonków)
  await page.getByRole('button', { name: 'Dodaj produkt do: Śniadanie' }).click();
  await expect(page).toHaveURL(/\/add/);
  await page.getByLabel('Szukaj produktu').fill('jablko');
  await page.getByRole('button', { name: /Jabłko/ }).first().click();
  const grams = page.getByLabel(/^Ilość/);
  await grams.fill('200');
  await expect(page.locator('#p-nutr')).toContainText('104'); // 52 kcal/100 g × 2
  await page.getByRole('dialog').getByRole('button', { name: 'Dodaj do dziennika' }).click();
  await expect(page.getByText('Dodano do dziennika')).toBeVisible();

  // Dziennik: wpis jest, edycja gramatury przelicza kcal
  await page.goto('/diary');
  const entry = page.locator('.entry', { hasText: 'Jabłko' });
  await expect(entry).toBeVisible();
  await entry.click();
  await page.getByLabel(/^Ilość/).fill('100');
  await page.getByRole('dialog').getByRole('button', { name: 'Zapisz' }).click();
  await expect(page.locator('.entry', { hasText: 'Jabłko' })).toContainText('52');
  await expect(page.getByText('Podsumowanie dnia')).toBeVisible();

  // Szybko dodaj kalorie
  await page.getByRole('button', { name: /Szybko dodaj kalorie/ }).click();
  await page.locator('#q-kcal').fill('300');
  await page.getByRole('dialog').getByRole('button', { name: 'Dodaj', exact: true }).click();
  await expect(page.locator('.entry', { hasText: 'Szybkie kalorie' })).toBeVisible();

  // Statystyki
  await page.goto('/stats');
  await expect(page.locator('.chart').first()).toBeVisible();
  await page.getByRole('tab', { name: 'Miesiąc' }).click();
  await expect(page.getByText('Najczęściej jedzone produkty')).toBeVisible();
  await page.getByRole('tab', { name: 'Dzień', exact: true }).click();
  await expect(page.getByText('Podział kalorii na posiłki')).toBeVisible();

  // Cele + waga
  await page.goto('/goals');
  await expect(page.getByText('Obecny cel: schudnąć')).toBeVisible();
  await page.getByRole('button', { name: /Dodaj pomiar/ }).click();
  await page.getByLabel('Waga').fill('84.2');
  await page.getByRole('dialog').getByRole('button', { name: 'Zapisz', exact: true }).click();
  await expect(page.locator('.list-item', { hasText: '84,2 kg' })).toBeVisible();

  // Profil → wyloguj
  await page.goto('/profile');
  await page.getByRole('button', { name: 'Wyloguj się' }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('logowanie i ochrona tras', async ({ page }) => {
  await page.goto('/diary');
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel('E-mail').fill('nie-ma@test.pl');
  await page.getByLabel('Hasło', { exact: true }).fill('zle-haslo-12345');
  await expect(page.locator('#f-password')).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Pokaż hasło' }).click();
  await expect(page.locator('#f-password')).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Ukryj hasło' }).click();
  await expect(page.locator('#f-password')).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Zaloguj się' }).click();
  await expect(page.getByText('Nieprawidłowy e-mail lub hasło')).toBeVisible();
});
