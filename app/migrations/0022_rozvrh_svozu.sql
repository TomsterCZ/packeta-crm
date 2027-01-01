-- Rozvrh svozu má každý zákazník, i když nemá zadané místo. Počet svozů za měsíc se počítá z rozvrhu, zvláštní údaj u firmy končí.
CREATE TABLE pickups_new (
  id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), site_id TEXT REFERENCES sites(id), first_date TEXT, frequency TEXT NOT NULL, vehicle TEXT, time_from TEXT, time_to TEXT, note TEXT,
  created_by TEXT, created_at TEXT NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1
);
INSERT INTO pickups_new (id, company_id, site_id, first_date, frequency, vehicle, time_from, time_to, note, created_by, created_at, updated_by, updated_at, version)
  SELECT id, company_id, site_id, first_date, frequency, vehicle, time_from, time_to, note, created_by, created_at, updated_by, updated_at, version FROM pickups;
DROP TABLE pickups;
ALTER TABLE pickups_new RENAME TO pickups;
CREATE INDEX pickups_company ON pickups(company_id);
-- Kdo rozvrh nemá: každý pracovní den, při dřívějším nižším počtu svozů obden (pondělí, středa, pátek).
INSERT INTO pickups (id, company_id, site_id, first_date, frequency, created_at, updated_at)
  SELECT lower(hex(randomblob(8))), c.id, (SELECT s.id FROM sites s WHERE s.company_id=c.id ORDER BY s.created_at LIMIT 1), date('now'), CASE WHEN c.pickups_month < 17 THEN 'FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,WE,FR' ELSE 'FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,TU,WE,TH,FR' END, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now')
  FROM companies c WHERE c.status='zakaznik' AND NOT EXISTS (SELECT 1 FROM pickups p WHERE p.company_id=c.id);
ALTER TABLE companies DROP COLUMN pickups_month;
