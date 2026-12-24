/** Публичное API платформы. */
import { all, get, run, nowIso } from './db.js';
import { HttpError, setCookie, clearCookie } from './http.js';
import { hashPassword, verifyPassword, createSession, destroySession, publicUser, loginAllowed, noteLoginFail, noteLoginSuccess } from './auth.js';
import {
  GENRES, serializeGame, serializeNews, serializeGuide, serializeHero,
  serializeTeam, serializeRadio, libraryForUser, uniqueSlug
} from './models.js';
import { nowPlaying } from './radio.js';
import { saveImage, AVATAR_MAX } from './storage.js';
import { normalizeSearch } from './search.js';
import { readSite } from './site.js';
import { readContacts } from './contacts.js';
import { emailChangeState, requestEmailChange, confirmEmailChange, cancelEmailChange } from './email-change.js';

const emailRe = /^[^\s@]+@[^\s@]+\.[a-zA-Zа-яА-Я]{2,}$/;

export const AVATAR_PRESETS = [
  { id: 'polyarnik', url: '/assets/img/avatars/polyarnik.svg', label: 'Полярник' },
  { id: 'iskra', url: '/assets/img/avatars/iskra.svg', label: 'Искра' },
  { id: 'metel', url: '/assets/img/avatars/metel.svg', label: 'Метель' },
  { id: 'topka', url: '/assets/img/avatars/topka.svg', label: 'Топка' },
  { id: 'signal', url: '/assets/img/avatars/signal.svg', label: 'Сигнал' }
];
const SESSION_COOKIE = 'bm_session';

/* ---------- лимитер для публичных форм ---------- */
const formHits = new Map();
function hitLimit(key, max = 4, windowMs = 10 * 60 * 1000) {
  const now = Date.now();
  const entry = formHits.get(key);
  if (!entry || now - entry.first > windowMs) {
    formHits.set(key, { count: 1, first: now });
    return true;
  }
  entry.count += 1;
  return entry.count <= max;
}

function requireUser(ctx) {
  if (!ctx.user) throw new HttpError(401, 'Нужно войти в аккаунт');
  return ctx.user;
}

function sortClause(sort) {
  switch (sort) {
    case 'new': return 'g.created_at DESC';
    case 'title': return 'g.title COLLATE NOCASE ASC';
    case 'rating': return 'CASE WHEN g.rating_count = 0 THEN 0 ELSE g.rating_sum * 1.0 / g.rating_count END DESC';
    default: return 'g.plays DESC, g.sort_order ASC';
  }
}

export const apiRoutes = [
  /* ---------- служебное ---------- */
  {
    method: 'GET', path: '/api/bootstrap',
    handler: (ctx) => {
      const stats = {
        games: get('SELECT COUNT(*) c FROM games WHERE published = 1').c,
        plays: get('SELECT COALESCE(SUM(plays), 0) c FROM games').c,
        users: get('SELECT COUNT(*) c FROM users').c,
        news: get('SELECT COUNT(*) c FROM news WHERE published = 1').c
      };
      return { user: publicUser(ctx.user), genres: GENRES, stats, site: readSite(), avatarPresets: AVATAR_PRESETS };
    }
  },

  {
    method: 'GET', path: '/api/site',
    handler: () => readSite()
  },

  /* ---------- подсказки поиска ---------- */
  {
    method: 'GET', path: '/api/suggest',
    handler: (ctx) => {
      const raw = String(ctx.query.q || '').trim();
      const q = normalizeSearch(raw).slice(0, 60);
      if (q.length < 2) return { items: [] };

      /* каждое слово запроса должно встретиться — «игра то» найдёт «Топку» */
      const words = q.split(' ').filter(Boolean).slice(0, 4);
      const like = `%${q}%`;
      const prefix = `${words[0]}%`;
      const gameWhere = words.map(() => 'search_text LIKE ?').join(' AND ');
      const gameParams = words.map((word) => `%${word}%`);
      const titleWhere = words.map(() => "replace(lower(title), 'ё', 'е') LIKE ?").join(' AND ');

      const orWhere = words.map(() => 'search_text LIKE ?').join(' OR ');
      const candidates = all(
        `SELECT slug, title, genre, cover, search_text, plays FROM games
          WHERE published = 1 AND ((${gameWhere}) OR (${orWhere}))
          ORDER BY plays DESC LIMIT 120`,
        ...gameParams, ...gameParams
      );

      /* «игра то» → «Топка»: слово в начале названия весит больше, чем в описании */
      const scoreGame = (row) => {
        const title = normalizeSearch(row.title);
        const text = row.search_text || '';
        let score = 0;
        for (const word of words) {
          if (title.startsWith(word)) score += 8;
          else if (title.includes(` ${word}`)) score += 5;
          else if (title.includes(word)) score += 3;
          else if (text.includes(word)) score += 1;
        }
        if (words.every((word) => text.includes(word))) score += 2;
        return score;
      };

      const games = candidates
        .map((row) => ({ row, score: scoreGame(row) }))
        .filter((item) => item.score > 0)
        .sort((a, b) => b.score - a.score || b.row.plays - a.row.plays)
        .slice(0, 6)
        .map(({ row }) => ({ type: 'Игра', title: row.title, meta: row.genre, url: `/game/${row.slug}`, cover: row.cover }));

      const guides = all(
        `SELECT slug, title, kind FROM guides
          WHERE published = 1 AND ${titleWhere}
          ORDER BY published_at DESC LIMIT 3`,
        ...gameParams
      ).map((row) => ({
        type: row.kind === 'event' ? 'Ивент' : 'Гайд',
        title: row.title,
        meta: row.kind === 'event' ? 'Событие' : 'Инструкция',
        url: `/guides/${row.slug}`
      }));

      const news = all(
        `SELECT slug, title, tag FROM news
          WHERE published = 1 AND ${titleWhere}
          ORDER BY published_at DESC LIMIT 2`,
        ...gameParams
      ).map((row) => ({ type: 'Новость', title: row.title, meta: row.tag, url: `/news/${row.slug}` }));

      return { items: [...games, ...guides, ...news].slice(0, 10) };
    }
  },

  /* ---------- чат станции ---------- */
  {
    method: 'GET', path: '/api/chat',
    handler: () => ({
      messages: all(
        `SELECT m.id, m.text, m.created_at, u.id AS user_id, u.username, u.display_name, u.avatar, u.role
           FROM chat_messages m JOIN users u ON u.id = m.user_id
          ORDER BY m.id DESC LIMIT 60`
      ).reverse().map((row) => ({
        id: row.id,
        text: row.text,
        createdAt: row.created_at,
        user: {
          id: row.user_id,
          username: row.username,
          displayName: row.display_name || row.username,
          avatar: row.avatar,
          isAdmin: row.role === 'admin',
          isModerator: row.role === 'moderator'
        }
      }))
    })
  },
  {
    method: 'POST', path: '/api/chat',
    handler: (ctx) => {
      const user = requireUser(ctx);
      if (!hitLimit(`chat:${user.id}`, 12, 60 * 1000)) {
        throw new HttpError(429, 'Слишком часто. Дайте другим написать пару слов.');
      }
      const text = String(ctx.body.text || '').trim().replace(/\s{3,}/g, '  ');
      if (text.length < 1) throw new HttpError(400, 'Сообщение пустое');
      if (text.length > 600) throw new HttpError(400, 'Сообщение длиннее 600 символов');
      const res = run(
        'INSERT INTO chat_messages (user_id, text, created_at) VALUES (?, ?, ?)',
        user.id, text, nowIso()
      );
      return {
        message: {
          id: Number(res.lastInsertRowid),
          text,
          createdAt: nowIso(),
          user: {
            id: user.id,
            username: user.username,
            displayName: user.display_name || user.username,
            avatar: user.avatar,
            isAdmin: user.role === 'admin',
            isModerator: user.role === 'moderator'
          }
        }
      };
    }
  },

  /* ---------- музыка и контакты ---------- */
  {
    method: 'GET', path: '/api/contacts',
    handler: () => readContacts()
  },

  /* ---------- игры ---------- */
  {
    method: 'GET', path: '/api/games',
    handler: (ctx) => {
      const { search = '', genre = '', sort = 'popular', section = '', author = '' } = ctx.query;
      const limit = Math.min(60, Math.max(1, parseInt(ctx.query.limit, 10) || 24));
      const where = ['g.published = 1'];
      const params = [];

      const normalized = normalizeSearch(search);
      if (normalized) {
        where.push('g.search_text LIKE ?');
        params.push(`%${normalized}%`);
      }
      if (genre && GENRES.includes(genre)) {
        where.push('g.genre = ?');
        params.push(genre);
      }
      if (author) {
        where.push('g.author = ?');
        params.push(author);
      }
      if (section === 'featured') where.push('g.featured = 1');
      if (section === 'popular') where.push('g.popular = 1');
      if (section === 'new') where.push("g.created_at >= datetime('now', '-120 days')");
      if (section === 'tasha') where.push("g.author = 'Таша'");

      const sql = `SELECT g.* FROM games g WHERE ${where.join(' AND ')}
                   ORDER BY ${sortClause(sort)} LIMIT ?`;
      const rows = all(sql, ...params, limit);
      return {
        games: rows.map((row) => serializeGame(row, { user: ctx.user })),
        total: rows.length
      };
    }
  },
  {
    method: 'GET', path: '/api/games/:slug',
    handler: (ctx) => {
      const row = get('SELECT * FROM games WHERE slug = ?', ctx.params.slug);
      if (!row || (!row.published && ctx.user?.role !== 'admin')) {
        throw new HttpError(404, 'Игра не найдена');
      }
      const similar = all(
        'SELECT * FROM games WHERE published = 1 AND genre = ? AND id <> ? ORDER BY plays DESC LIMIT 4',
        row.genre, row.id
      ).map((r) => serializeGame(r));
      return { game: serializeGame(row, { full: true, user: ctx.user }), similar };
    }
  },
  {
    method: 'POST', path: '/api/games/:slug/play',
    handler: (ctx) => {
      const row = get('SELECT * FROM games WHERE slug = ? AND published = 1', ctx.params.slug);
      if (!row) throw new HttpError(404, 'Игра не найдена');
      run('UPDATE games SET plays = plays + 1 WHERE id = ?', row.id);
      if (ctx.user) {
        run(
          `INSERT INTO history (user_id, game_id, plays, played_at) VALUES (?, ?, 1, ?)
           ON CONFLICT(user_id, game_id) DO UPDATE SET plays = plays + 1, played_at = excluded.played_at`,
          ctx.user.id, row.id, nowIso()
        );
      }
      return { ok: true, plays: row.plays + 1, url: row.game_url || `/play/${row.slug}/` };
    }
  },
  {
    method: 'POST', path: '/api/games/:slug/rate',
    handler: (ctx) => {
      const user = requireUser(ctx);
      const row = get('SELECT * FROM games WHERE slug = ? AND published = 1', ctx.params.slug);
      if (!row) throw new HttpError(404, 'Игра не найдена');
      const value = Math.round(Number(ctx.body.value));
      if (!Number.isFinite(value) || value < 1 || value > 5) throw new HttpError(400, 'Оценка должна быть от 1 до 5');

      const existing = get('SELECT value FROM ratings WHERE user_id = ? AND game_id = ?', user.id, row.id);
      if (existing) {
        run('UPDATE ratings SET value = ?, created_at = ? WHERE user_id = ? AND game_id = ?', value, nowIso(), user.id, row.id);
        run('UPDATE games SET rating_sum = rating_sum + ? WHERE id = ?', value - existing.value, row.id);
      } else {
        run('INSERT INTO ratings (user_id, game_id, value, created_at) VALUES (?, ?, ?, ?)', user.id, row.id, value, nowIso());
        run('UPDATE games SET rating_sum = rating_sum + ?, rating_count = rating_count + 1 WHERE id = ?', value, row.id);
      }
      const updated = get('SELECT rating_sum, rating_count FROM games WHERE id = ?', row.id);
      return {
        ok: true,
        myRating: value,
        rating: Math.round((updated.rating_sum / updated.rating_count) * 10) / 10,
        ratingCount: updated.rating_count
      };
    }
  },
  {
    method: 'POST', path: '/api/games/:slug/favorite',
    handler: (ctx) => {
      const user = requireUser(ctx);
      const row = get('SELECT id FROM games WHERE slug = ?', ctx.params.slug);
      if (!row) throw new HttpError(404, 'Игра не найдена');
      const existing = get('SELECT 1 x FROM favorites WHERE user_id = ? AND game_id = ?', user.id, row.id);
      if (existing) {
        run('DELETE FROM favorites WHERE user_id = ? AND game_id = ?', user.id, row.id);
        return { ok: true, favorited: false };
      }
      run('INSERT INTO favorites (user_id, game_id, added_at) VALUES (?, ?, ?)', user.id, row.id, nowIso());
      return { ok: true, favorited: true };
    }
  },

  /* ---------- аккаунт ---------- */
  {
    method: 'POST', path: '/api/auth/register',
    handler: (ctx) => {
      const ip = ctx.ip;
      if (!hitLimit(`reg:${ip}`, 6)) throw new HttpError(429, 'Слишком много попыток регистрации. Попробуйте позже.');
      const username = String(ctx.body.username || '').trim();
      const email = String(ctx.body.email || '').trim().toLowerCase();
      const password = String(ctx.body.password || '');

      if (!/^[a-zA-Zа-яА-Я0-9_\-.]{3,24}$/.test(username)) {
        throw new HttpError(400, 'Логин: 3–24 символа, буквы, цифры, точка, дефис или подчёркивание');
      }
      if (!emailRe.test(email)) throw new HttpError(400, 'Укажите корректный e-mail');
      if (password.length < 8) throw new HttpError(400, 'Пароль должен быть не короче 8 символов');
      if (get('SELECT id FROM users WHERE username = ?', username)) throw new HttpError(409, 'Такой логин уже занят');
      if (get('SELECT id FROM users WHERE email = ?', email)) throw new HttpError(409, 'Этот e-mail уже зарегистрирован');

      const res = run(
        'INSERT INTO users (username, email, password_hash, display_name, role, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        username, email, hashPassword(password), username, 'user', nowIso()
      );
      const userId = Number(res.lastInsertRowid);
      const { token, expires } = createSession(userId, ctx.req.headers['user-agent']);
      setCookie(ctx.res, SESSION_COOKIE, token, { maxAge: 30 * 86400 });
      const user = get('SELECT * FROM users WHERE id = ?', userId);
      return { user: publicUser(user), expires };
    }
  },
  {
    method: 'POST', path: '/api/auth/login',
    handler: (ctx) => {
      const login = String(ctx.body.login || '').trim().toLowerCase();
      const password = String(ctx.body.password || '');
      const key = `${ctx.ip}:${login}`;
      if (!loginAllowed(key)) throw new HttpError(429, 'Слишком много попыток входа. Подождите 10 минут.');

      const user = get('SELECT * FROM users WHERE lower(username) = ? OR lower(email) = ?', login, login);
      if (!user || !verifyPassword(password, user.password_hash)) {
        noteLoginFail(key);
        throw new HttpError(401, 'Неверный логин или пароль');
      }
      if (user.blocked) {
        throw new HttpError(403, `Аккаунт заблокирован. ${user.blocked_reason ? 'Причина: ' + user.blocked_reason : 'Обратитесь к администрации через форму контактов.'}`);
      }
      noteLoginSuccess(key);
      const { token, expires } = createSession(user.id, ctx.req.headers['user-agent']);
      setCookie(ctx.res, SESSION_COOKIE, token, { maxAge: 30 * 86400 });
      return { user: publicUser(user), expires };
    }
  },
  {
    method: 'POST', path: '/api/auth/logout',
    handler: (ctx) => {
      destroySession(ctx.token);
      clearCookie(ctx.res, SESSION_COOKIE);
      return { ok: true };
    }
  },
  {
    method: 'GET', path: '/api/auth/me',
    handler: (ctx) => ({ user: publicUser(ctx.user) })
  },
  {
    method: 'GET', path: '/api/me/library',
    handler: (ctx) => {
      const user = requireUser(ctx);
      return { user: publicUser(user), ...libraryForUser(user.id) };
    }
  },
  {
    method: 'PATCH', path: '/api/me',
    handler: (ctx) => {
      const user = requireUser(ctx);
      const displayName = String(ctx.body.displayName ?? '').trim();
      const bio = String(ctx.body.bio ?? '').trim();
      if (displayName.length < 2 || displayName.length > 40) throw new HttpError(400, 'Имя: от 2 до 40 символов');
      if (bio.length > 300) throw new HttpError(400, 'О себе: не более 300 символов');
      run('UPDATE users SET display_name = ?, bio = ? WHERE id = ?', displayName, bio, user.id);
      return { user: publicUser(get('SELECT * FROM users WHERE id = ?', user.id)) };
    }
  },
  {
    method: 'POST', path: '/api/me/avatar',
    handler: async (ctx) => {
      const user = requireUser(ctx);
      const file = ctx.files?.avatar?.[0];
      if (!file) throw new HttpError(400, 'Выберите файл изображения');
      const url = await saveImage(file, 'avatars', { maxBytes: AVATAR_MAX, square: true });
      run('UPDATE users SET avatar = ? WHERE id = ?', url, user.id);
      return { avatar: url };
    }
  },
  {
    method: 'POST', path: '/api/me/avatar/preset',
    handler: (ctx) => {
      const user = requireUser(ctx);
      const preset = AVATAR_PRESETS.find((item) => item.id === String(ctx.body.preset || ''));
      if (!preset) throw new HttpError(400, 'Такого аватара нет');
      run('UPDATE users SET avatar = ? WHERE id = ?', preset.url, user.id);
      return { avatar: preset.url };
    }
  },
  {
    method: 'POST', path: '/api/me/password',
    handler: (ctx) => {
      const user = requireUser(ctx);
      const current = String(ctx.body.current || '');
      const next = String(ctx.body.next || '');
      const row = get('SELECT password_hash FROM users WHERE id = ?', user.id);
      if (!verifyPassword(current, row.password_hash)) throw new HttpError(400, 'Текущий пароль указан неверно');
      if (next.length < 8) throw new HttpError(400, 'Новый пароль должен быть не короче 8 символов');
      run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(next), user.id);
      run('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', user.id, ctx.tokenHash || '');
      return { ok: true };
    }
  },

  /* ---------- смена почты с подтверждением кодом ---------- */
  {
    method: 'GET', path: '/api/me/email',
    handler: (ctx) => {
      const user = requireUser(ctx);
      return emailChangeState(user.id);
    }
  },
  {
    method: 'POST', path: '/api/me/email',
    handler: async (ctx) => {
      const user = requireUser(ctx);
      return requestEmailChange(user, { email: ctx.body.email, password: ctx.body.password });
    }
  },
  {
    method: 'POST', path: '/api/me/email/confirm',
    handler: (ctx) => {
      const user = requireUser(ctx);
      const result = confirmEmailChange(user, ctx.body.code);
      return { ...result, user: publicUser(result.user) };
    }
  },
  {
    method: 'DELETE', path: '/api/me/email',
    handler: (ctx) => {
      const user = requireUser(ctx);
      cancelEmailChange(user.id);
      return { ok: true, ...emailChangeState(user.id) };
    }
  },

  /* ---------- новости, гайды, герои, команда, радио ---------- */
  {
    method: 'GET', path: '/api/news',
    handler: (ctx) => {
      const limit = Math.min(40, Math.max(1, parseInt(ctx.query.limit, 10) || 20));
      return {
        news: all('SELECT * FROM news WHERE published = 1 ORDER BY published_at DESC LIMIT ?', limit)
          .map((r) => serializeNews(r))
      };
    }
  },
  {
    method: 'GET', path: '/api/news/:slug',
    handler: (ctx) => {
      const row = get('SELECT * FROM news WHERE slug = ?', ctx.params.slug);
      if (!row || (!row.published && ctx.user?.role !== 'admin')) throw new HttpError(404, 'Новость не найдена');
      const others = all('SELECT * FROM news WHERE published = 1 AND slug <> ? ORDER BY published_at DESC LIMIT 3', row.slug)
        .map((r) => serializeNews(r));
      return { item: serializeNews(row, { full: true }), others };
    }
  },
  {
    method: 'GET', path: '/api/guides',
    handler: (ctx) => {
      const params = [];
      let sql = 'SELECT * FROM guides WHERE published = 1';
      if (ctx.query.kind === 'guide' || ctx.query.kind === 'event') {
        sql += ' AND kind = ?';
        params.push(ctx.query.kind);
      }
      sql += ' ORDER BY CASE kind WHEN \'event\' THEN 0 ELSE 1 END, published_at DESC';
      return { guides: all(sql, ...params).map((r) => serializeGuide(r, { user: ctx.user })) };
    }
  },
  {
    method: 'GET', path: '/api/guides/:slug',
    handler: (ctx) => {
      const row = get('SELECT * FROM guides WHERE slug = ?', ctx.params.slug);
      if (!row || (!row.published && !ctx.user?.isStaff)) throw new HttpError(404, 'Материал не найден');
      return { item: serializeGuide(row, { full: true, user: ctx.user }) };
    }
  },
  {
    method: 'GET', path: '/api/heroes',
    handler: () => ({ heroes: all('SELECT * FROM heroes ORDER BY generation ASC, sort_order ASC').map(serializeHero) })
  },
  {
    method: 'GET', path: '/api/team',
    handler: () => ({ team: all('SELECT * FROM team ORDER BY sort_order ASC').map(serializeTeam) })
  },
  {
    method: 'GET', path: '/api/radio',
    handler: () => ({ stations: all('SELECT * FROM radio ORDER BY sort_order ASC').map(serializeRadio) })
  },
  {
    method: 'GET', path: '/api/radio/now',
    handler: async (ctx) => {
      const station = get('SELECT * FROM radio WHERE id = ?', Number(ctx.query.station));
      if (!station) throw new HttpError(404, 'Станция не найдена');
      const title = await nowPlaying(station.stream_url);
      return { title, station: serializeRadio(station) };
    }
  },

  {
    method: 'POST', path: '/api/guides/:slug/favorite',
    handler: (ctx) => {
      const user = requireUser(ctx);
      const row = get('SELECT id FROM guides WHERE slug = ?', ctx.params.slug);
      if (!row) throw new HttpError(404, 'Материал не найден');
      const existing = get('SELECT 1 AS x FROM guide_favorites WHERE user_id = ? AND guide_id = ?', user.id, row.id);
      if (existing) {
        run('DELETE FROM guide_favorites WHERE user_id = ? AND guide_id = ?', user.id, row.id);
        return { ok: true, favorited: false };
      }
      run('INSERT INTO guide_favorites (user_id, guide_id, added_at) VALUES (?, ?, ?)', user.id, row.id, nowIso());
      return { ok: true, favorited: true };
    }
  },

  /* ---------- обратная связь ---------- */
  {
    method: 'POST', path: '/api/contact',
    handler: (ctx) => {
      if (!hitLimit(`contact:${ctx.ip}`, 5)) throw new HttpError(429, 'Слишком много сообщений. Попробуйте позже.');
      const name = String(ctx.body.name || '').trim();
      const email = String(ctx.body.email || '').trim();
      const topic = String(ctx.body.topic || 'Общий вопрос').trim().slice(0, 60);
      const message = String(ctx.body.message || '').trim();
      if (name.length < 2 || name.length > 60) throw new HttpError(400, 'Укажите имя (2–60 символов)');
      if (!emailRe.test(email)) throw new HttpError(400, 'Укажите корректный e-mail');
      if (message.length < 10) throw new HttpError(400, 'Сообщение слишком короткое (минимум 10 символов)');
      if (message.length > 2000) throw new HttpError(400, 'Сообщение слишком длинное (максимум 2000 символов)');
      run(
        'INSERT INTO messages (name, email, topic, message, user_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        name, email, topic, message, ctx.user?.id || null, nowIso()
      );
      return { ok: true, message: 'Сообщение отправлено — администрация ответит на указанный e-mail.' };
    }
  }
];
