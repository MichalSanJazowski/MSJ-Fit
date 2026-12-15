// Mapowanie wierszy bazy (snake_case) na JSON dla klienta (camelCase).
const camel = (s) => s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());

export function camelize(row) {
  if (!row) return row;
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [camel(k), v]));
}

export const userDto = (u) => ({
  id: u.id,
  email: u.email,
  displayName: u.display_name ?? u.displayName,
  onboardingStep: u.onboarding_step ?? u.onboardingStep,
  healthConsent: Boolean(u.health_consent_at ?? u.healthConsentAt),
});

export const profileDto = (p) => {
  if (!p) return null;
  const { user_id, ...rest } = p; // eslint-disable-line no-unused-vars
  return camelize(rest);
};

export const goalDto = (g) => {
  if (!g) return null;
  const { user_id, created_at, ...rest } = g; // eslint-disable-line no-unused-vars
  return camelize(rest);
};

export const productDto = (p) => {
  if (!p) return null;
  const { search_text, created_by, updated_at, ...rest } = p; // eslint-disable-line no-unused-vars
  return camelize(rest);
};

export const entryDto = (e) => {
  const { user_id, client_id, ...rest } = e; // eslint-disable-line no-unused-vars
  return camelize(rest);
};

/** Pola produktu (na 100 g) w kolejności kolumn tabeli products. */
export const PRODUCT_NUTRIENT_COLUMNS = [
  'kcal', 'protein_g', 'carbs_g', 'sugars_g', 'fat_g', 'saturated_fat_g', 'fiber_g', 'salt_g',
];
