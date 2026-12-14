/** SQLite の表定義（構成案ドキュメントの「データ表定義」と同じ）。 */
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS contacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  last_name TEXT NOT NULL,
  first_name TEXT NOT NULL DEFAULT '',
  last_kana TEXT NOT NULL DEFAULT '',
  first_kana TEXT NOT NULL DEFAULT '',
  honorific TEXT NOT NULL DEFAULT '様',
  send_to TEXT NOT NULL DEFAULT 'home' CHECK (send_to IN ('home','office')),
  home_zip TEXT NOT NULL DEFAULT '',
  home_address1 TEXT NOT NULL DEFAULT '',
  home_address2 TEXT NOT NULL DEFAULT '',
  company TEXT NOT NULL DEFAULT '',
  company_kana TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  office_zip TEXT NOT NULL DEFAULT '',
  office_address1 TEXT NOT NULL DEFAULT '',
  office_address2 TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  source TEXT NOT NULL DEFAULT 'manual',
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS joint_names (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  contact_id INTEGER NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  first_name TEXT NOT NULL,
  first_kana TEXT NOT NULL DEFAULT '',
  honorific TEXT NOT NULL DEFAULT '様',
  print INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS years (
  year INTEGER PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS mailings (
  contact_id INTEGER NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  year INTEGER NOT NULL REFERENCES years(year),
  planned INTEGER NOT NULL DEFAULT 0,
  printed_at TEXT,
  sent_at TEXT,
  received_at TEXT,
  mourning INTEGER NOT NULL DEFAULT 0,
  kanchu_sent_at TEXT,
  reply_sent_at TEXT,
  note TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (contact_id, year)
);
CREATE TABLE IF NOT EXISTS sender (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  json TEXT NOT NULL
);
`;
