/**
 * Слой базы данных.
 * Используется встроенный в Node.js модуль node:sqlite (настоящая SQLite-база на диске),
 * поэтому проекту не нужны внешние зависимости.
 */
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { searchBlob } from './search.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT, 'data');
export const DB_FILE = process.env.DB_FILE || path.join(DATA_DIR, 'belaya-mgla.db');

fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(DB_FILE);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT NOT NULL UNIQUE,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name  TEXT,
  avatar        TEXT,
  bio           TEXT,
  role          TEXT NOT NULL DEFAULT 'user',
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  user_agent TEXT
);

CREATE TABLE IF NOT EXISTS games (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  slug         TEXT NOT NULL UNIQUE,
  title        TEXT NOT NULL,
  short_desc   TEXT NOT NULL DEFAULT '',
  description  TEXT NOT NULL DEFAULT '',
  genre        TEXT NOT NULL DEFAULT 'Аркады',
  tags         TEXT NOT NULL DEFAULT '[]',
  cover        TEXT,
  screenshots  TEXT NOT NULL DEFAULT '[]',
  game_type    TEXT NOT NULL DEFAULT 'builtin', -- builtin | upload | external
  game_path    TEXT,                            -- папка внутри content/games или data/games
  game_url     TEXT,                            -- внешний URL либо /play/<slug>/
  entry        TEXT NOT NULL DEFAULT 'index.html',
  controls     TEXT NOT NULL DEFAULT '[]',
  author       TEXT NOT NULL DEFAULT 'Редакция «Белой мглы»',
  published    INTEGER NOT NULL DEFAULT 1,
  featured     INTEGER NOT NULL DEFAULT 0,
  popular      INTEGER NOT NULL DEFAULT 0,
  sort_order   INTEGER NOT NULL DEFAULT 100,
  search_text  TEXT NOT NULL DEFAULT '',
  plays        INTEGER NOT NULL DEFAULT 0,
  rating_sum   INTEGER NOT NULL DEFAULT 0,
  rating_count INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS favorites (
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id  INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  added_at TEXT NOT NULL,
  PRIMARY KEY (user_id, game_id)
);

CREATE TABLE IF NOT EXISTS ratings (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id    INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  value      INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, game_id)
);

CREATE TABLE IF NOT EXISTS history (
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id   INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  plays     INTEGER NOT NULL DEFAULT 1,
  played_at TEXT NOT NULL,
  PRIMARY KEY (user_id, game_id)
);

CREATE TABLE IF NOT EXISTS news (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  slug         TEXT NOT NULL UNIQUE,
  title        TEXT NOT NULL,
  excerpt      TEXT NOT NULL DEFAULT '',
  body         TEXT NOT NULL DEFAULT '',
  cover        TEXT,
  tag          TEXT NOT NULL DEFAULT 'Новости',
  author       TEXT NOT NULL DEFAULT 'Редакция',
  published    INTEGER NOT NULL DEFAULT 1,
  published_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS guides (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  slug         TEXT NOT NULL UNIQUE,
  title        TEXT NOT NULL,
  kind         TEXT NOT NULL DEFAULT 'guide', -- guide | event
  excerpt      TEXT NOT NULL DEFAULT '',
  body         TEXT NOT NULL DEFAULT '',
  cover        TEXT,
  difficulty   TEXT NOT NULL DEFAULT 'Средне',
  starts_at    TEXT,
  ends_at      TEXT,
  reward       TEXT,
  published    INTEGER NOT NULL DEFAULT 1,
  published_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS heroes (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT NOT NULL,
  generation   TEXT NOT NULL, -- I | II | III
  role         TEXT NOT NULL DEFAULT '',
  element      TEXT NOT NULL DEFAULT 'Лёд',
  description  TEXT NOT NULL DEFAULT '',
  quote        TEXT,
  image        TEXT,
  power        INTEGER NOT NULL DEFAULT 50,
  sort_order   INTEGER NOT NULL DEFAULT 100
);

CREATE TABLE IF NOT EXISTS team (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  role        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  avatar      TEXT,
  contact     TEXT,
  sort_order  INTEGER NOT NULL DEFAULT 100
);

CREATE TABLE IF NOT EXISTS radio (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  genre       TEXT NOT NULL DEFAULT '',
  stream_url  TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sort_order  INTEGER NOT NULL DEFAULT 100
);

CREATE TABLE IF NOT EXISTS messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  email      TEXT NOT NULL,
  topic      TEXT NOT NULL DEFAULT 'Общий вопрос',
  message    TEXT NOT NULL,
  user_id    INTEGER,
  is_read    INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

/* смена почты с подтверждением кодом */
CREATE TABLE IF NOT EXISTS email_changes (
  user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  new_email  TEXT NOT NULL,
  code_hash  TEXT NOT NULL,
  attempts   INTEGER NOT NULL DEFAULT 0,
  sent_at    TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

/* журнал писем: код подтверждения всегда можно посмотреть в админ-панели */
CREATE TABLE IF NOT EXISTS mail_outbox (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  to_email   TEXT NOT NULL,
  subject    TEXT NOT NULL,
  body       TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'queued', -- sent | failed | manual
  error      TEXT,
  created_at TEXT NOT NULL
);

/* журнал однажды выполненного наполнения: правки из админки не перезаписываются */
CREATE TABLE IF NOT EXISTS seed_log (
  kind      TEXT NOT NULL,
  key       TEXT NOT NULL,
  seeded_at TEXT NOT NULL,
  PRIMARY KEY (kind, key)
);

/* ---------- конструктор сайта ---------- */
CREATE TABLE IF NOT EXISTS guide_favorites (
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  guide_id  INTEGER NOT NULL REFERENCES guides(id) ON DELETE CASCADE,
  added_at  TEXT NOT NULL,
  PRIMARY KEY (user_id, guide_id)
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text       TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tracks (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  artist     TEXT NOT NULL,
  title      TEXT NOT NULL,
  audio_url  TEXT,
  link_url   TEXT,
  sort_order INTEGER NOT NULL DEFAULT 100,
  active     INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS faq (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  question   TEXT NOT NULL,
  answer     TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 100
);

CREATE TABLE IF NOT EXISTS site_sections (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  key        TEXT NOT NULL UNIQUE,
  kind       TEXT NOT NULL DEFAULT 'nav',  -- nav (меню) | block (блок главной)
  title      TEXT NOT NULL,
  subtitle   TEXT NOT NULL DEFAULT '',
  eyebrow    TEXT NOT NULL DEFAULT '',
  body       TEXT NOT NULL DEFAULT '',
  href       TEXT NOT NULL DEFAULT '',
  link_href  TEXT NOT NULL DEFAULT '',
  link_label TEXT NOT NULL DEFAULT '',
  visible    INTEGER NOT NULL DEFAULT 1,
  in_nav     INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 100,
  builtin    INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS site_texts (
  key        TEXT PRIMARY KEY,
  label      TEXT NOT NULL,
  page       TEXT NOT NULL DEFAULT 'Главная',
  kind       TEXT NOT NULL DEFAULT 'text', -- text | textarea
  value      TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 100,
  builtin    INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS site_buttons (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  slot       TEXT NOT NULL DEFAULT 'hero', -- hero | header
  label      TEXT NOT NULL,
  href       TEXT NOT NULL DEFAULT '/',
  variant    TEXT NOT NULL DEFAULT 'primary',
  visible    INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 100,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_games_published ON games(published, sort_order);
CREATE INDEX IF NOT EXISTS idx_history_user ON history(user_id, played_at);
CREATE INDEX IF NOT EXISTS idx_news_date ON news(published_at);
`;

db.exec(SCHEMA);

/* мягкие миграции новых колонок */
{
  const userCols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
  if (!userCols.includes('blocked')) {
    db.exec("ALTER TABLE users ADD COLUMN blocked INTEGER NOT NULL DEFAULT 0");
  }
  if (!userCols.includes('blocked_reason')) db.exec('ALTER TABLE users ADD COLUMN blocked_reason TEXT');
  if (!userCols.includes('blocked_at')) db.exec('ALTER TABLE users ADD COLUMN blocked_at TEXT');

  const heroCols = db.prepare('PRAGMA table_info(heroes)').all().map((c) => c.name);
  if (!heroCols.includes('skills')) db.exec("ALTER TABLE heroes ADD COLUMN skills TEXT NOT NULL DEFAULT '[]'");
  if (!heroCols.includes('useful')) db.exec("ALTER TABLE heroes ADD COLUMN useful TEXT NOT NULL DEFAULT ''");
  if (!heroCols.includes('fragments')) db.exec("ALTER TABLE heroes ADD COLUMN fragments TEXT NOT NULL DEFAULT ''");
  if (!heroCols.includes('rarity')) db.exec("ALTER TABLE heroes ADD COLUMN rarity TEXT NOT NULL DEFAULT 'Обычный'");
  if (!heroCols.includes('expedition')) db.exec("ALTER TABLE heroes ADD COLUMN expedition TEXT NOT NULL DEFAULT '[]'");
}

/* мягкая миграция: поисковое поле */
{
  const columns = db.prepare('PRAGMA table_info(games)').all().map((c) => c.name);
  if (!columns.includes('search_text')) {
    db.exec("ALTER TABLE games ADD COLUMN search_text TEXT NOT NULL DEFAULT ''");
  }
  const empty = db.prepare("SELECT * FROM games WHERE search_text = ''").all();
  for (const row of empty) {
    db.prepare('UPDATE games SET search_text = ? WHERE id = ?').run(searchBlob(row), row.id);
  }
}

/* ---------- небольшие помощники ---------- */
export const all = (sql, ...params) => db.prepare(sql).all(...params);
export const get = (sql, ...params) => db.prepare(sql).get(...params);
export const run = (sql, ...params) => db.prepare(sql).run(...params);
export const nowIso = () => new Date().toISOString();

export function tx(fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
