-- Jeden ceník pro všechny (spravuje CSO): cena při 100 % a náklad za zásilku podle hmotnosti, svoz a poplatek výdejnímu místu.
CREATE TABLE pricelist (id TEXT PRIMARY KEY, price REAL, cost REAL, updated_by TEXT, updated_at TEXT, version INTEGER NOT NULL DEFAULT 1);
INSERT INTO pricelist (id) VALUES ('share_1'), ('share_2'), ('share_5'), ('share_10'), ('share_20'), ('share_30'), ('pickup'), ('point');
-- U firmy jen podíly zásilek podle hmotnosti. Tabulka mix (dřívější ziskovost podle druhů) zůstala prázdná a nepoužívá se.
ALTER TABLE companies ADD COLUMN share_1 REAL;
ALTER TABLE companies ADD COLUMN share_2 REAL;
ALTER TABLE companies ADD COLUMN share_5 REAL;
ALTER TABLE companies ADD COLUMN share_10 REAL;
ALTER TABLE companies ADD COLUMN share_20 REAL;
ALTER TABLE companies ADD COLUMN share_30 REAL;
