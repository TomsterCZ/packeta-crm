-- Svozy: opakování jako u schůzek (RRULE), první svoz a velikost auta. Dosavadní texty se převedou, neznámý text zůstane.
ALTER TABLE pickups ADD COLUMN first_date TEXT;
ALTER TABLE pickups ADD COLUMN vehicle TEXT;
UPDATE pickups SET first_date = substr(created_at, 1, 10), frequency = CASE frequency
  WHEN 'po–pá' THEN 'FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,TU,WE,TH,FR'
  WHEN 'po, st, pá' THEN 'FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,WE,FR'
  WHEN 'denně včetně soboty' THEN 'FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,TU,WE,TH,FR,SA'
  ELSE frequency END;
