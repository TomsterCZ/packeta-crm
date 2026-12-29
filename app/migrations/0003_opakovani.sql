-- Opakování schůzek ve standardním tvaru kalendářů (RRULE) místo čtyř pevných možností. Termíny zůstávají stejné.
-- Sloupce last_date a active zůstávají, aplikace je nenastavuje: schůzka platí, dokud ji někdo nesmaže.
UPDATE agreements SET frequency = CASE frequency
  WHEN 'tyden' THEN 'FREQ=WEEKLY;INTERVAL=1;BYDAY=' || substr('SUMOTUWETHFRSA', strftime('%w', first_date) * 2 + 1, 2)
  WHEN 'ctrnact' THEN 'FREQ=WEEKLY;INTERVAL=2;BYDAY=' || substr('SUMOTUWETHFRSA', strftime('%w', first_date) * 2 + 1, 2)
  WHEN 'mesic' THEN 'FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=' || CAST(strftime('%d', first_date) AS INTEGER)
  WHEN 'ctvrtleti' THEN 'FREQ=MONTHLY;INTERVAL=3;BYMONTHDAY=' || CAST(strftime('%d', first_date) AS INTEGER)
  ELSE frequency END;
