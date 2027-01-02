-- Příprava na jednání: šest oddílů, u každého volný text. Ukládá se průběžně při psaní.
CREATE TABLE prep (
  activity_id TEXT NOT NULL REFERENCES activities(id) ON DELETE CASCADE, section INTEGER NOT NULL CHECK (section BETWEEN 1 AND 6), text TEXT NOT NULL,
  updated_by TEXT, updated_at TEXT NOT NULL, PRIMARY KEY (activity_id, section)
);
CREATE INDEX prep_news ON prep(updated_by, section, updated_at);
