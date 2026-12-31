-- Obecný počet našich zásilek za měsíc. Zadává se samostatně, nic nezapisuje do měsíců; čísla posledního měsíce ho přepíšou (src/entities.js).
ALTER TABLE companies ADD COLUMN ours_month INTEGER;
UPDATE companies SET ours_month = COALESCE(NULLIF((SELECT ROUND(m.actual*1.0*strftime('%d', m.month||'-01', '+1 month', '-1 day')/MAX(1, strftime('%d', ifnull(m.actual_date, date(m.month||'-01', '+1 month', '-1 day'))))) FROM monthly m WHERE m.company_id=companies.id AND m.actual IS NOT NULL AND m.month BETWEEN strftime('%Y-%m', 'now', '-12 months') AND strftime('%Y-%m', 'now') ORDER BY m.month DESC LIMIT 1), 0),
  (SELECT NULLIF(m.target, 0) FROM monthly m WHERE m.company_id=companies.id AND m.target IS NOT NULL AND m.month<=strftime('%Y-%m', 'now') ORDER BY m.month DESC LIMIT 1));
UPDATE segments SET name='Malé' WHERE name='Malá';
UPDATE segments SET name='Velké' WHERE name='Velká';
