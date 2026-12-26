/**
 * Сервер платформы «Белая мгла: Выживание».
 * Node.js + встроенная SQLite, без внешних зависимостей.
 */
import './env.js';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { get, run, ROOT, DB_FILE } from './db.js';
import { seed, seedContent, isSeeded, ADMIN_LOGIN, ADMIN_PASSWORD, ADMIN_PASSWORD_FROM_ENV } from './seed.js';
import { seedSite } from './site.js';
import { runMigrations } from './migrations.js';
import { parseCookies, readJson, readMultipart, sendJson, serveFile, safeJoin, HttpError, mimeFor } from './http.js';
import { userFromToken } from './auth.js';
import { apiRoutes } from './api.js';
import { adminRoutes } from './admin.js';
import { UPLOADS_DIR } from './storage.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(ROOT, 'public');
const CONTENT_GAMES_DIR = path.join(ROOT, 'content', 'games');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

/* ---------- первичное наполнение базы ---------- */
const seededNow = seed();
seedSite();
seedContent();
runMigrations();
if (seededNow) {
  console.log(`[seed] База создана. Логин администратора: ${ADMIN_LOGIN}`);
  if (ADMIN_PASSWORD_FROM_ENV) {
    console.log('[seed] Пароль администратора взят из ADMIN_PASSWORD.');
  } else {
    console.log(`[seed] Сгенерированный пароль: ${ADMIN_PASSWORD}`);
    console.log('[seed] Сохраните его и смените в «Личный кабинет → Безопасность».');
  }
}
if (!isSeeded()) console.warn('[seed] База пуста — проверьте права на data/');

/* ---------- маршруты API ---------- */
function compile(routes) {
  return routes.map((route) => {
    const regex = new RegExp(`^${route.path.replace(/:[a-zA-Z]+/g, '([^/]+)').replace(/\//g, '\\/')}\\/?$`);
    return { ...route, regex };
  });
}

const ROUTES = compile([...apiRoutes, ...adminRoutes]);

const PAGE_MAP = {
  '/': 'index.html',
  '/library': 'library.html',
  '/news': 'news.html',
  '/guides': 'guides.html',
  '/heroes': 'heroes.html',
  '/administration': 'administration.html',
  '/calculators': 'calculators.html',
  '/contacts': 'contacts.html',
  '/login': 'login.html',
  '/register': 'register.html',
  '/account': 'account.html',
  '/admin': 'admin.html'
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'geolocation=(), microphone=(), camera=()'
};

function clientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length) return forwarded.split(',')[0].trim();
  return req.socket.remoteAddress || 'unknown';
}

async function handleApi(req, res, url, ctxBase) {
  const method = req.method === 'HEAD' ? 'GET' : req.method;
  const match = ROUTES.find((route) => route.method === method && route.regex.test(url.pathname));
  if (!match) throw new HttpError(404, 'Метод API не найден');

  const params = {};
  const values = url.pathname.replace(/\/$/, '').match(match.regex);
  const keys = [...match.path.matchAll(/:([a-zA-Z]+)/g)].map((m) => m[1]);
  keys.forEach((key, i) => { params[key] = decodeURIComponent(values[i + 1]); });

  const ctx = { ...ctxBase, req, res, params, url, query: Object.fromEntries(url.searchParams), body: {}, files: {}, fields: {} };

  const contentType = String(req.headers['content-type'] || '');
  if (contentType.includes('multipart/form-data')) {
    const length = Number(req.headers['content-length'] || 0);
    const parsed = await readMultipart(req, { maxBytes: Math.min(Math.max(length, 1024 * 1024), 48 * 1024 * 1024) });
    ctx.files = parsed.files;
    ctx.fields = parsed.fields;
    ctx.body = parsed.fields;
  } else if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    ctx.body = await readJson(req);
  }

  if (match.admin) {
    if (!ctx.user) throw new HttpError(401, 'Требуется авторизация администратора');
    if (ctx.user.role !== 'admin' && ctx.user.role !== 'moderator') {
      throw new HttpError(403, 'Недостаточно прав');
    }
    if (match.owner && ctx.user.role !== 'admin') {
      throw new HttpError(403, 'Этот раздел доступен только владельцу платформы');
    }
  }

  return await match.handler(ctx);
}

async function serveGameFiles(req, res, url, ctx) {
  const parts = url.pathname.split('/').filter(Boolean); // play, slug, ...rest
  const slug = decodeURIComponent(parts[1] || '');
  const rest = parts.slice(2).join('/');
  const row = get('SELECT * FROM games WHERE slug = ?', slug);
  const isAdmin = ctx.user?.role === 'admin';

  if (!row || (!row.published && !isAdmin)) return false;

  const base = row.game_type === 'builtin'
    ? path.join(CONTENT_GAMES_DIR, row.game_path || row.slug)
    : path.join(ROOT, 'data', 'games', row.game_path || '');

  if (!row.game_path) return false;
  const relative = rest || row.entry || 'index.html';
  const file = safeJoin(base, relative);
  if (!file) return false;

  const served = await serveFile(res, file, {
    req,
    cache: relative.endsWith('.html') ? 'no-store' : 'public, max-age=600',
    headers: {
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'cross-origin'
    }
  });
  if (served) return true;

  // HTML5-игры с клиентским роутингом: отдаём точку входа
  if (!path.extname(relative)) {
    return serveFile(res, safeJoin(base, row.entry || 'index.html'), {
      req, cache: 'no-store', headers: { 'X-Content-Type-Options': 'nosniff' }
    });
  }
  return false;
}

const server = http.createServer(async (req, res) => {
  const started = Date.now();
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const cookies = parseCookies(req);
  const token = cookies.bm_session;
  const user = userFromToken(token);
  const ctx = {
    req, res, url, user, token,
    tokenHash: token ? crypto.createHash('sha256').update(token).digest('hex') : null,
    ip: clientIp(req)
  };

  try {
    /* API */
    if (url.pathname.startsWith('/api/')) {
      const payload = await handleApi(req, res, url, ctx);
      if (!res.writableEnded) sendJson(res, 200, payload ?? { ok: true }, SECURITY_HEADERS);
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(res, 405, { error: 'Метод не поддерживается' });
      return;
    }

    /* игровые файлы */
    if (url.pathname.startsWith('/play/') && url.pathname.length > '/play/'.length) {
      const isTrailingSlash = url.pathname.endsWith('/');
      const segments = url.pathname.split('/').filter(Boolean);
      if (segments.length >= 3 || isTrailingSlash) {
        const served = await serveGameFiles(req, res, url, ctx);
        if (served) return;
        if (segments.length >= 3) {
          sendJson(res, 404, { error: 'Файл игры не найден' });
          return;
        }
      }
      // /play/<slug> без слэша — страница плеера
      return await servePage(res, req, path.join(PUBLIC_DIR, 'play.html'));
    }
    if (url.pathname === '/play') {
      return await servePage(res, req, path.join(PUBLIC_DIR, 'play.html'));
    }

    /* загруженные файлы */
    if (url.pathname.startsWith('/uploads/')) {
      const rel = decodeURIComponent(url.pathname.slice('/uploads/'.length));
      const file = safeJoin(UPLOADS_DIR, rel);
      if (file && await serveFile(res, file, { req, cache: 'public, max-age=86400', headers: SECURITY_HEADERS })) return;
      sendJson(res, 404, { error: 'Файл не найден' });
      return;
    }

    /* мини-игры переехали в общую библиотеку */
    if (url.pathname === '/minigames') {
      res.writeHead(302, { Location: `/library?author=${encodeURIComponent('Таша')}` });
      res.end();
      return;
    }

    /* страницы с ЧПУ */
    if (PAGE_MAP[url.pathname]) {
      return await servePage(res, req, path.join(PUBLIC_DIR, PAGE_MAP[url.pathname]));
    }
    const customPageMatch = /^\/p\/([^/]+)\/?$/.exec(url.pathname);
    if (customPageMatch) {
      const pageKey = decodeURIComponent(customPageMatch[1]);
      const exists = get("SELECT id FROM site_sections WHERE kind = 'page' AND key = ? AND visible = 1", pageKey);
      if (!exists) {
        await serveFile(res, path.join(PUBLIC_DIR, '404.html'), { req, cache: 'no-store', headers: SECURITY_HEADERS, status: 404 });
        return;
      }
      return await servePage(res, req, path.join(PUBLIC_DIR, 'page.html'));
    }
    const gameMatch = /^\/game\/([^/]+)\/?$/.exec(url.pathname);
    if (gameMatch) return await servePage(res, req, path.join(PUBLIC_DIR, 'game.html'));
    const articleMatch = /^\/(news|guides)\/([^/]+)\/?$/.exec(url.pathname);
    if (articleMatch) return await servePage(res, req, path.join(PUBLIC_DIR, 'article.html'));

    /* статика */
    const staticPath = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname);
    const file = safeJoin(PUBLIC_DIR, staticPath);
    if (file && await serveFile(res, file, {
      req,
      cache: staticPath.startsWith('/assets/') ? 'public, max-age=300' : 'no-cache',
      headers: SECURITY_HEADERS
    })) return;

    const notFound = await serveFile(res, path.join(PUBLIC_DIR, '404.html'), { req, cache: 'no-store', headers: SECURITY_HEADERS, status: 404 });
    if (!notFound) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 — страница не найдена');
    }
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    if (status >= 500) console.error('[error]', req.method, url.pathname, err);
    if (!res.headersSent) {
      sendJson(res, status, { error: err.message || 'Внутренняя ошибка сервера' }, SECURITY_HEADERS);
    } else {
      res.end();
    }
  } finally {
    if (process.env.LOG_REQUESTS === '1') {
      console.log(`${req.method} ${url.pathname} ${res.statusCode} ${Date.now() - started}ms`);
    }
  }
});

async function servePage(res, req, file) {
  const ok = await serveFile(res, file, { req, cache: 'no-cache', headers: SECURITY_HEADERS });
  if (!ok) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Страница не найдена на диске');
  }
  return ok;
}

server.listen(PORT, HOST, () => {
  console.log(`Белая мгла: сервер запущен на http://${HOST}:${PORT}`);
  console.log(`База данных: ${path.relative(ROOT, DB_FILE)}`);
});
