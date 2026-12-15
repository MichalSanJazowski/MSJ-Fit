-- Aktywność fizyczna: treningi (ręczne lub z Garmin Connect), dzienne podsumowania (kroki…) i połączenie z Garminem.

CREATE TABLE activities (
  id            bigserial PRIMARY KEY,
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source        text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'garmin')),
  external_id   text,                       -- id aktywności po stronie Garmina (idempotentna synchronizacja)
  activity_date date NOT NULL,              -- dzień lokalny użytkownika
  started_at    timestamptz,
  type          text NOT NULL DEFAULT 'other',
  name          text NOT NULL,
  duration_s    integer NOT NULL CHECK (duration_s BETWEEN 0 AND 172800),
  distance_m    numeric(10,1) CHECK (distance_m IS NULL OR distance_m >= 0),
  calories_kcal numeric(7,1) NOT NULL DEFAULT 0 CHECK (calories_kcal >= 0 AND calories_kcal <= 20000),
  avg_hr        smallint CHECK (avg_hr IS NULL OR avg_hr BETWEEN 20 AND 260),
  max_hr        smallint CHECK (max_hr IS NULL OR max_hr BETWEEN 20 AND 260),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX activities_external_uq ON activities (user_id, source, external_id) WHERE external_id IS NOT NULL;
CREATE INDEX activities_user_date_idx ON activities (user_id, activity_date);

CREATE TABLE daily_activity (
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day         date NOT NULL,
  steps       integer CHECK (steps IS NULL OR steps BETWEEN 0 AND 200000),
  active_kcal numeric(7,1) CHECK (active_kcal IS NULL OR active_kcal BETWEEN 0 AND 20000),
  distance_m  numeric(10,1),
  resting_hr  smallint CHECK (resting_hr IS NULL OR resting_hr BETWEEN 20 AND 200),
  source      text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'garmin')),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, day)
);

-- Osobisty klucz API Garmin Connect (szyfrowany AES-256-GCM) + zbuforowany token dostępowy (ważny 24 h).
CREATE TABLE garmin_connections (
  user_id          uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  api_key_enc      text NOT NULL,
  key_expires_at   timestamptz,
  token_enc        text,
  token_expires_at timestamptz,
  last_sync_at     timestamptz,
  last_error       text,
  created_at       timestamptz NOT NULL DEFAULT now()
);
