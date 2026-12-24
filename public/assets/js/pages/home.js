/* Главная страница: hero, радио, плейлист топ-100 и блоки из конструктора сайта */
(async function () {
  const state = await BM.ready;
  const site = state?.site || { sections: [], texts: {}, buttons: {} };

  /* ---------- погода в hero ---------- */
  BM.weather(document.getElementById('heroCanvas'));

  /* ---------- статистика ---------- */
  const stats = state?.stats || {};
  const statsEl = document.getElementById('heroStats');
  if (statsEl) {
    statsEl.innerHTML = `
      <div class="hero-stat"><div class="value">${BM.fmtNum(stats.games || 0)}</div><div class="label" data-text="home.stat.games">игр в библиотеке</div></div>
      <div class="hero-stat"><div class="value">${BM.fmtNum((stats.heroes || 5))}</div><div class="label" data-text="home.stat.heroes">героев в пяти поколениях</div></div>
      <div class="hero-stat"><div class="value">${BM.fmtNum(stats.users || 0)}</div><div class="label" data-text="home.stat.users">выживших на станции</div></div>
      <div class="hero-stat"><div class="value">−41 °C</div><div class="label" data-text="home.stat.temp">за бортом</div></div>`;
  }

  /* ---------- кнопки первого экрана (из админки) ---------- */
  const heroActions = document.getElementById('heroActions');
  const heroButtons = BM.buttons('hero');
  if (heroActions) {
    heroActions.innerHTML = heroButtons.length
      ? heroButtons.map((b) => `<span class="hero-btn-slot">${BM.buttonHTML(b)}</span>`).join('')
      : '<a class="btn btn-primary btn-lg" href="/library">Играть бесплатно</a>';
    heroActions.querySelectorAll('.btn').forEach((el) => el.classList.add('btn-lg'));
  }

  /* ---------- данные для блоков ---------- */
  const loadGames = async (query) => {
    try {
      const data = await BM.api(`/api/games?${query}`);
      return data.games || [];
    } catch {
      return [];
    }
  };

  const [popular, featured, freshGuides] = await Promise.all([
    loadGames('sort=popular&limit=8'),
    loadGames('section=featured&limit=3'),
    BM.api('/api/guides').then((d) => d.guides || []).catch(() => [])
  ]);

  let news = [];
  try {
    news = (await BM.api('/api/news?limit=4')).news || [];
  } catch { news = []; }

  let history = [];
  if (state?.user) {
    try {
      history = (await BM.api('/api/me/library')).history || [];
    } catch { history = []; }
  }

  /* ---------- рекомендация в hero ---------- */
  const heroHint = document.getElementById('heroHint');
  const heroBg = document.getElementById('heroBg');
  const recommended = featured[0] || popular[0];
  if (recommended) {
    const primary = heroActions?.querySelector('.btn');
    if (primary && primary.getAttribute('href') === '/library') primary.href = `/game/${encodeURIComponent(recommended.slug)}`;
    if (heroHint) {
      heroHint.innerHTML = `Рекомендуем сегодня: <a class="link-emerald" href="/game/${encodeURIComponent(recommended.slug)}">${BM.esc(recommended.title)}</a> · ${BM.esc(recommended.genre)} · ★ ${recommended.rating || '—'}`;
    }
    if (recommended.cover && heroBg) heroBg.style.backgroundImage = `url('${recommended.cover}')`;
  } else if (heroHint && !BM.text('home.recommend')) {
    heroHint.textContent = 'Библиотека пока пуста — загляните позже.';
  }

  /* ---------- конструктор блоков главной ---------- */
  const grid = (games, opts = {}) => games.length
    ? games.map((g) => BM.gameCard(g, opts)).join('')
    : '<div class="empty-state">Пока нет игр в этой подборке</div>';

  const head = (section) => {
    if (!section.eyebrow && !section.title && !section.subtitle && !section.linkLabel) return '';
    return `
      <div class="section-head">
        <div class="section-title-wrap">
          ${section.eyebrow ? `<span class="eyebrow">${BM.esc(section.eyebrow)}</span>` : ''}
          ${section.title ? `<h2 class="section-title">${BM.esc(section.title)}</h2>` : ''}
          ${section.subtitle ? `<p class="section-sub">${BM.esc(section.subtitle)}</p>` : ''}
        </div>
        ${section.linkLabel && section.linkHref ? `<a class="section-link" href="${BM.esc(section.linkHref)}">${BM.esc(section.linkLabel)}</a>` : ''}
      </div>`;
  };

  /* карточка гайда с кнопкой избранного */
  const guideCard = (guide) => `
    <div class="news-card guide-card reveal">
      <a class="guide-card-link" href="${BM.esc(guide.url)}">
        ${guide.cover ? `<img class="news-card-img" src="${BM.esc(guide.cover)}" alt="" loading="lazy">` : ''}
        <div class="news-card-body">
          <div class="flex gap-1 center">
            <span class="news-tag">${guide.kind === 'event' ? 'Ивент' : 'Гайд'}</span>
            ${guide.difficulty ? `<span class="tag">${BM.esc(guide.difficulty)}</span>` : ''}
          </div>
          <h3>${BM.esc(guide.title)}</h3>
          <p>${BM.esc(guide.excerpt || '')}</p>
          <div class="meta"><span>${BM.fmtDate(guide.publishedAt)}</span><span>Читать →</span></div>
        </div>
      </a>
      <button class="fav-btn ${guide.favorited ? 'on' : ''}" data-guide="${BM.esc(guide.slug)}"
        aria-pressed="${guide.favorited ? 'true' : 'false'}" title="${guide.favorited ? 'Убрать из избранного' : 'В избранное'}">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="${guide.favorited ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8">
          <path d="M12 20s-7-4.35-7-9a4 4 0 017-2.65A4 4 0 0119 11c0 4.65-7 9-7 9z"/>
        </svg>
      </button>
    </div>`;

  const COLLECTION_CHIPS = [
    { label: 'Все игры', href: '/library' },
    { label: 'Популярное', href: '/library?section=popular' },
    { label: 'Быстрые сессии', href: `/library?genre=${encodeURIComponent('Аркады')}` },
    { label: 'Стратегии на вечер', href: `/library?genre=${encodeURIComponent('Стратегии')}` },
    { label: 'Головоломки', href: `/library?genre=${encodeURIComponent('Головоломки')}` },
    { label: 'Мини-игры от Таши', href: `/library?author=${encodeURIComponent('Таша')}` }
  ];

  const renderers = {
    recent: (section) => {
      if (!history.length) return '';
      return `<section class="section-tight home-block reveal" data-block="recent">
        <div class="container">
          <div class="section-head" style="margin-bottom:16px">
            <div class="section-title-wrap">
              ${section.eyebrow ? `<span class="eyebrow">${BM.esc(section.eyebrow)}</span>` : ''}
              <h2 class="section-title" style="font-size:1.35rem">${BM.esc(section.title)}</h2>
            </div>
            ${section.linkLabel && section.linkHref ? `<a class="section-link" href="${BM.esc(section.linkHref)}">${BM.esc(section.linkLabel)}</a>` : ''}
          </div>
          <div class="game-grid" style="grid-template-columns:repeat(auto-fill,minmax(210px,1fr))">${grid(history.slice(0, 5))}</div>
        </div>
      </section>`;
    },

    news: (section) => {
      if (!news.length) return '';
      const [first, ...rest] = news;
      return `<section class="section home-block" data-block="news">
        <div class="container">
          ${head(section)}
          <div class="news-layout">
            <a class="news-feature reveal" href="${first.url}">
              ${first.cover ? `<img src="${BM.esc(first.cover)}" alt="">` : ''}
              <span class="news-tag">${BM.esc(first.tag)}</span>
              <h3>${BM.esc(first.title)}</h3>
              <p>${BM.esc(first.excerpt)}</p>
              <div class="flex gap-2 center mt-2 dim" style="font-size:11.5px">
                <span>${BM.fmtDate(first.publishedAt)}</span><span>·</span><span>${BM.esc(first.author)}</span>
              </div>
            </a>
            <div class="news-side">
              ${rest.map((n) => `
                <a class="news-mini reveal" href="${n.url}">
                  ${n.cover ? `<img class="news-mini-img" src="${BM.esc(n.cover)}" alt="">` : '<div class="news-mini-img"></div>'}
                  <div>
                    <div class="news-mini-title">${BM.esc(n.title)}</div>
                    <div class="news-mini-meta">${BM.esc(n.tag)} · ${BM.fmtDateShort(n.publishedAt)}</div>
                  </div>
                </a>`).join('')}
            </div>
          </div>
        </div>
      </section>`;
    },

    'guides-new': (section) => {
      const items = freshGuides.slice(0, 4);
      return `<section class="section home-block" data-block="guides-new" style="padding-top:0">
        <div class="container">
          ${head(section)}
          <div class="guide-grid">
            ${items.length ? items.map(guideCard).join('') : '<div class="empty-state">Гайды скоро появятся</div>'}
          </div>
        </div>
      </section>`;
    },

    promo: (section) => {
      if (state?.user) return '';
      const t = (key, fallback) => BM.text(key) || fallback;
      return `<section class="section-tight home-block" data-block="promo">
        <div class="container">
          <div class="promo-card reveal">
            <div class="promo-smile" aria-hidden="true">${BM.esc(t('home.promo.smile', '👌'))}</div>
            <div class="promo-copy">
              <h2>${BM.esc(t('home.promo.title', 'Зарегистрируйся на данном сайте'))}</h2>
              <p>${BM.esc(t('home.promo.text', 'Зарегистрируйся на данном сайте, чтобы добавлять в избранное гайды (информацию по ивентам и др.) и игры — они сохранятся в личном кабинете.'))}</p>
            </div>
            <div class="promo-actions">
              <a class="btn btn-primary" href="/register">${BM.esc(t('home.promo.cta', 'Создать аккаунт'))}</a>
              <a class="btn btn-ghost" href="/login">${BM.esc(t('home.promo.cta2', 'Войти'))}</a>
            </div>
          </div>
        </div>
      </section>`;
    },

    chat: (section) => `<section class="section home-block" data-block="chat">
        <div class="container">
          ${head(section)}
          <div class="chat-shell reveal">
            <div class="chat-list" id="chatList"><div class="chat-empty">Загружаем сообщения…</div></div>
            <div id="chatComposer" class="chat-composer">
              ${state?.user
                ? `<form class="chat-form" id="chatForm">
                     <textarea id="chatText" maxlength="600" rows="2" placeholder="${BM.esc(BM.text('home.chat.placeholder') || 'Написать в чат станции…')}"></textarea>
                     <button class="btn btn-primary" type="submit">${BM.esc(BM.text('home.chat.send') || 'Отправить')}</button>
                   </form>`
                : `<div class="chat-guest">
                     <p>${BM.esc(BM.text('home.chat.guest') || 'Писать в чат могут только зарегистрированные выжившие.')}</p>
                     <div class="flex gap-2 wrap">
                       <a class="btn btn-primary btn-sm" href="/login">Войти</a>
                       <a class="btn btn-ghost btn-sm" href="/register">Создать аккаунт</a>
                     </div>
                   </div>`}
            </div>
          </div>
        </div>
      </section>`,

    collections: (section) => `<section class="section-tight home-block" data-block="collections" style="padding-top:0">
        <div class="container">
          ${section.title ? `<div class="chip-row-label">${BM.esc(section.title)}</div>` : ''}
          <div class="chip-row">
            ${COLLECTION_CHIPS.map((chip) => `<a class="chip" href="${chip.href}">${BM.esc(chip.label)}</a>`).join('')}
          </div>
        </div>
      </section>`,

    featured: (section) => `<section class="section home-block" data-block="featured" style="padding-top:0">
        <div class="container">
          ${head(section)}
          <div class="game-grid cols-3">${grid(featured, { big: true })}</div>
        </div>
      </section>`,

    popular: (section) => `<section class="section home-block" data-block="popular">
        <div class="container">
          ${head(section)}
          <div class="game-grid">${grid(popular)}</div>
        </div>
      </section>`
  };

  /* свой блок, добавленный в админке (title / subtitle / body) */
  const customBlock = (section) => `<section class="section home-block" data-block="${BM.esc(section.key)}">
      <div class="container">
        ${head(section)}
        ${section.body ? `<div class="prose-block">${BM.esc(section.body).split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('')}</div>` : ''}
      </div>
    </section>`;

  let blocks = site.sections.filter((s) => s.kind === 'block' && s.visible);
  if (!blocks.length && !site.sections.length) {
    /* страховка для очень старой базы: показываем базовый набор */
    blocks = [
      { key: 'news', eyebrow: 'Станция жива', title: 'Новости дня', subtitle: '', linkHref: '/news', linkLabel: 'Все новости →' },
      { key: 'guides-new', eyebrow: 'Свежие материалы', title: 'Недавно добавленные гайды', subtitle: '', linkHref: '/guides', linkLabel: 'Все гайды →' },
      { key: 'popular', eyebrow: 'Сейчас играют', title: 'Популярные игры', subtitle: '', linkHref: '/library?sort=popular', linkLabel: 'Библиотека игр →' }
    ];
  }

  const container = document.getElementById('homeBlocks');
  if (container) {
    container.innerHTML = blocks.map((section) => {
      const render = renderers[section.key] || customBlock;
      return render(section);
    }).join('');
  }

  BM.reveal();

  /* ---------- избранные гайды на главной ---------- */
  container?.addEventListener('click', async (e) => {
    const btn = e.target.closest('.fav-btn');
    if (!btn) return;
    e.preventDefault();
    if (!state?.user) {
      BM.toast('Избранное доступно после входа — займёт минуту', 'err');
      setTimeout(() => { location.href = `/login?next=${encodeURIComponent(location.pathname)}`; }, 900);
      return;
    }
    try {
      const data = await BM.api(`/api/guides/${encodeURIComponent(btn.dataset.guide)}/favorite`, { method: 'POST' });
      btn.classList.toggle('on', data.favorited);
      btn.setAttribute('aria-pressed', String(data.favorited));
      btn.querySelector('svg').setAttribute('fill', data.favorited ? 'currentColor' : 'none');
      BM.toast(data.favorited ? 'Гайд в избранном' : 'Гайд убран из избранного');
    } catch (err) {
      BM.toast(err.message || 'Не удалось изменить избранное', 'err');
    }
  });

  /* ================= РАДИО (общий плеер) ================= */
  const media = BM.media;
  const playBtn = document.getElementById('radioPlay');
  const playIcon = document.getElementById('radioPlayIcon');
  const stationSelect = document.getElementById('radioSelect');
  const nowEl = document.getElementById('radioNow');
  const stationEl = document.getElementById('radioStation');
  const eq = document.getElementById('radioEq');
  const volume = document.getElementById('radioVolume');

  const PLAY_ICON = '<path d="M8 5v14l11-7z"/>';
  const PAUSE_ICON = '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>';

  let metaTimer = null;

  const updateMeta = async () => {
    const station = media.radios[media.ri];
    if (!station) return;
    stationEl.textContent = `${station.name} · ${station.genre}`;
    if (!media.playing || media.mode !== 'radio') {
      nowEl.textContent = station.description || 'Нажмите ▶, чтобы слушать';
      return;
    }
    nowEl.textContent = 'Слушаем…';
    try {
      const data = await BM.api(`/api/radio/now?station=${station.id}`);
      nowEl.textContent = data.title ? `Сейчас играет: ${data.title}` : (station.description || 'Прямой эфир');
    } catch {
      nowEl.textContent = station.description || 'Прямой эфир';
    }
  };

  const syncRadioUI = () => {
    if (!playBtn) return;
    const radioPlaying = media.playing && media.mode === 'radio';
    playBtn.classList.toggle('playing', radioPlaying);
    eq?.classList.toggle('playing', radioPlaying);
    playIcon.innerHTML = radioPlaying ? PAUSE_ICON : PLAY_ICON;
    playBtn.setAttribute('aria-label', radioPlaying ? 'Пауза' : 'Включить радио');
    if (stationSelect) stationSelect.value = String(media.ri);
    if (!radioPlaying) {
      const station = media.radios[media.ri];
      if (station) stationEl.textContent = `${station.name} · ${station.genre}`;
    }
  };

  playBtn?.addEventListener('click', async () => {
    if (media.playing && media.mode === 'radio') {
      media.pause();
      clearInterval(metaTimer);
      updateMeta();
      return;
    }
    if (media.mode !== 'radio') media.setMode('radio');
    await media.play();
    updateMeta();
    clearInterval(metaTimer);
    metaTimer = setInterval(updateMeta, 30000);
  });

  stationSelect?.addEventListener('change', async () => {
    await media.selectRadio(Number(stationSelect.value));
    updateMeta();
    clearInterval(metaTimer);
    if (media.playing) metaTimer = setInterval(updateMeta, 30000);
  });

  volume?.addEventListener('input', () => { media.ensure().volume = Number(volume.value) / 100; });

  if (playBtn) {
    await media.init();
    if (media.radios.length) {
      stationSelect.innerHTML = media.radios.map((s, i) => `<option value="${i}">${BM.esc(s.name)}</option>`).join('');
      stationSelect.value = String(media.ri);
      updateMeta();
    } else {
      stationSelect.innerHTML = '<option>Станций нет</option>';
    }
    media.subscribe(syncRadioUI);
    syncRadioUI();
  }

  /* ================= ПЛЕЙЛИСТ ТОП-100 ================= */
  const playlistRoot = document.getElementById('playlistRoot');
  if (playlistRoot) {
    await media.init();
    const today = new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
    playlistRoot.innerHTML = `<section class="section-tight playlist-section" id="playlistBlock">
      <div class="container">
        <div class="section-head">
          <div class="section-title-wrap">
            <span class="eyebrow">Плейлист дня · ${BM.esc(today)}</span>
            <h2 class="section-title">Топ-100 популярных треков в России</h2>
            <p class="section-sub">Включайте трек — он заиграет в мини-плеере справа. Список обновляет администрация станции.</p>
          </div>
          <button class="btn btn-ghost btn-sm" id="playlistShuffle">Слушать подряд</button>
        </div>
        <div class="playlist" id="playlistList"></div>
      </div>
    </section>`;

    const list = playlistRoot.querySelector('#playlistList');
    const drawList = () => {
      list.innerHTML = media.tracks.map((t, i) => `
        <button class="track ${media.mode === 'music' && media.ti === i ? 'active' : ''} ${media.playing && media.mode === 'music' && media.ti === i ? 'playing' : ''}" data-i="${i}">
          <span class="track-num">${t.index || i + 1}</span>
          <span class="track-name"><b>${BM.esc(t.artist)}</b> — ${BM.esc(t.title)}</span>
          <span class="track-flag">${t.audioUrl ? '▶' : '↗'}</span>
        </button>`).join('');
      if (media.mode === 'music' && media.ti >= 0) {
        list.querySelector(`[data-i="${media.ti}"]`)?.scrollIntoView({ block: 'nearest' });
      }
    };
    drawList();
    media.subscribe(drawList);

    list.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-i]');
      if (!btn) return;
      if (media.playing && media.mode === 'music' && media.ti === Number(btn.dataset.i)) media.pause();
      else media.selectTrack(Number(btn.dataset.i));
    });

    playlistRoot.querySelector('#playlistShuffle').addEventListener('click', () => {
      media.setMode('music');
      media.selectTrack(0);
    });
  }

  /* ================= ЧАТ ================= */
  const chatList = document.getElementById('chatList');
  if (chatList) {
    const esc = BM.esc;
    const topic = BM.text('home.chat.empty') || 'Пока тихо. Напишите первое сообщение — и станция ответит.';
    let lastCount = 0;

    const time = (iso) => new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    const roleTag = (user) => {
      if (user.isAdmin) return '<span class="chat-role admin">Админ</span>';
      if (user.isModerator) return '<span class="chat-role mod">Модератор</span>';
      return '';
    };

    const draw = (messages) => {
      if (!messages.length) {
        chatList.innerHTML = `<div class="chat-empty">${esc(topic)}</div>`;
        return;
      }
      const nearBottom = chatList.scrollHeight - chatList.scrollTop - chatList.clientHeight < 90;
      chatList.innerHTML = messages.map((m) => `
        <div class="chat-msg ${state?.user && m.user.id === state.user.id ? 'mine' : ''}">
          <span class="chat-ava">
            ${m.user.avatar ? `<img src="${esc(m.user.avatar)}" alt="">` : esc((m.user.displayName || '?').slice(0, 1).toUpperCase())}
          </span>
          <div class="chat-bubble">
            <div class="chat-head">
              <b>${esc(m.user.displayName)}</b>
              ${roleTag(m.user)}
              <time>${time(m.createdAt)}</time>
            </div>
            <div class="chat-text">${esc(m.text).replace(/\n/g, '<br>')}</div>
          </div>
        </div>`).join('');
      if (nearBottom || messages.length !== lastCount) chatList.scrollTop = chatList.scrollHeight;
      lastCount = messages.length;
    };

    const load = async () => {
      try {
        const data = await BM.api('/api/chat');
        draw(data.messages || []);
      } catch {
        if (!lastCount) chatList.innerHTML = '<div class="chat-empty">Чат временно недоступен</div>';
      }
    };

    await load();
    setInterval(() => { if (!document.hidden) load(); }, 8000);

    const form = document.getElementById('chatForm');
    const textarea = document.getElementById('chatText');
    if (form && textarea) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const text = textarea.value.trim();
        if (!text) return;
        const button = form.querySelector('button[type="submit"]');
        button.disabled = true;
        try {
          await BM.api('/api/chat', { method: 'POST', body: { text } });
          textarea.value = '';
          await load();
          chatList.scrollTop = chatList.scrollHeight;
          BM.toast('Сообщение отправлено');
        } catch (err) {
          BM.toast(err.message || 'Сообщение не отправлено', 'err');
        } finally {
          button.disabled = false;
          textarea.focus();
        }
      });
      textarea.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          form.requestSubmit();
        }
      });
    }
  }
})();
