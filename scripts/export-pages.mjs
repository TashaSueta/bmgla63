#!/usr/bin/env node
/**
 * Сборка статической версии сайта для GitHub Pages в папку docs/.
 *
 * Данные берутся из работающего сервера (по умолчанию http://127.0.0.1:3000),
 * складываются в docs/api/*.json, а страницы получают путь /bmgla63/ —
 * так проект работает по адресу https://<логин>.github.io/<репозиторий>/.
 *
 * Запуск:  npm start  (в другом терминале)  →  npm run export:pages
 * Настройки: SOURCE, BASE_PATH, REPO_URL.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const GAMES_DIR = path.join(ROOT, 'content', 'games');
const SHIM = path.join(ROOT, 'scripts', 'static-mode.js');
const OUT = path.join(ROOT, 'docs');

const SOURCE = (process.env.SOURCE || 'http://127.0.0.1:3000').replace(/\/$/, '');
const BASE = (process.env.BASE_PATH || '/bmgla63/').replace(/^([^/])/, '/$1').replace(/\/?$/, '/');
const REPO_URL = process.env.REPO_URL || 'https://github.com/TashaSueta/bmgla63';

const ROUTES = [
  'calculators', 'administration', 'assets', 'api', 'manifest.webmanifest', 'uploads', 'minigames',
  'library', 'login', 'register', 'account', 'contacts', 'heroes', 'guides', 'game', 'news', 'play', 'p', 'admin'
];
const routeRe = new RegExp(`(["'\`(=])\\/(${ROUTES.map((r) => r.replace(/\./g, '\\.')).join('|')})\\b`, 'g');
const routeStartRe = new RegExp(`^\\/(${ROUTES.map((r) => r.replace(/\./g, '\\.')).join('|')})\\b`);

function rewriteText(text) {
  return text
    .replace(routeRe, (_, prefix, route) => `${prefix}${BASE}${route}`)
    .replace(/href="\/"/g, `href="${BASE}"`)
    .replace(/href='\/'/g, `href='${BASE}'`);
}

/** Страницы разбирают location.pathname — убираем из него префикс репозитория. */
function patchJs(text) {
  return text
    .replaceAll("location.pathname.split('/')", "location.pathname.replace(window.__BM_BASE__ || '/', '/').split('/')")
    .replaceAll("location.pathname.replace(/^\\/p\\//, '')", "location.pathname.replace(window.__BM_BASE__ || '/', '/').replace(/^\\/p\\//, '')");
}

function rewriteValue(value) {
  if (value === '/') return BASE;
  if (typeof value === 'string' && routeStartRe.test(value)) return BASE + value.slice(1);
  return value;
}

function rewriteJson(value) {
  if (Array.isArray(value)) return value.map(rewriteJson);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, item] of Object.entries(value)) out[key] = rewriteJson(item);
    return out;
  }
  return rewriteValue(value);
}

/* ---------- сервер и данные ---------- */

async function api(pathname) {
  const res = await fetch(SOURCE + pathname);
  if (!res.ok) throw new Error(`API ${pathname} → ${res.status}`);
  return res.json();
}

async function checkServer() {
  try {
    await api('/api/bootstrap');
  } catch (err) {
    console.error(`\nНе удалось получить данные из ${SOURCE}.`);
    console.error('Сначала запустите сервер в другом терминале: npm start');
    console.error(`Причина: ${err.message}\n`);
    process.exit(1);
  }
}

/* ---------- файлы ---------- */

function reset() {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
}

function copyDir(from, to, { rewrite = [] } = {}) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dest = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(src, dest, { rewrite });
    else if (entry.isFile()) {
      fs.copyFileSync(src, dest);
      if (rewrite.includes(path.extname(entry.name))) {
        const text = fs.readFileSync(dest, 'utf8');
        fs.writeFileSync(dest, path.extname(entry.name) === '.js' ? patchJs(rewriteText(text)) : rewriteText(text));
      }
    }
  }
}

function write(rel, content) {
  const file = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function writeJson(rel, data) {
  write(rel, `${JSON.stringify(rewriteJson(data), null, 2)}\n`);
}

/** HTML-страница: переписанные пути + подключение статического шлюза к API. */
function buildPage(sourceName, rel) {
  let html = fs.readFileSync(path.join(PUBLIC_DIR, sourceName), 'utf8');
  html = rewriteText(html);
  html = html.replace(
    /<head>/i,
    `<head>\n  <!-- статическая версия для GitHub Pages: данные из docs/api -->\n  <script src="${BASE}assets/js/static-mode.js"></script>`
  );
  write(rel, html);
}

/* ---------- сборка ---------- */

await checkServer();
console.log(`Сборка статической версии\n  источник: ${SOURCE}\n  база путей: ${BASE}\n  папка: docs/\n`);

const bootstrap = await api('/api/bootstrap');
const site = await api('/api/site');
const { games } = await api('/api/games?limit=60');
const { news } = await api('/api/news?limit=40');
const { guides } = await api('/api/guides');
const heroes = await api('/api/heroes');
const team = await api('/api/team');
const radio = await api('/api/radio');
const contacts = await api('/api/contacts');
const chat = await api('/api/chat');

reset();

/* 1. статика */
copyDir(path.join(PUBLIC_DIR, 'assets'), path.join(OUT, 'assets'), { rewrite: ['.js', '.css'] });
fs.copyFileSync(path.join(PUBLIC_DIR, 'manifest.webmanifest'), path.join(OUT, 'manifest.webmanifest'));
fs.writeFileSync(path.join(OUT, 'manifest.webmanifest'), rewriteText(fs.readFileSync(path.join(OUT, 'manifest.webmanifest'), 'utf8')));
if (fs.existsSync(path.join(PUBLIC_DIR, 'favicon.ico'))) fs.copyFileSync(path.join(PUBLIC_DIR, 'favicon.ico'), path.join(OUT, 'favicon.ico'));

/* статический шлюз поверх API (должен идти первым) */
const shim = fs.readFileSync(SHIM, 'utf8')
  .replaceAll('__BASE__', BASE)
  .replaceAll('__REPO__', REPO_URL);
write('assets/js/static-mode.js', shim);

/* 2. данные API */
writeJson('api/bootstrap.json', bootstrap);
writeJson('api/site.json', site);
writeJson('api/games.json', { games, total: games.length });
writeJson('api/news.json', { news });
writeJson('api/guides.json', { guides });
writeJson('api/heroes.json', heroes);
writeJson('api/team.json', team);
writeJson('api/radio.json', radio);
writeJson('api/contacts.json', contacts);
writeJson('api/chat.json', chat);

for (const game of games) {
  writeJson(`api/games/${game.slug}.json`, await api(`/api/games/${encodeURIComponent(game.slug)}`));
}
for (const item of news) {
  writeJson(`api/news/${item.slug}.json`, await api(`/api/news/${encodeURIComponent(item.slug)}`));
}
for (const item of guides) {
  writeJson(`api/guides/${item.slug}.json`, await api(`/api/guides/${encodeURIComponent(item.slug)}`));
}

const searchItems = [
  ...games.map((g) => ({ type: 'Игра', title: g.title, meta: g.genre, url: `/game/${g.slug}`, cover: g.cover })),
  ...news.map((n) => ({ type: 'Новость', title: n.title, meta: n.tag || 'Новость', url: `/news/${n.slug}`, cover: n.cover })),
  ...guides.map((g) => ({
    type: g.kind === 'event' ? 'Ивент' : 'Гайд',
    title: g.title,
    meta: g.kind === 'event' ? 'Ивент' : 'Гайд',
    url: `/guides/${g.slug}`,
    cover: g.cover
  }))
];
writeJson('api/search.json', { items: searchItems });

/* 3. страницы и ЧПУ-адреса */
buildPage('index.html', 'index.html');
for (const [source, route] of [
  ['library.html', 'library'],
  ['news.html', 'news'],
  ['guides.html', 'guides'],
  ['heroes.html', 'heroes'],
  ['administration.html', 'administration'],
  ['calculators.html', 'calculators'],
  ['contacts.html', 'contacts'],
  ['login.html', 'login'],
  ['register.html', 'register'],
  ['account.html', 'account']
]) {
  buildPage(source, `${route}/index.html`);
}

for (const game of games) buildPage('game.html', `game/${game.slug}/index.html`);
for (const item of news) buildPage('article.html', `news/${item.slug}/index.html`);
for (const item of guides) buildPage('article.html', `guides/${item.slug}/index.html`);

const customPages = (site.sections || []).filter((s) => s.kind === 'page' && s.visible !== false);
for (const page of customPages) buildPage('page.html', `p/${page.key}/index.html`);

/* 4. игры: статические HTML5-файлы */
let copiedGames = 0;
for (const game of games) {
  if (game.gameType === 'builtin') {
    const dir = path.join(GAMES_DIR, game.slug);
    if (!fs.existsSync(dir)) continue;
    copyDir(dir, path.join(OUT, 'play', game.slug));
    copiedGames += 1;
    continue;
  }
  /* внешняя игра: нужна только оболочка плеера, саму игру отдаёт её сервер */
  buildPage('play.html', `play/${game.slug}/index.html`);
  copiedGames += 1;
}

/* 5. служебные файлы */
write('.nojekyll', '');
write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${REPO_URL}\n`);
write('404.html', `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><title>Страница не найдена — Белая мгла</title>
<meta http-equiv="refresh" content="0; url=${BASE}">
<script>location.replace(${JSON.stringify(BASE)});</script>
</head><body style="background:#070908;color:#dff5ec;font:16px system-ui,sans-serif;padding:40px">
<p>Страница не найдена. <a href="${BASE}" style="color:#3ee0a5">На главную</a>.</p>
</body></html>
`);

const stats = {
  pages: 1 + 10 + games.length + news.length + guides.length + customPages.length,
  games: copiedGames,
  news: news.length,
  guides: guides.length,
  api: 11 + games.length + news.length + guides.length
};
console.log(`Готово: docs/`);
console.log(`  страниц: ${stats.pages}, игр: ${stats.games}, новостей: ${stats.news}, гайдов и ивентов: ${stats.guides}`);
console.log(`  JSON-файлов API: ${stats.api}`);
console.log(`  адрес: https://<логин>.github.io${BASE}`);
