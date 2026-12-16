-- Nowa domyślna paleta „Orzech” (motyw drewniany). „violet” było tylko wartością domyślną z dnia wprowadzenia palet.
ALTER TABLE profiles ALTER COLUMN palette SET DEFAULT 'walnut';
UPDATE profiles SET palette = 'walnut' WHERE palette = 'violet';
