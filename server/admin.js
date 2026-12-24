/** Административное API: только для роли admin. */
import { all, get, run, nowIso } from './db.js';
import { HttpError } from './http.js';
import { saveImage, unpackGame, removeGameDir, removeUpload, COVER_MAX, AVATAR_MAX } from './storage.js';
import { GENRES, slugify, uniqueSlug, serializeGame, serializeNews, serializeGuide, serializeHero, serializeTeam, serializeRadio } from './models.js';
import { searchBlob } from './search.js';

const str = (value, field, { min = 0, max = 5000, required = true } = {}) => {
  const out = String(value ?? '').trim();
  if (!out && required) throw new HttpError(400, `Поле «${field}» обязательно`);
  if (out.length < min) throw new HttpError(400, `Поле «${field}»: минимум ${min} символов`);
  if (out.length > max) throw new HttpError(400, `Поле «${field}»: максимум ${max} символов`);
  return out;
};

const maybeUrl = (value) => {
  const out = String(value ?? '').trim();
  if (!out) return null;
  if (/^(https?:\/\/|\/uploads\/|\/assets\/)/i.test(out)) return out;
  throw new HttpError(400, 'Ссылка должна начинаться с http(s):// или /uploads/');
};

const asInt = (value, fallback = 0) => {
  const n = parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
};

const parseList = (value) => {
  if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
  if (typeof value === 'string') return value.split(/[,\n]/).map((v) => v.trim()).filter(Boolean);
  return [];
};

function parseControls(value) {
  if (Array.isArray(value)) {
    return value
      .map((item) => ({ keys: String(item.keys || '').trim(), action: String(item.action || '').trim() }))
      .filter((item) => item.keys || item.action)
      .slice(0, 12);
  }
  if (typeof value === 'string' && value.trim()) {
    return value.split('\n').map((line) => {
      const [keys, ...rest] = line.split('—');
      return { keys: (keys || '').trim(), action: rest.join('—').trim() };
    }).filter((i) => i.keys || i.action).slice(0, 12);
  }
  return [];
}

export const adminRoutes = [
  { method: 'GET', path: '/api/admin/overview', admin: true, handler: () => {
    const counts = get(`SELECT
        (SELECT COUNT(*) FROM games) total_games,
        (SELECT COUNT(*) FROM games WHERE published = 1) published_games,
        (SELECT COUNT(*) FROM games WHERE published = 0) draft_games,
        (SELECT COALESCE(SUM(plays),0) FROM games) plays,
        (SELECT COUNT(*) FROM users) users,
        (SELECT COUNT(*) FROM messages WHERE is_read = 0) unread,
        (SELECT COUNT(*) FROM ratings) ratings`);
    return {
      stats: {
        totalGames: counts.total_games,
        publishedGames: counts.published_games,
        draftGames: counts.draft_games,
        plays: counts.plays,
        users: counts.users,
        unreadMessages: counts.unread,
        ratings: counts.ratings
      },
      recentGames: all('SELECT * FROM games ORDER BY created_at DESC LIMIT 5').map((r) => serializeGame(r)),
      recentMessages: all('SELECT * FROM messages ORDER BY created_at DESC LIMIT 4')
    };
  }},

  { method: 'GET', path: '/api/admin/games', admin: true, handler: () => ({
    games: all('SELECT * FROM games ORDER BY sort_order ASC, created_at DESC')
      .map((row) => serializeGame(row, { full: true }))
  })},

  { method: 'POST', path: '/api/admin/games', admin: true, handler: (ctx) => {
    const b = ctx.body;
    const title = str(b.title, 'Название', { min: 2, max: 80 });
    const genre = GENRES.includes(b.genre) ? b.genre : GENRES[3];
    const slug = uniqueSlug(b.slug || title, 'games');
    const gameUrl = maybeUrl(b.gameUrl);
    const gameType = gameUrl ? (gameUrl.startsWith('/play/') ? 'builtin' : 'external') : 'upload';
    const stamp = nowIso();

    const res = run(
      `INSERT INTO games (slug, title, short_desc, description, genre, tags, cover, screenshots,
        game_type, game_path, game_url, entry, controls, author, published, featured, popular,
        sort_order, search_text, plays, rating_sum, rating_count, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?)`,
      slug, title,
      str(b.shortDesc, 'Краткое описание', { required: false, max: 200 }),
      str(b.description, 'Описание', { required: false, max: 12000 }),
      genre, JSON.stringify(parseList(b.tags)), maybeUrl(b.cover), JSON.stringify(parseList(b.screenshots)),
      gameType, null, gameUrl, b.entry ? String(b.entry).slice(0, 120) : 'index.html',
      JSON.stringify(parseControls(b.controls)),
      str(b.author, 'Автор', { required: false, max: 80 }) || 'Редакция «Белой мглы»',
      b.published ? 1 : 0, b.featured ? 1 : 0, b.popular ? 1 : 0,
      asInt(b.sortOrder, 100),
      searchBlob({
        title, short_desc: b.shortDesc || '', description: b.description || '',
        author: b.author || 'Редакция «Белой мглы»', genre, tags: JSON.stringify(parseList(b.tags))
      }),
      stamp, stamp
    );
    const row = get('SELECT * FROM games WHERE id = ?', Number(res.lastInsertRowid));
    return { game: serializeGame(row, { full: true }) };
  }},

  { method: 'PUT', path: '/api/admin/games/:id', admin: true, handler: (ctx) => {
    const id = Number(ctx.params.id);
    const row = get('SELECT * FROM games WHERE id = ?', id);
    if (!row) throw new HttpError(404, 'Игра не найдена');
    const b = ctx.body;

    if (b.slug && b.slug !== row.slug) {
      if (!/^[a-z0-9-]{2,60}$/.test(b.slug)) throw new HttpError(400, 'Адрес: только латиница, цифры и дефис');
      if (get('SELECT id FROM games WHERE slug = ? AND id <> ?', b.slug, id)) throw new HttpError(409, 'Такой адрес уже занят');
    }

    const gameUrl = b.gameUrl === undefined ? row.game_url : maybeUrl(b.gameUrl);
    let gameType = row.game_type;
    if (gameUrl && !gameUrl.startsWith('/play/')) gameType = 'external';
    else if (gameUrl && gameUrl.startsWith('/play/')) gameType = row.game_type === 'builtin' ? 'builtin' : 'upload';

    run(
      `UPDATE games SET slug = ?, title = ?, short_desc = ?, description = ?, genre = ?, tags = ?,
        cover = ?, screenshots = ?, game_type = ?, game_url = ?, entry = ?, controls = ?, author = ?,
        published = ?, featured = ?, popular = ?, sort_order = ?, updated_at = ?
       WHERE id = ?`,
      b.slug || row.slug,
      str(b.title ?? row.title, 'Название', { min: 2, max: 80 }),
      str(b.shortDesc ?? row.short_desc, 'Краткое описание', { required: false, max: 200 }),
      str(b.description ?? row.description, 'Описание', { required: false, max: 12000 }),
      GENRES.includes(b.genre) ? b.genre : row.genre,
      b.tags === undefined ? row.tags : JSON.stringify(parseList(b.tags)),
      b.cover === undefined ? row.cover : maybeUrl(b.cover),
      b.screenshots === undefined ? row.screenshots : JSON.stringify(parseList(b.screenshots)),
      gameType, gameUrl,
      b.entry ? String(b.entry).slice(0, 120) : row.entry,
      b.controls === undefined ? row.controls : JSON.stringify(parseControls(b.controls)),
      str(b.author ?? row.author, 'Автор', { required: false, max: 80 }),
      b.published === undefined ? row.published : (b.published ? 1 : 0),
      b.featured === undefined ? row.featured : (b.featured ? 1 : 0),
      b.popular === undefined ? row.popular : (b.popular ? 1 : 0),
      b.sortOrder === undefined ? row.sort_order : asInt(b.sortOrder, row.sort_order),
      nowIso(), id
    );
    const fresh = get('SELECT * FROM games WHERE id = ?', id);
    run('UPDATE games SET search_text = ? WHERE id = ?', searchBlob(fresh), id);
    return { game: serializeGame(fresh, { full: true }) };
  }},

  { method: 'POST', path: '/api/admin/games/:id/assets', admin: true, handler: async (ctx) => {
    const id = Number(ctx.params.id);
    const row = get('SELECT * FROM games WHERE id = ?', id);
    if (!row) throw new HttpError(404, 'Игра не найдена');
    const files = ctx.files || {};
    const fields = ctx.fields || {};
    let cover = row.cover;
    let screenshots = JSON.parse(row.screenshots || '[]');
    let gameUrl = row.game_url;
    let gameType = row.game_type;
    let gamePath = row.game_path;
    let entry = row.entry;

    if (files.cover?.[0]) {
      cover = await saveImage(files.cover[0], 'covers', { maxBytes: COVER_MAX });
      if (row.cover && row.cover !== cover) await removeUpload(row.cover);
    }
    if (files.screenshots?.length) {
      for (const file of files.screenshots.slice(0, 8)) {
        screenshots.push(await saveImage(file, 'screenshots', { maxBytes: COVER_MAX }));
      }
    }
    if (fields.removeCover === '1') {
      await removeUpload(row.cover);
      cover = null;
    }
    if (fields.resetScreenshots === '1') screenshots = [];

    if (files.gamezip?.[0]) {
      const key = `up-${id}`;
      const result = await unpackGame(files.gamezip[0], key);
      gamePath = key;
      entry = result.entry;
      gameUrl = `/play/${row.slug}/`;
      gameType = 'upload';
    }
    if (typeof fields.gameUrl === 'string') {
      const url = maybeUrl(fields.gameUrl);
      gameUrl = url;
      gameType = url && !url.startsWith('/play/') ? 'external' : 'upload';
      if (!url) gameType = row.game_path ? row.game_type : 'upload';
    }

    run(
      'UPDATE games SET cover = ?, screenshots = ?, game_url = ?, game_type = ?, game_path = ?, entry = ?, updated_at = ? WHERE id = ?',
      cover, JSON.stringify(screenshots), gameUrl, gameType, gamePath, entry, nowIso(), id
    );
    return { game: serializeGame(get('SELECT * FROM games WHERE id = ?', id), { full: true }) };
  }},

  { method: 'PUT', path: '/api/admin/games/:id/flags', admin: true, handler: (ctx) => {
    const id = Number(ctx.params.id);
    const row = get('SELECT * FROM games WHERE id = ?', id);
    if (!row) throw new HttpError(404, 'Игра не найдена');
    const b = ctx.body;
    run(
      'UPDATE games SET published = ?, featured = ?, popular = ?, sort_order = ?, updated_at = ? WHERE id = ?',
      b.published === undefined ? row.published : (b.published ? 1 : 0),
      b.featured === undefined ? row.featured : (b.featured ? 1 : 0),
      b.popular === undefined ? row.popular : (b.popular ? 1 : 0),
      b.sortOrder === undefined ? row.sort_order : asInt(b.sortOrder, row.sort_order),
      nowIso(), id
    );
    return { game: serializeGame(get('SELECT * FROM games WHERE id = ?', id)) };
  }},

  { method: 'DELETE', path: '/api/admin/games/:id', admin: true, handler: async (ctx) => {
    const id = Number(ctx.params.id);
    const row = get('SELECT * FROM games WHERE id = ?', id);
    if (!row) throw new HttpError(404, 'Игра не найдена');
    run('DELETE FROM games WHERE id = ?', id);
    await removeGameDir(row.game_path);
    await removeUpload(row.cover);
    for (const shot of JSON.parse(row.screenshots || '[]')) await removeUpload(shot);
    return { ok: true };
  }},

  /* ---------- картинки для новостей, гайдов, героев ---------- */
  { method: 'POST', path: '/api/admin/image', admin: true, handler: async (ctx) => {
    const file = ctx.files?.image?.[0];
    const target = ['news', 'guides', 'heroes', 'team', 'games'][String(ctx.fields?.target || 'news')] || 'news';
    const maxBytes = target === 'team' ? AVATAR_MAX : COVER_MAX;
    const url = await saveImage(file, target, { maxBytes });
    return { url };
  }},

  /* ---------- новости ---------- */
  { method: 'GET', path: '/api/admin/news', admin: true, handler: () => ({
    news: all('SELECT * FROM news ORDER BY published_at DESC').map((r) => serializeNews(r, { full: true }))
  })},
  { method: 'POST', path: '/api/admin/news', admin: true, handler: (ctx) => {
    const b = ctx.body;
    const title = str(b.title, 'Заголовок', { min: 4, max: 140 });
    const slug = uniqueSlug(b.slug || title, 'news');
    const res = run(
      `INSERT INTO news (slug, title, excerpt, body, cover, tag, author, published, published_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      slug, title,
      str(b.excerpt, 'Краткое описание', { required: false, max: 300 }),
      str(b.body, 'Текст', { required: false, max: 20000 }),
      maybeUrl(b.cover), str(b.tag, 'Рубрика', { required: false, max: 40 }) || 'Новости',
      str(b.author, 'Автор', { required: false, max: 60 }) || 'Редакция',
      b.published ? 1 : 0, b.publishedAt || nowIso()
    );
    return { item: serializeNews(get('SELECT * FROM news WHERE id = ?', Number(res.lastInsertRowid)), { full: true }) };
  }},
  { method: 'PUT', path: '/api/admin/news/:id', admin: true, handler: (ctx) => {
    const id = Number(ctx.params.id);
    const row = get('SELECT * FROM news WHERE id = ?', id);
    if (!row) throw new HttpError(404, 'Новость не найдена');
    const b = ctx.body;
    run(
      `UPDATE news SET title = ?, excerpt = ?, body = ?, cover = ?, tag = ?, author = ?, published = ?, published_at = ?, slug = ? WHERE id = ?`,
      str(b.title ?? row.title, 'Заголовок', { min: 4, max: 140 }),
      str(b.excerpt ?? row.excerpt, 'Краткое описание', { required: false, max: 300 }),
      str(b.body ?? row.body, 'Текст', { required: false, max: 20000 }),
      b.cover === undefined ? row.cover : maybeUrl(b.cover),
      str(b.tag ?? row.tag, 'Рубрика', { required: false, max: 40 }),
      str(b.author ?? row.author, 'Автор', { required: false, max: 60 }),
      b.published === undefined ? row.published : (b.published ? 1 : 0),
      b.publishedAt || row.published_at,
      b.slug || row.slug, id
    );
    return { item: serializeNews(get('SELECT * FROM news WHERE id = ?', id), { full: true }) };
  }},
  { method: 'DELETE', path: '/api/admin/news/:id', admin: true, handler: (ctx) => {
    run('DELETE FROM news WHERE id = ?', Number(ctx.params.id));
    return { ok: true };
  }},

  /* ---------- гайды и ивенты ---------- */
  { method: 'GET', path: '/api/admin/guides', admin: true, handler: () => ({
    guides: all('SELECT * FROM guides ORDER BY published_at DESC').map((r) => serializeGuide(r, { full: true }))
  })},
  { method: 'POST', path: '/api/admin/guides', admin: true, handler: (ctx) => {
    const b = ctx.body;
    const title = str(b.title, 'Заголовок', { min: 4, max: 140 });
    const slug = uniqueSlug(b.slug || title, 'guides');
    const res = run(
      `INSERT INTO guides (slug, title, kind, excerpt, body, cover, difficulty, starts_at, ends_at, reward, published, published_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      slug, title, b.kind === 'event' ? 'event' : 'guide',
      str(b.excerpt, 'Краткое описание', { required: false, max: 300 }),
      str(b.body, 'Текст', { required: false, max: 20000 }),
      maybeUrl(b.cover), str(b.difficulty, 'Сложность', { required: false, max: 40 }) || 'Средне',
      b.startsAt || null, b.endsAt || null, str(b.reward, 'Награда', { required: false, max: 120 }) || null,
      b.published ? 1 : 0, b.publishedAt || nowIso()
    );
    return { item: serializeGuide(get('SELECT * FROM guides WHERE id = ?', Number(res.lastInsertRowid)), { full: true }) };
  }},
  { method: 'PUT', path: '/api/admin/guides/:id', admin: true, handler: (ctx) => {
    const id = Number(ctx.params.id);
    const row = get('SELECT * FROM guides WHERE id = ?', id);
    if (!row) throw new HttpError(404, 'Материал не найден');
    const b = ctx.body;
    run(
      `UPDATE guides SET title = ?, kind = ?, excerpt = ?, body = ?, cover = ?, difficulty = ?, starts_at = ?, ends_at = ?,
        reward = ?, published = ?, published_at = ?, slug = ? WHERE id = ?`,
      str(b.title ?? row.title, 'Заголовок', { min: 4, max: 140 }),
      b.kind === 'guide' || b.kind === 'event' ? b.kind : row.kind,
      str(b.excerpt ?? row.excerpt, 'Краткое описание', { required: false, max: 300 }),
      str(b.body ?? row.body, 'Текст', { required: false, max: 20000 }),
      b.cover === undefined ? row.cover : maybeUrl(b.cover),
      str(b.difficulty ?? row.difficulty, 'Сложность', { required: false, max: 40 }),
      b.startsAt ?? row.starts_at, b.endsAt ?? row.ends_at,
      b.reward === undefined ? row.reward : str(b.reward, 'Награда', { required: false, max: 120 }) || null,
      b.published === undefined ? row.published : (b.published ? 1 : 0),
      b.publishedAt || row.published_at, b.slug || row.slug, id
    );
    return { item: serializeGuide(get('SELECT * FROM guides WHERE id = ?', id), { full: true }) };
  }},
  { method: 'DELETE', path: '/api/admin/guides/:id', admin: true, handler: (ctx) => {
    run('DELETE FROM guides WHERE id = ?', Number(ctx.params.id));
    return { ok: true };
  }},

  /* ---------- герои ---------- */
  { method: 'GET', path: '/api/admin/heroes', admin: true, handler: () => ({
    heroes: all('SELECT * FROM heroes ORDER BY generation, sort_order').map(serializeHero)
  })},
  { method: 'POST', path: '/api/admin/heroes', admin: true, handler: (ctx) => {
    const b = ctx.body;
    const res = run(
      'INSERT INTO heroes (name, generation, role, element, description, quote, image, power, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      str(b.name, 'Имя', { min: 2, max: 60 }),
      ['I', 'II', 'III'].includes(b.generation) ? b.generation : 'I',
      str(b.role, 'Роль', { required: false, max: 60 }),
      str(b.element, 'Стихия', { required: false, max: 30 }) || 'Лёд',
      str(b.description, 'Описание', { required: false, max: 1000 }),
      str(b.quote, 'Цитата', { required: false, max: 120 }) || null,
      maybeUrl(b.image),
      Math.max(1, Math.min(100, asInt(b.power, 50))),
      asInt(b.sortOrder, 100)
    );
    return { hero: serializeHero(get('SELECT * FROM heroes WHERE id = ?', Number(res.lastInsertRowid))) };
  }},
  { method: 'PUT', path: '/api/admin/heroes/:id', admin: true, handler: (ctx) => {
    const id = Number(ctx.params.id);
    const row = get('SELECT * FROM heroes WHERE id = ?', id);
    if (!row) throw new HttpError(404, 'Герой не найден');
    const b = ctx.body;
    run(
      'UPDATE heroes SET name = ?, generation = ?, role = ?, element = ?, description = ?, quote = ?, image = ?, power = ?, sort_order = ? WHERE id = ?',
      str(b.name ?? row.name, 'Имя', { min: 2, max: 60 }),
      ['I', 'II', 'III'].includes(b.generation) ? b.generation : row.generation,
      str(b.role ?? row.role, 'Роль', { required: false, max: 60 }),
      str(b.element ?? row.element, 'Стихия', { required: false, max: 30 }),
      str(b.description ?? row.description, 'Описание', { required: false, max: 1000 }),
      b.quote === undefined ? row.quote : str(b.quote, 'Цитата', { required: false, max: 120 }) || null,
      b.image === undefined ? row.image : maybeUrl(b.image),
      b.power === undefined ? row.power : Math.max(1, Math.min(100, asInt(b.power, row.power))),
      b.sortOrder === undefined ? row.sort_order : asInt(b.sortOrder, row.sort_order),
      id
    );
    return { hero: serializeHero(get('SELECT * FROM heroes WHERE id = ?', id)) };
  }},
  { method: 'DELETE', path: '/api/admin/heroes/:id', admin: true, handler: (ctx) => {
    run('DELETE FROM heroes WHERE id = ?', Number(ctx.params.id));
    return { ok: true };
  }},

  /* ---------- администрация ---------- */
  { method: 'GET', path: '/api/admin/team', admin: true, handler: () => ({
    team: all('SELECT * FROM team ORDER BY sort_order').map(serializeTeam)
  })},
  { method: 'POST', path: '/api/admin/team', admin: true, handler: (ctx) => {
    const b = ctx.body;
    const res = run(
      'INSERT INTO team (name, role, description, avatar, contact, sort_order) VALUES (?, ?, ?, ?, ?, ?)',
      str(b.name, 'Имя', { min: 2, max: 60 }), str(b.role, 'Роль', { min: 2, max: 60 }),
      str(b.description, 'Описание', { required: false, max: 600 }),
      maybeUrl(b.avatar),
      str(b.contact, 'Контакт', { required: false, max: 120 }) || null,
      asInt(b.sortOrder, 100)
    );
    return { member: serializeTeam(get('SELECT * FROM team WHERE id = ?', Number(res.lastInsertRowid))) };
  }},
  { method: 'PUT', path: '/api/admin/team/:id', admin: true, handler: (ctx) => {
    const id = Number(ctx.params.id);
    const row = get('SELECT * FROM team WHERE id = ?', id);
    if (!row) throw new HttpError(404, 'Участник не найден');
    const b = ctx.body;
    run(
      'UPDATE team SET name = ?, role = ?, description = ?, avatar = ?, contact = ?, sort_order = ? WHERE id = ?',
      str(b.name ?? row.name, 'Имя', { min: 2, max: 60 }),
      str(b.role ?? row.role, 'Роль', { min: 2, max: 60 }),
      str(b.description ?? row.description, 'Описание', { required: false, max: 600 }),
      b.avatar === undefined ? row.avatar : maybeUrl(b.avatar),
      b.contact === undefined ? row.contact : str(b.contact, 'Контакт', { required: false, max: 120 }) || null,
      b.sortOrder === undefined ? row.sort_order : asInt(b.sortOrder, row.sort_order), id
    );
    return { member: serializeTeam(get('SELECT * FROM team WHERE id = ?', id)) };
  }},
  { method: 'DELETE', path: '/api/admin/team/:id', admin: true, handler: (ctx) => {
    run('DELETE FROM team WHERE id = ?', Number(ctx.params.id));
    return { ok: true };
  }},

  /* ---------- радио ---------- */
  { method: 'GET', path: '/api/admin/radio', admin: true, handler: () => ({
    stations: all('SELECT * FROM radio ORDER BY sort_order').map(serializeRadio)
  })},
  { method: 'POST', path: '/api/admin/radio', admin: true, handler: (ctx) => {
    const b = ctx.body;
    const res = run(
      'INSERT INTO radio (name, genre, stream_url, description, sort_order) VALUES (?, ?, ?, ?, ?)',
      str(b.name, 'Название', { min: 2, max: 60 }), str(b.genre, 'Жанр', { required: false, max: 40 }),
      str(b.url, 'Ссылка на поток', { min: 8, max: 500 }),
      str(b.description, 'Описание', { required: false, max: 300 }), asInt(b.sortOrder, 100)
    );
    return { station: serializeRadio(get('SELECT * FROM radio WHERE id = ?', Number(res.lastInsertRowid))) };
  }},
  { method: 'PUT', path: '/api/admin/radio/:id', admin: true, handler: (ctx) => {
    const id = Number(ctx.params.id);
    const row = get('SELECT * FROM radio WHERE id = ?', id);
    if (!row) throw new HttpError(404, 'Станция не найдена');
    const b = ctx.body;
    run(
      'UPDATE radio SET name = ?, genre = ?, stream_url = ?, description = ?, sort_order = ? WHERE id = ?',
      str(b.name ?? row.name, 'Название', { min: 2, max: 60 }),
      str(b.genre ?? row.genre, 'Жанр', { required: false, max: 40 }),
      str(b.url ?? row.stream_url, 'Ссылка на поток', { min: 8, max: 500 }),
      str(b.description ?? row.description, 'Описание', { required: false, max: 300 }),
      b.sortOrder === undefined ? row.sort_order : asInt(b.sortOrder, row.sort_order), id
    );
    return { station: serializeRadio(get('SELECT * FROM radio WHERE id = ?', id)) };
  }},
  { method: 'DELETE', path: '/api/admin/radio/:id', admin: true, handler: (ctx) => {
    run('DELETE FROM radio WHERE id = ?', Number(ctx.params.id));
    return { ok: true };
  }},

  /* ---------- сообщения ---------- */
  { method: 'GET', path: '/api/admin/messages', admin: true, handler: () => ({
    messages: all('SELECT * FROM messages ORDER BY created_at DESC LIMIT 100')
  })},
  { method: 'PUT', path: '/api/admin/messages/:id/read', admin: true, handler: (ctx) => {
    run('UPDATE messages SET is_read = 1 WHERE id = ?', Number(ctx.params.id));
    return { ok: true };
  }},
  { method: 'DELETE', path: '/api/admin/messages/:id', admin: true, handler: (ctx) => {
    run('DELETE FROM messages WHERE id = ?', Number(ctx.params.id));
    return { ok: true };
  }},

  /* ---------- пользователи ---------- */
  { method: 'GET', path: '/api/admin/users', admin: true, handler: () => ({
    users: all(`SELECT id, username, email, display_name, avatar, role, created_at,
       (SELECT COUNT(*) FROM favorites f WHERE f.user_id = users.id) favorites,
       (SELECT COUNT(*) FROM history h WHERE h.user_id = users.id) played
       FROM users ORDER BY created_at DESC`)
  })},
  { method: 'PUT', path: '/api/admin/users/:id/role', admin: true, handler: (ctx) => {
    const id = Number(ctx.params.id);
    if (id === ctx.user.id) throw new HttpError(400, 'Нельзя изменить собственную роль');
    const role = ctx.body.role === 'admin' ? 'admin' : 'user';
    run('UPDATE users SET role = ? WHERE id = ?', role, id);
    return { ok: true };
  }},

  /* служебный генератор адреса */
  { method: 'POST', path: '/api/admin/slug', admin: true, handler: (ctx) => ({
    slug: slugify(String(ctx.body.title || ''))
  })}
];
