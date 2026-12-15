CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pgcrypto; -- gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS citext;

CREATE TABLE users (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email           citext UNIQUE NOT NULL,
  password_hash   text NOT NULL,
  display_name    text NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  health_consent_at timestamptz,
  onboarding_step smallint NOT NULL DEFAULT 0
);

CREATE TABLE sessions (
  id          text PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  user_agent  text
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

CREATE TABLE profiles (
  user_id        uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  sex            text NOT NULL CHECK (sex IN ('female','male')),
  birth_date     date NOT NULL,
  height_cm      numeric(5,1) NOT NULL,
  body_type      text NOT NULL CHECK (body_type IN ('slim','average','athletic','heavy')),
  activity_level text NOT NULL CHECK (activity_level IN ('sedentary','light','moderate','active','very_active')),
  music_genre    text,
  music_volume   numeric(3,2) NOT NULL DEFAULT 0.6,
  music_enabled  boolean NOT NULL DEFAULT true,
  timezone       text NOT NULL DEFAULT 'Europe/Warsaw',
  meal_config    jsonb NOT NULL DEFAULT '["breakfast","lunch","dinner","snacks"]',
  theme          text NOT NULL DEFAULT 'system',
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE weight_logs (
  id         bigserial PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  log_date   date NOT NULL,
  weight_kg  numeric(5,1) NOT NULL,
  UNIQUE (user_id, log_date)
);

CREATE TABLE goals (
  id              bigserial PRIMARY KEY,
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  valid_from      date NOT NULL,
  goal_type       text NOT NULL CHECK (goal_type IN ('lose','maintain','gain')),
  start_weight_kg numeric(5,1) NOT NULL,
  target_weight_kg numeric(5,1) NOT NULL,
  pace_kg_week    numeric(3,2) NOT NULL DEFAULT 0,
  kcal_target     integer NOT NULL,
  protein_g       integer NOT NULL,
  carbs_g         integer NOT NULL,
  fat_g           integer NOT NULL,
  fiber_g         integer NOT NULL,
  bmr             integer NOT NULL,
  tdee            integer NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX goals_user_valid_idx ON goals (user_id, valid_from DESC);

CREATE TABLE products (
  id             bigserial PRIMARY KEY,
  barcode        text UNIQUE,
  name           text NOT NULL,
  brand          text,
  -- wartości na 100 g / 100 ml
  kcal           numeric(6,1) NOT NULL,
  protein_g      numeric(6,2) NOT NULL DEFAULT 0,
  carbs_g        numeric(6,2) NOT NULL DEFAULT 0,
  sugars_g       numeric(6,2),
  fat_g          numeric(6,2) NOT NULL DEFAULT 0,
  saturated_fat_g numeric(6,2),
  fiber_g        numeric(6,2),
  salt_g         numeric(6,3),
  unit           text NOT NULL DEFAULT 'g' CHECK (unit IN ('g','ml')),
  serving_g      numeric(6,1),
  serving_label  text,
  image_url      text,
  source         text NOT NULL CHECK (source IN ('off','usda','user','admin')),
  source_id      text,
  verified       boolean NOT NULL DEFAULT false,
  visibility     text NOT NULL DEFAULT 'public' CHECK (visibility IN ('public','private')),
  created_by     uuid REFERENCES users(id) ON DELETE SET NULL,
  search_text    text GENERATED ALWAYS AS (lower(name || ' ' || coalesce(brand,''))) STORED,
  updated_at     timestamptz NOT NULL DEFAULT now()
);

-- unaccent nie jest IMMUTABLE, więc indeks trigramowy robimy na funkcji-wrapperze
CREATE FUNCTION f_unaccent(text) RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT public.unaccent('public.unaccent', $1) $$;
CREATE INDEX products_search_trgm ON products USING gin (f_unaccent(search_text) gin_trgm_ops);
CREATE INDEX products_created_by_idx ON products (created_by) WHERE created_by IS NOT NULL;
CREATE UNIQUE INDEX products_source_idx ON products (source, source_id) WHERE source_id IS NOT NULL;

CREATE TABLE diary_entries (
  id          bigserial PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entry_date  date NOT NULL,
  meal        text NOT NULL,
  product_id  bigint REFERENCES products(id) ON DELETE SET NULL,
  -- snapshot w chwili dodania (dla podanej gramatury):
  name        text NOT NULL,
  brand       text,
  amount_g    numeric(7,1),
  kcal        numeric(7,1) NOT NULL,
  protein_g   numeric(7,2) NOT NULL DEFAULT 0,
  carbs_g     numeric(7,2) NOT NULL DEFAULT 0,
  sugars_g    numeric(7,2),
  fat_g       numeric(7,2) NOT NULL DEFAULT 0,
  saturated_fat_g numeric(7,2),
  fiber_g     numeric(7,2),
  salt_g      numeric(7,3),
  position    smallint NOT NULL DEFAULT 0,
  client_id   uuid UNIQUE,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX diary_user_date_idx ON diary_entries (user_id, entry_date);
CREATE INDEX diary_user_product_idx ON diary_entries (user_id, product_id, created_at DESC);

CREATE TABLE favorites (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id bigint NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, product_id)
);

CREATE TABLE product_reports (
  id          bigserial PRIMARY KEY,
  product_id  bigint NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id     uuid REFERENCES users(id) ON DELETE SET NULL,
  message     text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
