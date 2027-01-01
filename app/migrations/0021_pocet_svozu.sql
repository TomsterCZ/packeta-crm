-- Kolikrát za měsíc k firmě jede svoz. Prázdné = každý pracovní den (21).
ALTER TABLE companies ADD COLUMN pickups_month INTEGER;
