-- Údaje firmy z veřejného rejstříku.
ALTER TABLE companies ADD COLUMN legal_form TEXT;
ALTER TABLE companies ADD COLUMN founded TEXT;
ALTER TABLE companies ADD COLUMN capital INTEGER;
ALTER TABLE companies ADD COLUMN file_number TEXT;
