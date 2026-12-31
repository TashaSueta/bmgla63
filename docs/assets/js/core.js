/* ============================================================
   Белая мгла — общее ядро фронтенда
   ============================================================ */
(function () {
  const BM = {};

  /* ---------- утилиты ---------- */
  BM.esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));

  BM.fmtNum = (n) => new Intl.NumberFormat('ru-RU').format(Number(n) || 0);

  BM.fmtPlays = (n) => {
    const num = Number(n) || 0;
    if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace('.', ',')} млн`;
    if (num >= 1000) return `${(num / 1000).toFixed(1).replace('.', ',').replace(',0', '')} тыс.`;
    return String(num);
  };

  BM.fmtDate = (iso, opts) => {
    if (!iso) return '—';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleDateString('ru-RU', opts || { day: 'numeric', month: 'long', year: 'numeric' });
  };

  BM.fmtDateShort = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleDateString('ru-RU', { day: '2-digit', month: 'short' });
  };

  BM.relative = (iso) => {
    if (!iso) return '';
    const diff = Date.now() - new Date(iso).getTime();
    const mins = Math.round(diff / 60000);
    if (mins < 1) return 'только что';
    if (mins < 60) return `${mins} мин назад`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return `${hours} ч назад`;
    const days = Math.round(hours / 24);
    if (days < 30) return `${days} дн назад`;
    return BM.fmtDate(iso);
  };

  /* «[EMP] Sofi» → «SO»: альянс-тег в инициалы не попадает */
  BM.initials = (name) => String(name || '?')
    .replace(/^\s*\[[^\]]*\]\s*/, '')
    .trim()
    .slice(0, 2)
    .toUpperCase() || '?';

  /* ---------- новогоднее оформление ----------
     Включено по умолчанию, состояние запоминается в браузере.
     Кнопка-переключатель стоит рядом с поиском в шапке. */
  const NEWYEAR_KEY = 'bm-newyear';
  BM.newyear = (() => {
    try {
      const saved = localStorage.getItem(NEWYEAR_KEY);
      return saved === null ? true : saved === '1';
    } catch { return true; }
  })();

  BM.setNewYear = function (on, { save = true } = {}) {
    BM.newyear = Boolean(on);
    document.documentElement.classList.toggle('newyear', BM.newyear);
    document.querySelectorAll('[data-newyear-toggle]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(BM.newyear));
      btn.classList.toggle('is-on', BM.newyear);
      const label = btn.querySelector('.ny-label');
      if (label) label.textContent = BM.newyear ? 'Новогодний стиль включён' : 'Новогодний стиль выключен';
    });
    if (save) {
      try { localStorage.setItem(NEWYEAR_KEY, BM.newyear ? '1' : '0'); } catch {}
    }
  };
  BM.setNewYear(BM.newyear, { save: false });

  /* ---------- светлая и тёмная тема ---------- */
  const THEME_KEY = 'bm-theme';
  BM.theme = (() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      return saved === 'light' ? 'light' : 'dark';
    } catch { return 'dark'; }
  })();

  BM.setTheme = function (value, { save = true } = {}) {
    BM.theme = value === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = BM.theme;
    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(BM.theme === 'light'));
      btn.setAttribute('title', BM.theme === 'light' ? 'Сейчас светлая тема — включить тёмную' : 'Сейчас тёмная тема — включить светлую');
      const icon = btn.querySelector('.theme-icon');
      if (icon) icon.textContent = BM.theme === 'light' ? '🌙' : '☀️';
      const label = btn.querySelector('.theme-label');
      if (label) label.textContent = BM.theme === 'light' ? 'Светлая тема' : 'Тёмная тема';
    });
    if (save) {
      try { localStorage.setItem(THEME_KEY, BM.theme); } catch {}
    }
  };
  BM.setTheme(BM.theme, { save: false });

  /* ---------- ёлочка под «Новостями дня» ---------- */
  const NYTREE_KEY = 'bm-nytree';
  BM.nyTree = (() => {
    try {
      const saved = localStorage.getItem(NYTREE_KEY);
      return saved === null ? true : saved === '1';
    } catch { return true; }
  })();

  BM.setNyTree = function (on, { save = true } = {}) {
    BM.nyTree = Boolean(on);
    document.documentElement.dataset.nytree = BM.nyTree ? 'on' : 'off';
    document.querySelectorAll('[data-nytree-target]').forEach((el) => {
      if (el === document.documentElement) return;
      el.hidden = !BM.nyTree;
    });
    document.querySelectorAll('[data-nytree-toggle]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(BM.nyTree));
      btn.classList.toggle('is-on', BM.nyTree);
      btn.setAttribute('title', BM.nyTree ? 'Спрятать ёлочку' : 'Показать ёлочку');
    });
    if (save) {
      try { localStorage.setItem(NYTREE_KEY, BM.nyTree ? '1' : '0'); } catch {}
    }
  };
  BM.setNyTree(BM.nyTree, { save: false });

  /* Переключатели темы, ёлочки и новогоднего стиля ловим один раз на документе:
     шапка и мобильное меню перерисовываются, и обработчики не должны дублироваться. */
  if (!BM.togglesBound) {
    BM.togglesBound = true;
    document.addEventListener('click', (e) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      if (target.closest('[data-theme-toggle]')) {
        BM.setTheme(BM.theme === 'light' ? 'dark' : 'light');
        BM.toast(BM.theme === 'light' ? 'Светлая тема включена' : 'Тёмная тема включена');
        return;
      }
      if (target.closest('[data-nytree-toggle]')) {
        BM.setNyTree(!BM.nyTree);
        BM.toast(BM.nyTree ? 'Ёлочка на месте' : 'Ёлочка спрятана');
        return;
      }
      if (target.closest('[data-newyear-toggle]')) {
        BM.setNewYear(!BM.newyear);
        BM.toast(BM.newyear ? 'Новогодний стиль включён' : 'Новогодний стиль выключен');
      }
    });
  }

  /* снежинки поверх страницы рисуем один раз */
  BM.initSnow = function () {
    if (document.querySelector('.ny-snow')) return;
    const box = document.createElement('div');
    box.className = 'ny-snow';
    box.setAttribute('aria-hidden', 'true');
    const flakes = [];
    for (let i = 0; i < 28; i++) {
      const x = Math.round(Math.random() * 100);
      const size = 2 + Math.round(Math.random() * 4);
      const dur = 9 + Math.round(Math.random() * 14);
      const delay = -Math.round(Math.random() * dur);
      const op = (0.25 + Math.random() * 0.6).toFixed(2);
      flakes.push(`<span style="--x:${x}%;--s:${size}px;--d:${dur}s;--delay:${delay}s;--o:${op}"></span>`);
    }
    box.innerHTML = flakes.join('');
    document.body.appendChild(box);
  };
  BM.initSnow();

  /* ---------- статическая версия (GitHub Pages) ---------- */

  /* Флаг ставит assets/js/static-mode.js, который подключается только в docs/. */
  BM.static = Boolean(window.__BM_STATIC__);

  BM.staticNoteHtml = (text, cls = '') =>
    `<div class="static-note ${cls}">
       <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v4h1"/></svg>
       <span>${BM.esc(text)}</span>
     </div>`;

  BM.STATIC_NOTE = 'Функционал в разработке: вход, кабинет, избранное и оценки пока недоступны — они появятся в ближайших обновлениях.';

  /* Подпись у недоступных действий в статической версии */
  BM.SOON = 'Функционал в разработке';

  BM.avatarHTML = (user, cls = '') => {
    if (!user) return '';
    if (user.avatar) return `<span class="avatar ${cls}"><img src="${BM.esc(user.avatar)}" alt="${BM.esc(user.displayName || user.username)}"></span>`;
    return `<span class="avatar ${cls}">${BM.esc(BM.initials(user.displayName || user.username))}</span>`;
  };

  /* ---------- API ---------- */
  BM.api = async function (path, options = {}) {
    const opts = { method: options.method || 'GET', headers: {}, credentials: 'same-origin' };
    if (options.body instanceof FormData) {
      opts.body = options.body;
    } else if (options.body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(options.body);
    }
    const res = await fetch(path, opts);
    let data = null;
    const text = await res.text();
    try { data = text ? JSON.parse(text) : {}; } catch { data = { error: text }; }
    if (!res.ok) {
      const err = new Error((data && data.error) || `Ошибка ${res.status}`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  };

  /* ---------- уведомления ---------- */
  BM.toast = function (message, type = 'ok', timeout = 3800) {
    let wrap = document.querySelector('.toast-wrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'toast-wrap';
      document.body.appendChild(wrap);
    }
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `<span class="dot"></span><span>${BM.esc(message)}</span>`;
    wrap.appendChild(el);
    setTimeout(() => {
      el.style.transition = 'opacity .3s, transform .3s';
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      setTimeout(() => el.remove(), 320);
    }, timeout);
  };

  /* ---------- состояние пользователя и конструктора сайта ---------- */
  BM.state = { user: null, genres: [], stats: {}, site: { sections: [], texts: {}, buttons: {} } };

  const DEFAULT_NAV = [
    { href: '/bmgla63/calculators', label: 'Посчитаем за вас' },
    { href: '/', label: 'Главная' },
    { href: '/bmgla63/library', label: 'Библиотека игр' },
    { href: '/bmgla63/news', label: 'Новости' },
    { href: '/bmgla63/guides', label: 'Гайды и ивенты' },
    { href: '/bmgla63/heroes', label: 'Герои' },
    { href: '/bmgla63/administration', label: 'Администрация' },
    { href: '/bmgla63/contacts', label: 'Контакты' }
  ];

  BM.text = function (key, fallback = '') {
    const value = BM.state?.site?.texts?.[key];
    return value === undefined || value === null ? fallback : value;
  };

  /* пункты меню из конструктора сайта; базовый список — только если конфигурации нет вовсе */
  BM.navSections = function () {
    const all = BM.state?.site?.sections || [];
    if (!all.length) return DEFAULT_NAV;
    return all
      .filter((s) => (s.kind === 'nav' || s.kind === 'page') && s.visible && s.inNav)
      .map((s) => ({ href: s.href, label: s.title }));
  };

  BM.buttons = (slot) => (BM.state?.site?.buttons?.[slot] || []).filter((b) => b.visible);

  BM.btnClass = (variant) => ({
    primary: 'btn-primary',
    emerald: 'btn-emerald',
    ember: 'btn-ember',
    outline: 'btn-outline-ember',
    ghost: 'btn-ghost'
  }[variant] || 'btn-primary');

  BM.buttonHTML = (button) =>
    `<a class="btn ${BM.btnClass(button.variant)}" href="${BM.esc(button.href)}">${BM.esc(button.label)}</a>`;

  /* подстановка редактируемых текстов в разметку: <span data-text="home.lead">…</span> */
  BM.applyTexts = function (root = document) {
    const texts = BM.state?.site?.texts || {};
    root.querySelectorAll('[data-text]').forEach((el) => {
      const value = texts[el.dataset.text];
      if (value !== undefined && value !== null) el.textContent = value;
    });
    const title = texts['site.title'];
    const sub = texts['site.sub'];
    root.querySelectorAll('[data-logo-title]').forEach((el) => { if (title !== undefined) el.textContent = title; });
    root.querySelectorAll('[data-logo-sub]').forEach((el) => { if (sub !== undefined) el.textContent = sub; });
  };
  BM.loadState = async function () {
    try {
      const data = await BM.api('/bmgla63/api/bootstrap');
      BM.state = data;
    } catch (err) {
      console.warn('Не удалось загрузить состояние', err);
    }
    return BM.state;
  };

  BM.requireAuth = async function (redirectTo) {
    await BM.loadState();
    if (!BM.state.user) {
      location.href = `/bmgla63/login?next=${encodeURIComponent(redirectTo || location.pathname + location.search)}`;
      return null;
    }
    return BM.state.user;
  };

  /* ---------- логотип ---------- */
  BM.logoSVG = `<svg class="logo-mark" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M24 3l16.5 9.5v19L24 41 7.5 31.5v-19L24 3z" stroke="url(#lgG)" stroke-width="1.6"/>
    <path d="M24 14v16M17 18l14 8M31 18l-14 8" stroke="#eef3f0" stroke-width="1.4" stroke-linecap="round" opacity=".8"/>
    <circle cx="24" cy="24" r="4.4" fill="url(#lgF)"/>
    <defs>
      <linearGradient id="lgG" x1="7" y1="3" x2="41" y2="42" gradientUnits="userSpaceOnUse">
        <stop stop-color="#3ee0a5"/><stop offset="1" stop-color="#ff8a3c" stop-opacity=".7"/>
      </linearGradient>
      <radialGradient id="lgF" cx="0" cy="0" r="1" gradientTransform="translate(24 24) rotate(90) scale(5)">
        <stop stop-color="#ffb066"/><stop offset="1" stop-color="#ff6a1f"/>
      </radialGradient>
    </defs>
  </svg>`;

  /* ---------- шапка ---------- */
  BM.mountHeader = function () {
    const slot = document.getElementById('header-slot');
    if (!slot) return;
    const path = location.pathname.replace(/\/$/, '') || '/';
    const isActive = (href) => href === '/' ? path === '/' : path.split('?')[0].startsWith(href);
    const user = BM.state.user;
    const NAV = BM.navSections();

    const navHTML = NAV.map((item) =>
      `<a class="nav-link ${isActive(item.href) ? 'active' : ''}" href="${BM.esc(item.href)}">${BM.esc(item.label)}</a>`
    ).join('');

    const headerButtons = BM.buttons('header')
      .map((b) => `<a class="btn ${BM.btnClass(b.variant)} btn-sm hide-sm" href="${BM.esc(b.href)}">${BM.esc(b.label)}</a>`)
      .join('');

    const searchForm = (cls) => `
      <form class="search ${cls}" action="/bmgla63/library" method="get" role="search" autocomplete="off">
        <span class="icon"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg></span>
        <input type="search" name="search" placeholder="Поиск: игра, гайд…" aria-label="Поиск по сайту" autocomplete="off">
        <div class="search-suggest" role="listbox" hidden></div>
      </form>`;

    const authArea = user
      ? `<button class="user-chip" id="userChip" aria-haspopup="true" aria-expanded="false">
           ${BM.avatarHTML(user, 'avatar-sm')}
           <span class="user-chip-name">${BM.esc(user.displayName || user.username)}</span>
           <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M6 9l6 6 6-6"/></svg>
         </button>`
      : (BM.static
          ? ''
          : `<a class="btn btn-ghost btn-sm" href="/bmgla63/login">Войти</a>`);

    slot.innerHTML = `
      <header class="site-header">
        <div class="container header-inner">
          <a class="logo" href="/bmgla63/" aria-label="Белая мгла — на главную">
            ${BM.logoSVG}
            <span class="logo-text">
              <span class="logo-title" data-logo-title>Белая мгла</span>
              <span class="logo-sub" data-logo-sub>выживание</span>
            </span>
          </a>
          <nav class="nav" aria-label="Основная навигация">${navHTML}</nav>
          <div class="header-actions">
            <button class="btn btn-ghost btn-icon theme-toggle" data-theme-toggle
                    aria-pressed="${BM.theme === 'light'}" aria-label="Переключить тему"
                    title="Тема сайта">
              <span class="theme-icon" aria-hidden="true">${BM.theme === 'light' ? '🌙' : '☀️'}</span>
            </button>
            <button class="btn btn-ghost btn-icon newyear-toggle" data-newyear-toggle
                    aria-pressed="${BM.newyear}" aria-label="Новогоднее оформление"
                    title="Новогоднее оформление: ${BM.newyear ? 'включено' : 'выключено'}">
              <span class="ny-icon" aria-hidden="true">🎄</span>
            </button>
            ${searchForm('desktop-search')}
            ${headerButtons}
            ${authArea}
            <button class="btn btn-ghost btn-icon menu-toggle" id="menuToggle" aria-label="Меню" aria-expanded="false">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
            </button>
          </div>
        </div>
        <div class="ny-garland" aria-hidden="true"></div>
      </header>

      <div class="mobile-menu" id="mobileMenu">
        <form class="search mobile-search" action="/bmgla63/library" method="get" role="search" autocomplete="off">
          <span class="icon"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg></span>
          <input type="search" name="search" placeholder="Поиск: игра, гайд…" aria-label="Поиск по сайту" autocomplete="off">
          <div class="search-suggest" role="listbox" hidden></div>
        </form>
        <button class="btn btn-ghost newyear-toggle-row" data-theme-toggle aria-pressed="${BM.theme === 'light'}">
          <span class="theme-icon" aria-hidden="true">${BM.theme === 'light' ? '🌙' : '☀️'}</span>
          <span class="theme-label">${BM.theme === 'light' ? 'Светлая тема' : 'Тёмная тема'}</span>
        </button>
        <button class="btn btn-ghost newyear-toggle-row" data-newyear-toggle aria-pressed="${BM.newyear}">
          <span class="ny-icon" aria-hidden="true">🎄</span>
          <span class="ny-label">${BM.newyear ? 'Новогодний стиль включён' : 'Новогодний стиль выключен'}</span>
        </button>
        ${NAV.map((i) => `<a href="${BM.esc(i.href)}">${BM.esc(i.label)}<span class="dim">→</span></a>`).join('')}
        ${user
          ? `<a href="/bmgla63/account">Личный кабинет<span class="dim">→</span></a>
             ${user.isStaff ? `<a href="/bmgla63/admin">${user.isAdmin ? 'Админ' : 'Модерация'}-панель<span class="dim">→</span></a>` : ''}
             <button class="btn btn-ghost mt-2" id="logoutMobile" style="width:100%">Выйти</button>`
          : (BM.static
              ? `<div class="mt-2">${BM.staticNoteHtml('Вход и регистрация — функционал в разработке.')}</div>`
              : `<div class="flex gap-1 mt-2"><a class="btn btn-primary" style="flex:1" href="/bmgla63/register">Регистрация</a><a class="btn btn-ghost" style="flex:1" href="/bmgla63/login">Войти</a></div>`)}
      </div>

      ${user ? `
      <div class="user-menu" id="userMenu">
        <div class="menu-head">Аккаунт</div>
        <a href="/bmgla63/account">Профиль и библиотека</a>
        <a href="/bmgla63/account#favorites">Избранное</a>
        <a href="/bmgla63/account#history">Недавно играли</a>
        ${user.isStaff ? `<div class="divider"></div><div class="menu-head">${user.isAdmin ? 'Владелец' : 'Модерация'}</div><a href="/bmgla63/admin">${user.isAdmin ? 'Админ' : 'Модерация'}-панель</a>` : ''}
        <div class="divider"></div>
        <button id="logoutBtn">Выйти из аккаунта</button>
      </div>` : ''}
    `;

    BM.fitHeader();
    if (!BM.headerFitBound) {
      BM.headerFitBound = true;
      let fitTimer = null;
      window.addEventListener('resize', () => {
        clearTimeout(fitTimer);
        fitTimer = setTimeout(() => BM.fitHeader(), 120);
      });
    }

    // мобильное меню
    const menuToggle = document.getElementById('menuToggle');
    const mobileMenu = document.getElementById('mobileMenu');
    menuToggle?.addEventListener('click', () => {
      const open = mobileMenu.classList.toggle('open');
      menuToggle.setAttribute('aria-expanded', String(open));
    });

    // меню пользователя
    const chip = document.getElementById('userChip');
    const userMenu = document.getElementById('userMenu');
    chip?.addEventListener('click', (e) => {
      e.stopPropagation();
      userMenu.classList.toggle('open');
      chip.setAttribute('aria-expanded', String(userMenu.classList.contains('open')));
    });
    document.addEventListener('click', () => userMenu?.classList.remove('open'));

    const logout = async () => {
      try {
        await BM.api('/bmgla63/api/auth/logout', { method: 'POST' });
        BM.state.user = null;
        BM.toast('Вы вышли из аккаунта');
        setTimeout(() => { location.href = '/'; }, 400);
      } catch (err) {
        BM.toast(err.message, 'err');
      }
    };
    document.getElementById('logoutBtn')?.addEventListener('click', logout);
    document.getElementById('logoutMobile')?.addEventListener('click', logout);

    document.querySelectorAll('.search').forEach((form) => BM.bindSearch(form));

    // горячая клавиша поиска
    document.addEventListener('keydown', (e) => {
      if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement?.tagName || '')) {
        e.preventDefault();
        document.querySelector('.desktop-search input, .mobile-search input')?.focus();
      }
      if (e.key === 'Escape') {
        mobileMenu?.classList.remove('open');
        userMenu?.classList.remove('open');
      }
    });
  };

  /* ---------- подвал ---------- */
  /* Шапка: следим, чтобы последние пункты меню никогда не обрезались.
     Мало места — убираем поиск в бургер; совсем мало — прячем меню в бургер. */
  BM.fitHeader = function () {
    const header = document.querySelector('.site-header');
    if (!header) return;
    const nav = header.querySelector('.nav');
    if (!nav) return;
    header.classList.remove('nav-tight', 'nav-hidden');
    if (!nav.clientWidth) return;
    if (nav.scrollWidth > nav.clientWidth + 1) header.classList.add('nav-tight');
    if (nav.scrollWidth > nav.clientWidth + 1) header.classList.add('nav-hidden');
  };

  BM.mountFooter = function () {
    const slot = document.getElementById('footer-slot');
    if (!slot) return;

    const siteSections = BM.state?.site?.sections || [];
    const navSections = siteSections.filter((s) => (s.kind === 'nav' || s.kind === 'page') && s.visible);
    const fallbackNav = DEFAULT_NAV.map((n) => ({ title: n.label, href: n.href }));
    const all = siteSections.length ? navSections : fallbackNav;
    const half = Math.ceil(all.length / 2);
    const linkList = (items) => items.map((item) =>
      `<a href="${BM.esc(item.href)}">${BM.esc(item.title)}</a>`).join('');

    const year = new Date().getFullYear();
    const copy = BM.text('footer.copy', '«Белая мгла: Выживание» — игровая платформа и помощь по станции. Все игры запускаются в браузере.').replace('{year}', year);

    slot.innerHTML = `
      <footer class="site-footer">
        <div class="container">
          <div class="footer-top">
            <div class="footer-col">
              <a class="logo" href="/bmgla63/">
                ${BM.logoSVG}
                <span class="logo-text">
                  <span class="logo-title" data-logo-title>Белая мгла</span>
                  <span class="logo-sub" data-logo-sub>выживание</span>
                </span>
              </a>
              <p class="footer-about" data-text="footer.about">Платформа браузерных игр вселенной «Белой мглы». Играйте без установки — прямо в браузере, на компьютере и телефоне.</p>
            </div>
            <div class="footer-col">
              <h4>Разделы</h4>
              ${linkList(all.slice(0, half))}
            </div>
            <div class="footer-col">
              <h4>Ещё на сайте</h4>
              ${linkList(all.slice(half))}
              <a href="/bmgla63/account">Личный кабинет</a>
            </div>
            <div class="footer-col">
              <h4>Станция</h4>
              <p class="footer-about" style="margin-top:0"><span data-text="footer.status1">Температура за бортом: −41 °C</span><br><span data-text="footer.status2">Топка работает: 24/7</span><br><span data-text="footer.status3">Смена: круглосуточная</span></p>
              <div class="footer-socials">
                <a href="/bmgla63/contacts" aria-label="Telegram"><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M21.9 4.3L18.8 19c-.2 1-.9 1.3-1.8.8l-4.9-3.6-2.4 2.3c-.3.3-.5.5-1 .5l.4-5 9.1-8.2c.4-.4-.1-.6-.6-.2L7.4 12.3 2.6 10.8c-1-.3-1-1 .2-1.5l17.7-6.8c.9-.3 1.6.2 1.4 1.8z"/></svg></a>
                <a href="/bmgla63/contacts" aria-label="Discord"><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M19.5 5.6A17 17 0 0015.3 4l-.3.7c1.4.4 2.6 1 3.7 1.7a12.8 12.8 0 00-11.4 0c1.1-.7 2.4-1.3 3.7-1.7L10.7 4a17 17 0 00-4.2 1.6C4 9.4 3.3 13 3.6 16.5A17 17 0 008.8 19l.7-1.2c-.8-.3-1.5-.7-2.2-1.2l.5-.4a12.6 12.6 0 0010.4 0l.5.4c-.7.5-1.5.9-2.2 1.2l.7 1.2a17 17 0 005.2-2.5c.4-4-.7-7.6-2.9-10.9zM9.4 14.4c-.9 0-1.7-.9-1.7-1.9s.8-1.9 1.7-1.9c1 0 1.7.9 1.7 1.9s-.8 1.9-1.7 1.9zm5.2 0c-.9 0-1.7-.9-1.7-1.9s.8-1.9 1.7-1.9c1 0 1.7.9 1.7 1.9s-.7 1.9-1.7 1.9z"/></svg></a>
                <a href="/bmgla63/contacts" aria-label="VK"><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M13 16.5c-5.6 0-8.9-3.9-9-10.3h2.8c.1 4.7 2.2 6.7 3.8 7.1V6.2H13v4c1.6-.2 3.3-2 3.9-4h2.8c-.4 2.4-2.1 4.2-3.3 4.9 1.2.6 3.1 2.1 3.8 5.4h-3.1c-.6-1.9-2.1-3.4-4.1-3.5v3.5H13z"/></svg></a>
              </div>
            </div>
          </div>
          <div class="footer-bottom">
            <span>© ${year} <span data-text="footer.copy">${BM.esc(BM.text('footer.copy', '«Белая мгла: Выживание» — игровая платформа и помощь по станции. Все игры запускаются в браузере.'))}</span></span>
            <span class="flex gap-2"><a href="/bmgla63/administration">Правила</a><a href="/bmgla63/contacts">Поддержка</a>${BM.static ? '' : '<a href="/bmgla63/login">Вход</a>'}</span>
          </div>
        </div>
      </footer>`;
    const copyEl = slot.querySelector('[data-text="footer.copy"]');
    if (copyEl) copyEl.textContent = copy;
  };

  /* ---------- карточка игры ---------- */
  BM.gameCard = function (game, opts = {}) {
    if (!game) return '';
    const cover = game.cover
      ? `<img src="${BM.esc(game.cover)}" alt="${BM.esc(game.title)}" loading="lazy" onerror="this.style.display='none'">`
      : `<span class="cover-empty">${BM.esc(BM.initials(game.title))}</span>`;
    const badge = game.featured
      ? '<span class="game-badge emerald">Рекомендуем</span>'
      : game.isNew
        ? '<span class="game-badge ember">Новинка</span>'
        : (game.author === 'Таша' ? '<span class="game-badge ember">от Таши</span>' : '');
    const tags = (game.tags || []).slice(0, 3).map((t) => `<span class="tag">${BM.esc(t)}</span>`).join('');
    return `
      <a class="game-card ${opts.big ? 'big' : ''} reveal" href="/bmgla63/game/${encodeURIComponent(game.slug)}">
        <div class="game-cover">
          ${cover}${badge}
          <span class="game-play-hint">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
            Играть
          </span>
        </div>
        <div class="game-body">
          <div class="game-title">${BM.esc(game.title)}</div>
          <div class="game-desc">${BM.esc(game.shortDesc || '')}</div>
          <div class="extra">${tags}</div>
          <div class="game-meta">
            <span class="genre-chip">${BM.esc(game.genre)}</span>
            <span>ПК и телефон</span>
          </div>
        </div>
      </a>`;
  };

  BM.skeletons = (count, cols) => Array.from({ length: count }, () => '<div class="skeleton"></div>').join('');

  /* ---------- анимация появления ---------- */
  BM.reveal = function (root = document) {
    const items = root.querySelectorAll('.reveal:not(.in)');
    if (!items.length) return;
    if (!('IntersectionObserver' in window)) {
      items.forEach((el) => el.classList.add('in'));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    items.forEach((el, i) => {
      el.style.transitionDelay = `${Math.min(i % 8, 6) * 45}ms`;
      io.observe(el);
    });
  };

  /* ---------- снег и искры ---------- */
  BM.weather = function (canvas) {
    if (!canvas) return () => {};
    const ctx = canvas.getContext('2d');
    if (!ctx) return () => {};
    let width = 0; let height = 0; let raf = 0;
    let flakes = []; let embers = [];
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width; height = rect.height;
      canvas.width = width * dpr; canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const target = Math.min(140, Math.round(width / 11));
      flakes = Array.from({ length: target }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: Math.random() * 1.6 + 0.4,
        vy: Math.random() * 0.5 + 0.16,
        vx: Math.random() * 0.35 - 0.12,
        a: Math.random() * 0.5 + 0.15
      }));
      embers = Array.from({ length: Math.min(26, Math.round(width / 55)) }, () => ({
        x: Math.random() * width,
        y: height * (0.55 + Math.random() * 0.45),
        r: Math.random() * 1.7 + 0.6,
        vy: -(Math.random() * 0.55 + 0.2),
        vx: Math.random() * 0.3 - 0.15,
        a: Math.random() * 0.7 + 0.2,
        hue: Math.random() > 0.4 ? 28 : 160
      }));
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      for (const f of flakes) {
        f.y += f.vy; f.x += f.vx + Math.sin(f.y / 60) * 0.12;
        if (f.y > height + 4) { f.y = -4; f.x = Math.random() * width; }
        if (f.x < -4) f.x = width + 4;
        if (f.x > width + 4) f.x = -4;
        ctx.beginPath();
        ctx.fillStyle = `rgba(226, 240, 236, ${f.a})`;
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const e of embers) {
        e.y += e.vy; e.x += e.vx + Math.sin(e.y / 40) * 0.2;
        e.a -= 0.0016;
        if (e.y < -10 || e.a <= 0) {
          e.y = height + 6; e.x = Math.random() * width; e.a = Math.random() * 0.7 + 0.2;
        }
        const grd = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.r * 7);
        const color = e.hue === 28 ? '255, 138, 60' : '62, 224, 165';
        grd.addColorStop(0, `rgba(${color}, ${e.a})`);
        grd.addColorStop(1, `rgba(${color}, 0)`);
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r * 7, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };

    resize();
    if (!reduce) draw();
    else {
      // статичный кадр для reduced motion
      draw(); cancelAnimationFrame(raf);
    }
    const onResize = () => { resize(); };
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    };
  };

  /* ---------- подсказки поиска ---------- */
  BM.bindSearch = function (form) {
    const input = form.querySelector('input[name="search"]');
    const box = form.querySelector('.search-suggest');
    if (!input || !box) return;
    let timer = null;
    let items = [];
    let active = -1;

    const close = () => {
      box.classList.remove('open');
      box.hidden = true;
      box.innerHTML = '';
      items = [];
      active = -1;
    };

    const draw = () => {
      if (!items.length) return close();
      box.hidden = false;
      box.innerHTML = items.map((item, i) => `
        <a class="ss-item ${i === active ? 'active' : ''}" href="${BM.esc(item.url)}" data-i="${i}">
          <span class="ss-type">${BM.esc(item.type)}</span>
          <span class="ss-title">${BM.esc(item.title)}</span>
          <span class="ss-meta">${BM.esc(item.meta || '')}</span>
        </a>`).join('');
      box.classList.add('open');
    };

    input.addEventListener('input', () => {
      clearTimeout(timer);
      const q = input.value.trim();
      if (q.length < 2) return close();
      timer = setTimeout(async () => {
        try {
          const data = await BM.api(`/bmgla63/api/suggest?q=${encodeURIComponent(q)}`);
          items = data.items || [];
          active = -1;
          draw();
        } catch { close(); }
      }, 160);
    });

    input.addEventListener('keydown', (e) => {
      if (!items.length) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(items.length - 1, active + 1); draw(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(0, active - 1); draw(); }
      else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); location.href = items[active].url; }
      else if (e.key === 'Escape') close();
    });

    box.addEventListener('mousedown', (e) => {
      const link = e.target.closest('[data-i]');
      if (!link) return;
      e.preventDefault();
      location.href = items[Number(link.dataset.i)].url;
    });

    input.addEventListener('blur', () => setTimeout(close, 160));
    document.addEventListener('click', (e) => { if (!form.contains(e.target)) close(); });
    form.addEventListener('submit', close);
  };

  /* ---------- радио: общий поток и мини-плеер ---------- */
  const LS_KEY = 'bm-radio';
  const LS_POS = 'bm-radio-pos';

  BM.media = {
    audio: null,
    radios: [],
    ri: 0,
    playing: false,
    ready: false,
    loading: false,
    subs: [],

    load() {
      try {
        const saved = JSON.parse(localStorage.getItem(LS_KEY) || '{}');
        this.ri = Number(saved.ri) || 0;
      } catch {}
    },
    save() {
      try { localStorage.setItem(LS_KEY, JSON.stringify({ ri: this.ri })); } catch {}
    },

    ensure() {
      if (!this.audio) {
        this.audio = new Audio();
        this.audio.preload = 'none';
        this.audio.volume = 0.8;
        this.audio.addEventListener('playing', () => { this.playing = true; this.emit(); });
        this.audio.addEventListener('pause', () => { this.playing = false; this.emit(); });
        this.audio.addEventListener('error', () => {
          if (!this.audio.dataset.src) return;
          this.playing = false;
          BM.toast('Поток недоступен — выберите другую станцию', 'err');
          this.emit();
        });
      }
      return this.audio;
    },

    subscribe(fn) { this.subs.push(fn); return () => { this.subs = this.subs.filter((f) => f !== fn); }; },
    emit() { const state = this.state(); for (const fn of [...this.subs]) { try { fn(state); } catch {} } },

    state() {
      return {
        playing: this.playing,
        radio: this.radios[this.ri] || null,
        radios: this.radios,
        loading: this.loading
      };
    },

    async init() {
      if (this.ready || this.loading) return;
      this.loading = true;
      this.load();
      this.emit();
      const data = await BM.api('/bmgla63/api/radio').catch(() => ({ stations: [] }));
      this.radios = data.stations || [];
      this.ready = true;
      this.loading = false;
      if (this.ri >= this.radios.length) this.ri = 0;
      this.emit();
      return this.radios;
    },

    /* ВАЖНО: поток запускается синхронно внутри клика — иначе браузер блокирует звук */
    play() {
      const station = this.radios[this.ri];
      if (!station) return;
      const audio = this.ensure();
      if (audio.dataset.src !== station.url) {
        audio.src = station.url;
        audio.dataset.src = station.url;
      }
      this.playing = true;
      this.emit();
      try {
        const started = audio.play();
        if (started && typeof started.catch === 'function') {
          started.catch((err) => {
            this.playing = false;
            this.emit();
            const blocked = err && (err.name === 'NotAllowedError' || err.name === 'AbortError');
            BM.toast(blocked ? 'Нажмите ▶ ещё раз — браузер ждёт касания кнопки' : 'Поток недоступен — попробуйте другую станцию', 'err');
          });
        }
      } catch {
        this.playing = false;
        this.emit();
      }
    },

    pause() {
      if (this.audio) this.audio.pause();
      this.playing = false;
      this.emit();
    },

    toggle() {
      if (this.playing) this.pause();
      else this.play();
    },

    select(index) {
      const next = Number(index) || 0;
      if (next === this.ri) return;
      this.ri = next;
      this.save();
      if (this.playing) this.play();
      else this.emit();
    },

    shift(delta) {
      if (!this.radios.length) return;
      this.ri = (this.ri + delta + this.radios.length) % this.radios.length;
      this.save();
      if (this.playing) this.play();
      else this.emit();
    },

    next() { return this.shift(1); },
    prev() { return this.shift(-1); }
  };

  const ICONS = {
    play: '<path d="M8 5v14l11-7z"/>',
    pause: '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>',
    prev: '<path d="M18 5v14l-9-7 9-7zM6 5h2v14H6z"/>',
    next: '<path d="M6 5v14l9-7-9-7zM16 5h2v14h-2z"/>'
  };

  /* значок плеера: нота + радиоволны */
  const DOCK_ICON = `
    <circle cx="6.2" cy="17.4" r="2.5" fill="currentColor" stroke="none"/>
    <circle cx="12.6" cy="15.6" r="2.5" fill="currentColor" stroke="none"/>
    <path d="M8.7 17.4V7.4l6.4-1.4v9.6"/>
    <path d="M17.6 8.4a4.4 4.4 0 010 6"/>
    <path d="M20.6 5.8a7.6 7.6 0 010 11.2"/>`;

  /* ---------- мини-плеер (hotbar), перетаскивается мышью и пальцем ---------- */
  BM.mountDock = function () {
    if (document.getElementById('bmDock')) return;
    if (location.pathname.startsWith('/bmgla63/play')) return;

    const dock = document.createElement('aside');
    dock.className = 'dock';
    dock.id = 'bmDock';
    dock.innerHTML = `
      <button class="dock-toggle" id="dockToggle" aria-expanded="false" aria-label="Радио: включить и перетащить">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">${DOCK_ICON}</svg>
        <span class="dock-eq" aria-hidden="true"><i></i><i></i><i></i></span>
      </button>
      <div class="dock-panel" id="dockPanel">
        <div class="dock-head">
          <span class="live-dot"></span> Радио онлайн
        </div>
        <div class="dock-now">
          <div class="dock-title" id="dockTitle">Загрузка…</div>
          <div class="dock-sub" id="dockSub">Станции станции</div>
        </div>
        <div class="dock-controls">
          <button class="dock-btn" data-act="prev" aria-label="Предыдущая станция"><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">${ICONS.prev}</svg></button>
          <button class="dock-btn dock-play" data-act="play" id="dockPlay" aria-label="Включить радио"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">${ICONS.play}</svg></button>
          <button class="dock-btn" data-act="next" aria-label="Следующая станция"><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">${ICONS.next}</svg></button>
        </div>
        <select class="dock-select" id="dockSelect" aria-label="Выбор радиостанции"></select>
        <div class="dock-note" id="dockNote">Потяните за круглую кнопку, чтобы передвинуть плеер.</div>
      </div>`;
    document.body.appendChild(dock);

    const toggle = dock.querySelector('#dockToggle');
    const title = dock.querySelector('#dockTitle');
    const sub = dock.querySelector('#dockSub');
    const select = dock.querySelector('#dockSelect');
    const playBtn = dock.querySelector('#dockPlay');

    const setOpen = (open) => {
      dock.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', String(open));
      if (open) BM.media.init();
    };
    toggle.addEventListener('click', () => setOpen(!dock.classList.contains('open')));
    dock.querySelectorAll('[data-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.act;
        if (act === 'play') { BM.media.init(); BM.media.toggle(); }
        if (act === 'next') BM.media.next();
        if (act === 'prev') BM.media.prev();
      });
    });
    select.addEventListener('change', () => BM.media.select(Number(select.value)));

    const render = (state) => {
      dock.classList.toggle('playing', !!state.playing);
      playBtn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">${state.playing ? ICONS.pause : ICONS.play}</svg>`;
      playBtn.setAttribute('aria-label', state.playing ? 'Выключить радио' : 'Включить радио');
      const station = state.radio;
      title.textContent = station ? station.name : (state.loading ? 'Загрузка…' : 'Нет станций');
      sub.textContent = station ? `${station.genre} · ${state.playing ? 'в эфире' : 'на паузе'}` : 'Радио онлайн';
      if (select.options.length !== state.radios.length) {
        select.innerHTML = state.radios.map((s, i) => `<option value="${i}">${BM.esc(s.name)}</option>`).join('');
      }
      select.value = String(BM.media.ri);
      dock.querySelector('#dockNote').textContent = state.playing ? 'Поток идёт. Потяните кнопку, чтобы передвинуть плеер.' : 'Потяните за круглую кнопку, чтобы передвинуть плеер.';
    };
    BM.media.subscribe(render);
    render(BM.media.state());
    BM.media.init();

    /* ---- перетаскивание ---- */
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    const placeDock = (x, y) => {
      const width = dock.offsetWidth || 52;
      const height = dock.offsetHeight || 52;
      const left = clamp(x, 8, Math.max(8, window.innerWidth - width - 8));
      const top = clamp(y, 8, Math.max(8, window.innerHeight - height - 8));
      dock.style.left = `${left}px`;
      dock.style.top = `${top}px`;
      dock.style.transform = 'none';
      dock.classList.add('dragged');
      return { x: left, y: top };
    };

    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(LS_POS) || 'null'); } catch {}
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) placeDock(saved.x, saved.y);

    let drag = null;
    let moved = false;
    toggle.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button > 0) return;
      const rect = dock.getBoundingClientRect();
      drag = { startX: e.clientX, startY: e.clientY, x: rect.left, y: rect.top };
      moved = false;
      try { toggle.setPointerCapture(e.pointerId); } catch {}
    });
    toggle.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 5) return;
      moved = true;
      e.preventDefault();
      placeDock(drag.x + dx, drag.y + dy);
    });
    const endDrag = () => {
      if (!drag) return;
      drag = null;
      if (!moved) return;
      try {
        localStorage.setItem(LS_POS, JSON.stringify({
          x: parseFloat(dock.style.left) || 0,
          y: parseFloat(dock.style.top) || 0
        }));
      } catch {}
    };
    toggle.addEventListener('pointerup', endDrag);
    toggle.addEventListener('pointercancel', endDrag);
    toggle.addEventListener('click', (e) => {
      if (moved) { moved = false; e.preventDefault(); e.stopPropagation(); }
    }, true);

    window.addEventListener('resize', () => {
      if (!dock.classList.contains('dragged')) return;
      placeDock(parseFloat(dock.style.left) || 0, parseFloat(dock.style.top) || 0);
    });
  };

  BM.param = (name) => new URLSearchParams(location.search).get(name);

  BM.qs = (sel, root = document) => root.querySelector(sel);

  BM.ready = (async () => {
    await BM.loadState();
    BM.mountHeader();
    BM.mountFooter();
    BM.applyTexts();
    BM.mountDock();
    BM.reveal();
    return BM.state;
  })();

  window.BM = BM;
})();
