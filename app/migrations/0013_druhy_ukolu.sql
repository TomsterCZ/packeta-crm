-- Druh úkolu: nová aktivita, zkontrolovat, jiné (dřív slíbili jsme, čekáme na zákazníka, interní úkol).
UPDATE tasks SET kind = CASE kind WHEN 'slib' THEN 'aktivita' WHEN 'cekame' THEN 'zkontrolovat' WHEN 'ukol' THEN 'jine' ELSE kind END;
