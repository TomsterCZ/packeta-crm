-- Sleva z ceníku v procentech. Všichni mají stejné ceny, liší se jen slevou.
ALTER TABLE companies ADD COLUMN discount REAL;
