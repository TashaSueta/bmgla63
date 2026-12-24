/* ============================================================
   Статическая версия сайта для GitHub Pages.
   Подменяет /api/* на заранее собранные JSON из docs/api.
   Файл генерируется scripts/export-pages.mjs — не редактируйте docs вручную.
   ============================================================ */
(function () {
  var BASE = '/bmgla63/';
  var API = BASE + 'api/';
  var REPO = 'https://github.com/TashaSueta/bmgla63';
  var nativeFetch = typeof window.fetch === 'function' ? window.fetch.bind(window) : null;
  var cache = new Map();

  window.__BM_BASE__ = BASE;

  /* Признак статической сборки: по нему страницы прячут то, что требует сервера
     (вход, кабинет, избранное, оценки, чат, форму обратной связи). */
  window.__BM_STATIC__ = true;
  if (document.documentElement) document.documentElement.dataset.mode = 'static';

  var READ_ONLY = 'Это статическая версия на GitHub Pages: данные только для чтения. Вход, чат, избранное и админка работают на сервере.';

  /* лёгкая замена Response: нужны только ok/status/text/json, как в BM.api */
  function respond(data, status) {
    var code = status || 200;
    var text = JSON.stringify(data);
    return {
      ok: code < 400,
      status: code,
      headers: { get: function (name) { return String(name).toLowerCase() === 'content-type' ? 'application/json; charset=utf-8' : null; } },
      text: function () { return Promise.resolve(text); },
      json: function () { return Promise.resolve(JSON.parse(text)); }
    };
  }

  /* запасной путь для окружений без fetch (старые браузеры, тестовые движки) */
  function getJson(url) {
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', url, true);
      xhr.onload = function () {
        if (xhr.status >= 200 && xhr.status < 300) {
          try { resolve(JSON.parse(xhr.responseText)); } catch (err) { reject(err); }
        } else {
          reject(new Error('HTTP ' + xhr.status));
        }
      };
      xhr.onerror = function () { reject(new Error('Сеть недоступна')); };
      xhr.send();
    });
  }

  function fetchJson(name) {
    if (nativeFetch) {
      return nativeFetch(API + name).then(function (res) {
        if (!res.ok) throw new Error('Нет данных: ' + name);
        return res.json();
      });
    }
    return getJson(API + name);
  }

  function load(name) {
    if (!cache.has(name)) cache.set(name, fetchJson(name));
    return cache.get(name);
  }

  function norm(value) {
    return String(value || '').toLowerCase().replace(/ё/g, 'е');
  }

  function limitOf(params, fallback, max) {
    var value = parseInt(params.get('limit'), 10);
    if (!value || value < 1) value = fallback;
    return Math.min(max, value);
  }

  function filterGames(payload, params) {
    var list = (payload.games || []).slice();
    var search = norm(params.get('search'));
    var genre = params.get('genre') || '';
    var author = params.get('author') || '';
    var section = params.get('section') || '';
    var sort = params.get('sort') || 'popular';

    if (search) {
      var words = search.split(/\s+/).filter(Boolean);
      list = list.filter(function (g) {
        var hay = norm([g.title, g.shortDesc, g.author, g.genre, (g.tags || []).join(' ')].join(' '));
        return words.every(function (w) { return hay.indexOf(w) !== -1; });
      });
    }
    if (genre) list = list.filter(function (g) { return g.genre === genre; });
    if (author) list = list.filter(function (g) { return g.author === author; });
    if (section === 'featured') list = list.filter(function (g) { return g.featured; });
    if (section === 'popular') list = list.filter(function (g) { return g.popular; });
    if (section === 'new') {
      var edge = Date.now() - 120 * 864e5;
      list = list.filter(function (g) { return new Date(g.createdAt).getTime() >= edge; });
    }
    if (section === 'tasha') list = list.filter(function (g) { return g.author === 'Таша'; });

    var byPlays = function (a, b) { return (b.plays || 0) - (a.plays || 0) || (a.sortOrder || 0) - (b.sortOrder || 0); };
    if (sort === 'new') list.sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });
    else if (sort === 'title') list.sort(function (a, b) { return String(a.title).localeCompare(String(b.title), 'ru'); });
    else if (sort === 'rating') list.sort(function (a, b) { return (b.rating || 0) - (a.rating || 0) || byPlays(a, b); });
    else list.sort(byPlays);

    var limit = limitOf(params, 24, 60);
    var out = list.slice(0, limit);
    return { games: out, total: out.length };
  }

  function suggest(payload, params) {
    var q = norm(params.get('q')).slice(0, 60);
    if (q.length < 2) return { items: [] };
    var words = q.split(/\s+/).filter(Boolean).slice(0, 4);
    var items = (payload.items || []).filter(function (item) {
      var title = norm(item.title);
      var meta = norm(item.meta);
      return words.every(function (w) { return title.indexOf(w) !== -1 || meta.indexOf(w) !== -1; });
    });
    return { items: items.slice(0, 8) };
  }

  var passthrough = function (input, init) {
    if (nativeFetch) return nativeFetch(input, init);
    return Promise.reject(new Error('fetch недоступен'));
  };

  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    var parsed;
    try { parsed = new URL(url, location.href); } catch (err) { return passthrough(input, init); }

    var at = parsed.pathname.indexOf(API);
    if (at === -1) return passthrough(input, init);

    var raw = parsed.pathname.slice(at + API.length).replace(/\/+$/, '');
    var params = parsed.searchParams;

    if (method !== 'GET') return Promise.resolve(respond({ error: READ_ONLY }, 403));

    var done = function (value) { return Promise.resolve(respond(value)); };
    var notFound = function (what) { return Promise.resolve(respond({ error: what || 'Не найдено в статической версии' }, 404)); };
    var fail = function (err) {
      return Promise.resolve(respond({ error: err && err.message ? err.message : 'Данных нет' }, 404));
    };

    var match;

    if (raw === 'bootstrap') {
      return load('bootstrap.json').then(function (data) { return done(Object.assign({}, data, { user: null })); }).catch(fail);
    }
    if (raw === 'site') return load('site.json').then(done).catch(fail);
    if (raw === 'games') return load('games.json').then(function (data) { return done(filterGames(data, params)); }).catch(fail);
    if ((match = /^games\/(.+)$/.exec(raw))) {
      return load('games/' + decodeURIComponent(match[1]) + '.json').then(done).catch(notFound.bind(null, 'Игра не найдена'));
    }
    if (raw === 'news') {
      return load('news.json').then(function (data) {
        var limit = limitOf(params, 20, 40);
        return done({ news: (data.news || []).slice(0, limit) });
      }).catch(fail);
    }
    if ((match = /^news\/(.+)$/.exec(raw))) {
      return load('news/' + decodeURIComponent(match[1]) + '.json').then(done).catch(notFound.bind(null, 'Новость не найдена'));
    }
    if (raw === 'guides') return load('guides.json').then(done).catch(fail);
    if ((match = /^guides\/(.+)$/.exec(raw))) {
      return load('guides/' + decodeURIComponent(match[1]) + '.json').then(done).catch(notFound.bind(null, 'Материал не найден'));
    }
    if (raw === 'heroes') return load('heroes.json').then(done).catch(fail);
    if (raw === 'team') return load('team.json').then(done).catch(fail);
    if (raw === 'radio') return load('radio.json').then(done).catch(fail);
    if (raw === 'contacts') return load('contacts.json').then(done).catch(fail);
    if (raw === 'chat') return load('chat.json').then(done).catch(fail);
    if (raw === 'suggest') return load('search.json').then(function (data) { return done(suggest(data, params)); }).catch(fail);
    if (raw === 'radio/now') {
      return load('radio.json').then(function (data) {
        var id = Number(params.get('station'));
        var station = (data.stations || []).find(function (s) { return s.id === id; });
        if (!station) return notFound('Станция не найдена');
        return done({ title: null, station: station });
      }).catch(fail);
    }
    if (raw === 'me/library') return done({ favorites: [], favoriteGuides: [], history: [] });
    if (raw === 'me' || raw === 'me/email' || raw === 'auth/me') return Promise.resolve(respond({ error: 'В статической версии вход недоступен' }, 401));
    if (/^auth\//.test(raw)) return Promise.resolve(respond({ error: 'В статической версии вход недоступен. Полная версия сайта — в Codespaces.' }, 403));

    return notFound();
  };

  /* ссылки, которые строятся в рантайме, приводим к префиксу репозитория */
  function fixAnchor(a) {
    if (!a || !a.getAttribute) return;
    var href = a.getAttribute('href');
    if (!href || href.charAt(0) !== '/' || href.indexOf('//') === 0) return;
    if (href.indexOf(BASE) === 0) return;
    a.setAttribute('href', BASE + href.slice(1));
  }

  function scan(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.tagName === 'A') fixAnchor(root);
    if (root.querySelectorAll) root.querySelectorAll('a[href^="/"]').forEach(fixAnchor);
  }

  function mountBadge() {
    if (document.getElementById('bmStaticBadge')) return;
    var box = document.createElement('div');
    box.id = 'bmStaticBadge';
    box.style.cssText = [
      'position:fixed', 'left:12px', 'bottom:12px', 'z-index:60',
      'padding:6px 10px', 'border-radius:999px', 'font:500 11px/1.4 "Manrope",system-ui,sans-serif',
      'color:#bfe9d8', 'background:rgba(8,14,12,.82)', 'border:1px solid rgba(62,224,165,.28)',
      'backdrop-filter:blur(6px)', 'max-width:70vw'
    ].join(';');
    box.innerHTML = 'Статическая версия на GitHub Pages · <a href="' + REPO + '" target="_blank" rel="noopener" ' +
      'style="color:#3ee0a5;text-decoration:none">исходники</a> · вход и админка — на сервере';
    document.body.appendChild(box);
  }

  function start() {
    scan(document.body);
    mountBadge();
    new MutationObserver(function (mutations) {
      mutations.forEach(function (m) {
        if (m.type === 'attributes') { fixAnchor(m.target); return; }
        m.addedNodes.forEach(function (node) { if (node.nodeType === 1) scan(node); });
      });
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
