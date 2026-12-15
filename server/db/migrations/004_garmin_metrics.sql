-- Dodatkowe dane z Garmin Connect (pola potwierdzone na prawdziwych odpowiedziach Personal API).
ALTER TABLE daily_activity
  ADD COLUMN step_goal     integer,        -- dzienny cel kroków ustawiony w Garminie
  ADD COLUMN resting_kcal  numeric(7,1),   -- calories.burnedResting
  ADD COLUMN intensity_min integer,        -- minuty intensywne: umiarkowane + 2 × intensywne (jak w celu tygodniowym Garmina)
  ADD COLUMN stress_avg    smallint,       -- stress.avgLevel (0–100)
  ADD COLUMN body_battery  smallint,       -- bodyBattery.maxValue (0–100)
  ADD COLUMN floors        smallint,       -- piętra w górę
  ADD COLUMN vo2max        numeric(4,1);   -- szacowane VO2max (metrics-service)

ALTER TABLE activities
  ADD COLUMN elevation_gain_m numeric(7,1),
  ADD COLUMN steps            integer,
  ADD COLUMN avg_speed_ms     numeric(6,3),  -- m/s (tempo = 1000 / (60 × v) min/km)
  ADD COLUMN aerobic_te       numeric(3,1);  -- aerobowy efekt treningowy (0–5)
