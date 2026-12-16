-- Powiadomienia dźwiękowe (lektor czyta nowe odznaki i „pionę od Michała”); domyślnie włączone, użytkownik może wyłączyć w ustawieniach.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS voice_notifications boolean NOT NULL DEFAULT true;
