/**
 * Наполнение базы стартовым контентом.
 * Запускается автоматически при старте сервера (если база пустая)
 * или вручную: npm run seed
 */
import crypto from 'node:crypto';
import { db, get, run, nowIso } from './db.js';
import { hashPassword } from './auth.js';
import * as data from './seed-data.js';
import { searchBlob } from './search.js';
import { seedSite } from './site.js';
import { seedContacts } from './contacts.js';
import { seedOnce, resetSeedLog } from './seed-log.js';

export const ADMIN_LOGIN = process.env.ADMIN_LOGIN || 'admin';

/* Пароля по умолчанию больше нет: он попадал в git и в каждый лог старта.
   Если ADMIN_PASSWORD не задан, при первом наполнении базы генерируется случайный
   пароль — он печатается в консоль один раз, дальше его можно сменить в кабинете. */
function generatePassword(length = 16) {
  const alphabet = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

export const ADMIN_PASSWORD_FROM_ENV = Boolean(process.env.ADMIN_PASSWORD);
export const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || generatePassword();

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
    resetSeedLog(['news', 'guides', 'heroes', 'radio', 'faq']);
  }

  /* --- пользователи --- */
  ensureUser({
    username: ADMIN_LOGIN,
    email: 'vip1presona38@mail.ru',
    password: ADMIN_PASSWORD,
    role: 'admin',
    displayName: 'Северный',
    bio: 'Основатель платформы «Белая мгла».'
  });
  /* Демо-аккаунта с общеизвестным паролем больше нет: владелец создаёт
     обычных пользователей через регистрацию или админ-панель. */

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

  /* --- новости / гайды / герои / радио: только недостающее --- */
  insertNewsOnce();
  insertGuidesOnce();
  insertHeroesOnce();

  /* --- администрация --- */
  data.team.forEach((t, i) => {
    run(
      'INSERT INTO team (name, role, description, avatar, contact, sort_order) VALUES (?, ?, ?, ?, ?, ?)',
      t.name, t.role, t.description, t.avatar || null, t.contact || null, (i + 1) * 10
    );
  });

  /* --- радио --- */
  insertRadioOnce();

  return true;
}


/* ---------- наполнение контента: только недостающее, без перезаписи правок ---------- */

function insertNewsOnce() {
  for (const n of data.news) {
    seedOnce('news', n.slug, () => {
      if (get('SELECT id FROM news WHERE slug = ?', n.slug)) return;
      run(
        `INSERT INTO news (slug, title, excerpt, body, cover, tag, author, published, published_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        n.slug, n.title, n.excerpt, n.body, n.cover || null, n.tag, n.author, n.published_at
      );
    });
  }
}

function insertGuidesOnce() {
  for (const g of data.guides) {
    seedOnce('guides', g.slug, () => {
      if (get('SELECT id FROM guides WHERE slug = ?', g.slug)) return;
      run(
        `INSERT INTO guides (slug, title, kind, excerpt, body, cover, difficulty, starts_at, ends_at, reward, published, published_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        g.slug, g.title, g.kind === 'event' ? 'event' : 'guide', g.excerpt || '', g.body || '',
        g.cover || null, g.difficulty || 'Средне',
        g.starts_at || null, g.ends_at || null, g.reward || null, g.published_at
      );
    });
  }
}

function insertHeroesOnce() {
  for (const [i, h] of data.heroes.entries()) {
    seedOnce('heroes', h.name, () => {
      if (get('SELECT id FROM heroes WHERE name = ?', h.name)) return;
      run(
        `INSERT INTO heroes (name, generation, role, description, quote, image, power,
          skills, useful, fragments, rarity, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        h.name, h.generation, h.role, h.description, h.quote || null,
        h.image || null, h.power || 50,
        JSON.stringify(h.skills || []), h.useful || '', h.fragments || '', h.rarity || 'Обычный',
        (i + 1) * 10
      );
    });
  }
}

function insertRadioOnce() {
  for (const [i, r] of data.radioStations.entries()) {
    seedOnce('radio', r.name, () => {
      if (get('SELECT id FROM radio WHERE name = ?', r.name)) return;
      run(
        'INSERT INTO radio (name, genre, stream_url, description, sort_order) VALUES (?, ?, ?, ?, ?)',
        r.name, r.genre, r.stream_url, r.description || '', r.sort_order || (i + 1) * 10
      );
    });
  }
}

/**
 * Досеивание контента при старте сервера.
 * Ничего не удаляет и не обновляет: правки, сделанные в админ-панели, остаются навсегда.
 * Если какую-то заводскую запись администратор изменил или удалил — она не вернётся.
 */
export function seedContent() {
  seedContacts();
  insertNewsOnce();
  insertGuidesOnce();
  insertHeroesOnce();
  insertRadioOnce();
  return true;
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  const force = process.argv.includes('--force');
  const done = seed({ force });
  seedSite();
  seedContent();
  if (!done) {
    console.log('База уже содержит данные. Для перезаписи: npm run seed');
  } else {
    console.log(`База наполнена. Логин администратора: ${ADMIN_LOGIN}`);
    if (ADMIN_PASSWORD_FROM_ENV) console.log('Пароль взят из ADMIN_PASSWORD.');
    else console.log(`Сгенерированный пароль: ${ADMIN_PASSWORD}\nСохраните его и смените в «Личный кабинет → Безопасность».`);
  }
}
