-- Backlog aplikace: dlaždice na stránce O aplikaci. Pořadí určuje uživatel přetažením, nová je na konci.
CREATE TABLE backlog (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT, color INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL DEFAULT 1000000,
  created_by TEXT, created_at TEXT NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1
);
INSERT INTO backlog (id, title, description, color, position, created_at, updated_at) VALUES
  ('backlog-bi', 'Napojení dat z BI', 'Propojit aplikaci s daty z BI, aby měl každý zákazník denně čerstvé údaje o zásilkách: kolik jich odeslal, kolik vážily a další podrobnosti.', 0, 0, '2027-01-02T08:00:00.000Z', '2027-01-02T08:00:00.000Z'),
  ('backlog-email', 'Napojení e-mailu', 'Připojit e-mailového klienta. Zprávy se přiřadí k zákazníkovi podle jeho e-mailové adresy a samy se zapíšou mezi interakce.', 1, 1, '2027-01-02T08:00:01.000Z', '2027-01-02T08:00:01.000Z'),
  ('backlog-telefon', 'Propojení s telefonem', 'Propojit aplikaci s telefonem a prověřit, zda by funkce v telefonní aplikaci zvládla i zprávy z WhatsAppu, SMS a iMessage.', 2, 2, '2027-01-02T08:00:02.000Z', '2027-01-02T08:00:02.000Z'),
  ('backlog-mobil', 'Mobilní aplikace', 'Jednoduché zobrazení základních funkcí v telefonu a snadné zadávání interakcí a úkolů.', 3, 3, '2027-01-02T08:00:03.000Z', '2027-01-02T08:00:03.000Z');
