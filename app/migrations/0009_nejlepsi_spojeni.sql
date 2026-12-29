-- Jak se s člověkem nejlépe spojit, například „WhatsApp: 777 888 999“.
ALTER TABLE contacts ADD COLUMN preferred TEXT;
-- Telefony po třech číslicích: 777 888 999 a +420 777 888 999.
UPDATE contact_channels SET value=replace(value,' ','') WHERE kind IN ('telefon','whatsapp') AND replace(value,' ','') NOT GLOB '*[^0-9+]*' AND (length(replace(value,' ',''))=9 OR (length(replace(value,' ',''))=13 AND value LIKE '+42%'));
UPDATE contact_channels SET value=substr(value,1,3)||' '||substr(value,4,3)||' '||substr(value,7,3) WHERE kind IN ('telefon','whatsapp') AND length(value)=9 AND value NOT GLOB '*[^0-9]*';
UPDATE contact_channels SET value=substr(value,1,4)||' '||substr(value,5,3)||' '||substr(value,8,3)||' '||substr(value,11,3) WHERE kind IN ('telefon','whatsapp') AND length(value)=13 AND value LIKE '+42%' AND value NOT GLOB '*[^0-9+]*';
