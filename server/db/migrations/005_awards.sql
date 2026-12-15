-- Odznaki i gwiazdki. Odznaki wyliczamy deterministycznie z aktywności (shared/achievements.js), a tu zapisujemy zdobyte,
-- żeby pamiętać datę zdobycia i to, czy użytkownik już zobaczył gratulacje (seen_at).
CREATE TABLE user_awards (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  award_key  text NOT NULL,                 -- np. first:running, dist:running:10, proud:123, special:newyears_eve:2026
  earned_on  date NOT NULL,
  stars      smallint NOT NULL CHECK (stars >= 0),
  data       jsonb NOT NULL,                -- tytuł, opis, ikona, id aktywności, komentarz
  seen_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, award_key)
);
CREATE INDEX user_awards_user_earned_idx ON user_awards (user_id, earned_on DESC);
