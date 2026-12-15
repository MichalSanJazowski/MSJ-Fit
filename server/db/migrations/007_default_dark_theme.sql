-- Nowe konta domyślnie mają ciemny motyw (istniejące zachowują swój wybór).
ALTER TABLE profiles ALTER COLUMN theme SET DEFAULT 'dark';
