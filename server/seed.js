/**
 * Наполнение базы стартовым контентом.
 * Запускается автоматически при старте сервера (если база пустая)
 * или вручную: npm run seed
 */
import { db, get, run, all, nowIso } from './db.js';
import { hashPassword } from './auth.js';
import * as data from './seed-data.js';
import { searchBlob } from './search.js';
import { seedSite } from './site.js';
import { seedContacts } from './contacts.js';

export const ADMIN_LOGIN = process.env.ADMIN_LOGIN || 'admin';
export const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'mgla-admin-2025';

const DEMO_LOGIN = 'gamer';
const DEMO_PASSWORD = 'gamer12345';

function ensureUser({ username, email, password, role, displayName, bio }) {
  const existing = get('SELECT id FROM users WHERE username = ?', username);
  if (existing) return existing.id;
  const res = run(
    `INSERT INTO users (username, email, password_hash, display_name, bio, role, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    username, email, hashPassword(password), displayName || username, bio || '', role, nowIso()
  );
  return Number(res.lastInsertRowid);
}

export function isSeeded() {
  return get('SELECT COUNT(*) AS c FROM games').c > 0;
}

export function seed({ force = false } = {}) {
  if (isSeeded() && !force) return false;

  const stamp = nowIso();

  if (force) {
    db.exec(`
      DELETE FROM ratings; DELETE FROM favorites; DELETE FROM history;
      DELETE FROM games; DELETE FROM news; DELETE FROM guides;
      DELETE FROM heroes; DELETE FROM team; DELETE FROM radio;
    `);
  }

  /* --- пользователи --- */
  ensureUser({
    username: ADMIN_LOGIN,
    email: 'admin@belaya-mgla.ru',
    password: ADMIN_PASSWORD,
    role: 'admin',
    displayName: 'Северный',
    bio: 'Основатель платформы «Белая мгла».'
  });
  ensureUser({
    username: DEMO_LOGIN,
    email: 'gamer@belaya-mgla.ru',
    password: DEMO_PASSWORD,
    role: 'user',
    displayName: 'Геймер 41',
    bio: 'Играю по вечерам, когда метель стихает.'
  });

  /* --- игры --- */
  const insertGame = db.prepare(`
    INSERT INTO games (slug, title, short_desc, description, genre, tags, cover, screenshots,
      game_type, game_path, game_url, entry, controls, author, published, featured, popular,
      sort_order, search_text, plays, rating_sum, rating_count, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const g of data.games) {
    insertGame.run(
      g.slug, g.title, g.short_desc, g.description, g.genre,
      JSON.stringify(g.tags || []), g.cover || null, JSON.stringify(g.screenshots || []),
      g.game_type || 'builtin', g.game_path || g.slug,
      g.game_type === 'external' ? g.game_url || null : `/play/${g.slug}/`,
      g.entry || 'index.html', JSON.stringify(g.controls || []), g.author || 'Редакция «Белой мглы»',
      g.featured ? 1 : 0, g.popular ? 1 : 0, g.sort_order || 100,
      searchBlob({ title: g.title, short_desc: g.short_desc, description: g.description, author: g.author, genre: g.genre, tags: JSON.stringify(g.tags || []) }),
      g.plays || 0, g.rating_sum || 0, g.rating_count || 0,
      g.created_at || stamp, g.created_at || stamp
    );
  }

  /* --- новости --- */
  for (const n of data.news) {
    run(
      `INSERT INTO news (slug, title, excerpt, body, cover, tag, author, published, published_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      n.slug, n.title, n.excerpt, n.body, n.cover || null, n.tag, n.author, n.published_at
    );
  }

  /* --- гайды и ивенты --- */
  for (const g of data.guides) {
    run(
      `INSERT INTO guides (slug, title, kind, excerpt, body, cover, difficulty, starts_at, ends_at, reward, published, published_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      g.slug, g.title, g.kind, g.excerpt, g.body, g.cover || null, g.difficulty || 'Средне',
      g.starts_at || null, g.ends_at || null, g.reward || null, g.published_at
    );
  }

  /* --- герои --- */
  insertHeroes();

  /* --- администрация --- */
  data.team.forEach((t, i) => {
    run(
      'INSERT INTO team (name, role, description, avatar, contact, sort_order) VALUES (?, ?, ?, ?, ?, ?)',
      t.name, t.role, t.description, t.avatar || null, t.contact || null, (i + 1) * 10
    );
  });

  /* --- радио --- */
  data.radioStations.forEach((r, i) => {
    run(
      'INSERT INTO radio (name, genre, stream_url, description, sort_order) VALUES (?, ?, ?, ?, ?)',
      r.name, r.genre, r.stream_url, r.description || '', r.sort_order || (i + 1) * 10
    );
  });

  /* --- немного истории для демо-пользователя --- */
  const demo = get('SELECT id FROM users WHERE username = ?', DEMO_LOGIN);
  if (demo) {
    const picks = all('SELECT id FROM games ORDER BY plays DESC LIMIT 4');
    picks.forEach((p, i) => {
      run('INSERT OR IGNORE INTO favorites (user_id, game_id, added_at) VALUES (?, ?, ?)',
        demo.id, p.id, new Date(Date.now() - i * 36e5).toISOString());
      run('INSERT OR IGNORE INTO history (user_id, game_id, plays, played_at) VALUES (?, ?, 1, ?)',
        demo.id, p.id, new Date(Date.now() - i * 6 * 36e5).toISOString());
    });
  }

  return true;
}


function insertNews() {
  for (const n of data.news) {
    run(
      `INSERT INTO news (slug, title, excerpt, body, cover, tag, author, published, published_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      n.slug, n.title, n.excerpt, n.body, n.cover || null, n.tag, n.author, n.published_at
    );
  }
}

function insertHeroes() {
  data.heroes.forEach((h, i) => {
    run(
      `INSERT INTO heroes (name, generation, role, element, description, quote, image, power,
        skills, useful, fragments, rarity, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      h.name, h.generation, h.role, h.element, h.description, h.quote || null,
      h.image || null, h.power || 50,
      JSON.stringify(h.skills || []), h.useful || '', h.fragments || '', h.rarity || 'Обычный',
      (i + 1) * 10
    );
  });
}

function insertRadio() {
  data.radioStations.forEach((r, i) => {
    run(
      'INSERT INTO radio (name, genre, stream_url, description, sort_order) VALUES (?, ?, ?, ?, ?)',
      r.name, r.genre, r.stream_url, r.description || '', r.sort_order || (i + 1) * 10
    );
  });
}

const trackLink = (artist, title) =>
  `https://music.yandex.ru/search?text=${encodeURIComponent(`${artist} ${title}`)}`;

function insertTracks() {
  if (!get('SELECT COUNT(*) AS c FROM tracks').c) {
    data.tracks.forEach((track, i) => {
      run(
        'INSERT INTO tracks (artist, title, audio_url, link_url, sort_order, active) VALUES (?, ?, NULL, ?, ?, 1)',
        track.artist, track.title, trackLink(track.artist, track.title), (i + 1) * 10
      );
    });
    return;
  }
  /* поисковая ссылка для треков, у которых ещё нет ни аудио, ни ссылки */
  for (const row of all("SELECT id, artist, title FROM tracks WHERE link_url IS NULL OR link_url = ''")) {
    run('UPDATE tracks SET link_url = ? WHERE id = ?', trackLink(row.artist, row.title), row.id);
  }
}

/**
 * Обновление контента до актуальной версии: новости разработчиков,
 * герои по пяти поколениям, рабочие радиостанции, топ-100 треков, FAQ и контакты.
 */
const CONTENT_FLAG = 'content_version';
const CONTENT_VERSION = '2';

export function seedContent() {
  seedContacts();
  insertTracks();

  const version = get('SELECT value FROM settings WHERE key = ?', CONTENT_FLAG)?.value;
  if (version === CONTENT_VERSION) return false;

  db.exec('DELETE FROM news; DELETE FROM heroes; DELETE FROM radio;');
  insertNews();
  insertHeroes();
  insertRadio();

  run(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    CONTENT_FLAG, CONTENT_VERSION
  );
  return true;
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  const force = process.argv.includes('--force');
  const done = seed({ force });
  seedSite();
  seedContent();
  console.log(done
    ? `База наполнена. Администратор: ${ADMIN_LOGIN} / ${ADMIN_PASSWORD}`
    : 'База уже содержит данные. Для перезаписи: npm run seed');
}
