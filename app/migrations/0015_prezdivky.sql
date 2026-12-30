-- Jak lidé firmám říkají. Vzniká opravou návrhu asistenta, příště firmu pozná sám.
CREATE TABLE aliases (
  name TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE, created_by TEXT, created_at TEXT NOT NULL
);
CREATE INDEX aliases_company ON aliases(company_id);
