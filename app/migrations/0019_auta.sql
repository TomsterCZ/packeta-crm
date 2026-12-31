-- Svoz dvěma velikostmi aut: cost = cena jednoho svozu, capacity = kolik zásilek se do auta vejde.
ALTER TABLE pricelist ADD COLUMN capacity INTEGER;
INSERT INTO pricelist (id) VALUES ('truck');
