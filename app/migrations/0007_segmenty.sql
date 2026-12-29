-- Segmenty trhu podle počtu zásilek za měsíc. Ukládá se jen dolní hranice, horní určuje další segment, takže rozsahy vždy navazují.
CREATE TABLE segments (id TEXT PRIMARY KEY, name TEXT NOT NULL, min INTEGER NOT NULL CHECK (min >= 0));
INSERT INTO segments (id, name, min) VALUES ('mikro', 'Mikro', 0), ('mala', 'Malá', 300), ('stredni', 'Střední', 1000), ('velka', 'Velká', 10000), ('nejvetsi', 'Největší', 100000);
-- Ručně zvolený segment platí, dokud neznáme počet zásilek.
ALTER TABLE companies ADD COLUMN segment_id TEXT;
