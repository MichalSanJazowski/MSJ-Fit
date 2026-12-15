-- Ręcznie ustawione makro dzienne ({ "proteinG": 150, "carbsG": 250, "fatG": 70 }); NULL = liczone automatycznie.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS macro_override jsonb;
