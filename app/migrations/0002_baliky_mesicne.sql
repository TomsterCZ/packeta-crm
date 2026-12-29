-- Hlavní metrika: balíky za měsíc. Velikost firmy je počet balíků, které měsíčně odešle všemi dopravci.
-- Původní sloupec companies.size (počet zaměstnanců) zůstává kvůli návratu ke starší verzi, aplikace ho nepoužívá.
ALTER TABLE companies ADD COLUMN size_month INTEGER;
UPDATE companies SET size_month = (SELECT CAST(ROUND(y.total_parcels / 12.0) AS INTEGER) FROM yearly y WHERE y.company_id = companies.id AND y.total_parcels IS NOT NULL ORDER BY y.year DESC LIMIT 1);

-- Cíl a skutečnost u nás za jednotlivé měsíce; actual_date říká, ke kterému dni skutečnost platí.
CREATE TABLE monthly (
  id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), month TEXT NOT NULL,
  target INTEGER, actual INTEGER, actual_date TEXT, note TEXT,
  created_by TEXT, created_at TEXT NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
  UNIQUE (company_id, month)
);
