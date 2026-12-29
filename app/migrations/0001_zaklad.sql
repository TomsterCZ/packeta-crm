-- Základní datový model CRM. Popis: docs/DATOVY-MODEL.md
-- created_at/updated_at jsou v UTC; časy jednání a termíny jsou v místním čase (Praha).

CREATE TABLE users (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, manager_id TEXT REFERENCES users(id),
  email TEXT, phone TEXT, region TEXT, active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT, created_at TEXT NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE covers (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), cover_id TEXT NOT NULL REFERENCES users(id),
  date_from TEXT NOT NULL, date_to TEXT NOT NULL, note TEXT,
  created_by TEXT, created_at TEXT NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE companies (
  id TEXT PRIMARY KEY, ico TEXT NOT NULL UNIQUE, name TEXT NOT NULL, dic TEXT,
  status TEXT NOT NULL, owner_id TEXT REFERENCES users(id),
  industry TEXT, size TEXT, region TEXT, address TEXT, web TEXT,
  service_level TEXT, rating INTEGER, important TEXT, services_note TEXT, destinations_note TEXT,
  status_note TEXT, return_date TEXT, archived INTEGER NOT NULL DEFAULT 0, search TEXT NOT NULL DEFAULT '',
  created_by TEXT, created_at TEXT NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX companies_owner ON companies(owner_id, status);

CREATE TABLE contacts (
  id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), name TEXT NOT NULL, position TEXT,
  decision_role TEXT, is_main INTEGER NOT NULL DEFAULT 0, former INTEGER NOT NULL DEFAULT 0,
  do_not_contact INTEGER NOT NULL DEFAULT 0, note TEXT, search TEXT NOT NULL DEFAULT '',
  created_by TEXT, created_at TEXT NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX contacts_company ON contacts(company_id);
CREATE TABLE contact_channels (
  contact_id TEXT NOT NULL REFERENCES contacts(id) ON DELETE CASCADE, kind TEXT NOT NULL, value TEXT NOT NULL, position INTEGER NOT NULL,
  PRIMARY KEY (contact_id, kind, position)
);

CREATE TABLE sites (
  id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), name TEXT NOT NULL, kind TEXT NOT NULL, address TEXT, note TEXT,
  created_by TEXT, created_at TEXT NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX sites_company ON sites(company_id);
CREATE TABLE pickups (
  id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  frequency TEXT NOT NULL, time_from TEXT, time_to TEXT, note TEXT,
  created_by TEXT, created_at TEXT NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX pickups_company ON pickups(company_id);

CREATE TABLE yearly (
  id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), year INTEGER NOT NULL,
  turnover INTEGER, total_parcels INTEGER, total_source TEXT, our_parcels INTEGER,
  avg_value REAL, avg_weight REAL, avg_dimensions TEXT, note TEXT,
  created_by TEXT, created_at TEXT NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
  UNIQUE (company_id, year)
);
CREATE TABLE carriers (
  id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), carrier TEXT NOT NULL,
  year INTEGER, parcels INTEGER, offer TEXT, potential TEXT,
  created_by TEXT, created_at TEXT NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX carriers_company ON carriers(company_id);

CREATE TABLE agreements (
  id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), lead_id TEXT NOT NULL REFERENCES users(id),
  topic TEXT NOT NULL, type TEXT NOT NULL, frequency TEXT NOT NULL, first_date TEXT NOT NULL, time TEXT NOT NULL,
  last_date TEXT, place TEXT, active INTEGER NOT NULL DEFAULT 1, generated_until TEXT,
  created_by TEXT, created_at TEXT NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX agreements_company ON agreements(company_id);
CREATE TABLE agreement_contacts (
  agreement_id TEXT NOT NULL REFERENCES agreements(id) ON DELETE CASCADE, contact_id TEXT NOT NULL REFERENCES contacts(id),
  PRIMARY KEY (agreement_id, contact_id)
);

CREATE TABLE activities (
  id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id),
  agreement_id TEXT REFERENCES agreements(id) ON DELETE SET NULL, occurrence TEXT,
  type TEXT NOT NULL, status TEXT NOT NULL, department TEXT NOT NULL DEFAULT 'obchod', lead_id TEXT NOT NULL REFERENCES users(id),
  starts_at TEXT NOT NULL, place TEXT, topic TEXT NOT NULL, reached INTEGER NOT NULL DEFAULT 1, outcome TEXT, transcript TEXT,
  created_by TEXT, created_at TEXT NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
  UNIQUE (agreement_id, occurrence)
);
CREATE INDEX activities_company ON activities(company_id, status, starts_at);
CREATE INDEX activities_time ON activities(starts_at);
CREATE TABLE activity_contacts (
  activity_id TEXT NOT NULL REFERENCES activities(id) ON DELETE CASCADE, contact_id TEXT NOT NULL REFERENCES contacts(id),
  PRIMARY KEY (activity_id, contact_id)
);
CREATE TABLE points (
  id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id),
  activity_id TEXT NOT NULL REFERENCES activities(id) ON DELETE CASCADE, text TEXT NOT NULL,
  created_by TEXT, created_at TEXT NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX points_activity ON points(activity_id);

CREATE TABLE tasks (
  id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id),
  activity_id TEXT REFERENCES activities(id) ON DELETE SET NULL, point_id TEXT REFERENCES points(id) ON DELETE SET NULL,
  title TEXT NOT NULL, description TEXT, kind TEXT NOT NULL, assignee_id TEXT NOT NULL REFERENCES users(id),
  due_date TEXT NOT NULL, remind_date TEXT, status TEXT NOT NULL DEFAULT 'otevreny', result TEXT, done_at TEXT,
  created_by TEXT, created_at TEXT NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX tasks_company ON tasks(company_id, status, due_date);
CREATE INDEX tasks_assignee ON tasks(assignee_id, status, due_date);

CREATE TABLE notes (
  id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id),
  activity_id TEXT REFERENCES activities(id) ON DELETE SET NULL, text TEXT NOT NULL,
  created_by TEXT, created_at TEXT NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX notes_company ON notes(company_id);

CREATE TABLE documents (
  id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), kind TEXT NOT NULL,
  parent_id TEXT REFERENCES documents(id), title TEXT NOT NULL, valid_from TEXT NOT NULL, valid_to TEXT, terms TEXT,
  created_by TEXT, created_at TEXT NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX documents_company ON documents(company_id);

CREATE TABLE eshops (
  id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), name TEXT NOT NULL, url TEXT,
  countries TEXT, cart_path TEXT,
  created_by TEXT, created_at TEXT NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX eshops_company ON eshops(company_id);
CREATE TABLE observations (
  id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), eshop_id TEXT NOT NULL REFERENCES eshops(id),
  country TEXT NOT NULL, observed_at TEXT NOT NULL, note TEXT, created_by TEXT, created_at TEXT NOT NULL
);
CREATE INDEX observations_eshop ON observations(eshop_id, country, observed_at);
CREATE TABLE offers (
  observation_id TEXT NOT NULL REFERENCES observations(id) ON DELETE CASCADE, position INTEGER NOT NULL,
  carrier TEXT NOT NULL, method TEXT, price REAL, currency TEXT NOT NULL DEFAULT 'CZK',
  ours INTEGER NOT NULL DEFAULT 0, logo INTEGER NOT NULL DEFAULT 0, presentation TEXT,
  PRIMARY KEY (observation_id, position)
);

-- Soubory do 8 MB jsou zatím po částech v databázi (base64). Po zapnutí R2 se přesunou tam.
CREATE TABLE files (
  id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), target TEXT NOT NULL, target_id TEXT NOT NULL,
  name TEXT NOT NULL, mime TEXT, size INTEGER NOT NULL, created_by TEXT, created_at TEXT NOT NULL
);
CREATE INDEX files_company ON files(company_id);
CREATE TABLE file_chunks (file_id TEXT NOT NULL, idx INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (file_id, idx));

CREATE TABLE handovers (
  id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), from_id TEXT REFERENCES users(id), to_id TEXT REFERENCES users(id),
  reason TEXT NOT NULL, created_by TEXT, created_at TEXT NOT NULL
);
CREATE INDEX handovers_company ON handovers(company_id);

CREATE TABLE notifications (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), company_id TEXT REFERENCES companies(id), task_id TEXT,
  kind TEXT NOT NULL, text TEXT NOT NULL, dedupe TEXT UNIQUE, created_at TEXT NOT NULL, read_at TEXT
);
CREATE INDEX notifications_user ON notifications(user_id, read_at);

CREATE TABLE audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT, entity TEXT NOT NULL, entity_id TEXT NOT NULL, company_id TEXT,
  action TEXT NOT NULL, user_id TEXT, at TEXT NOT NULL, changes TEXT NOT NULL
);
CREATE INDEX audit_company ON audit(company_id, id);
