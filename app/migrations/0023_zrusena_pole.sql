-- Zrušená pole karty firmy, nikde nebyla vyplněná: kdy se k firmě vrátit, parametry služby, hlavní destinace.
ALTER TABLE companies DROP COLUMN return_date;
ALTER TABLE companies DROP COLUMN services_note;
ALTER TABLE companies DROP COLUMN destinations_note;
