-- Skladba zásilek firmy: podíl druhu na objemu, cena a náklad na zásilku. Počty, tržby a zisk se počítají ze Zásilky/m.
CREATE TABLE mix (
  id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), kind TEXT NOT NULL,
  share REAL NOT NULL, price REAL, cost REAL, note TEXT,
  created_by TEXT, created_at TEXT NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
  UNIQUE (company_id, kind)
);
