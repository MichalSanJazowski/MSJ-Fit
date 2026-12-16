-- Paleta kolorów interfejsu (obok trybu jasny/ciemny). Dozwolone wartości pilnuje API (shared/themes.js).
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS palette text NOT NULL DEFAULT 'violet';
