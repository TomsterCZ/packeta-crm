-- Hesla uživatelů, zatím bez přihlašování. Zvlášť, aby se otisk hesla nikdy nedostal do výpisu uživatelů.
CREATE TABLE passwords (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  salt TEXT NOT NULL, hash TEXT NOT NULL, iterations INTEGER NOT NULL, set_by TEXT, set_at TEXT NOT NULL
);
