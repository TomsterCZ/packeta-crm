-- Příprava má víc částí než šest: cíle jednání, body zákazníka, kvalita, situace zákazníka, rizika a ověření údajů. Platné části hlídá server.
CREATE TABLE prep_new (
  activity_id TEXT NOT NULL REFERENCES activities(id) ON DELETE CASCADE, section INTEGER NOT NULL, text TEXT NOT NULL,
  updated_by TEXT, updated_at TEXT NOT NULL, PRIMARY KEY (activity_id, section)
);
INSERT INTO prep_new SELECT activity_id, section, text, updated_by, updated_at FROM prep;
DROP TABLE prep;
ALTER TABLE prep_new RENAME TO prep;
CREATE INDEX prep_news ON prep(updated_by, section, updated_at);
