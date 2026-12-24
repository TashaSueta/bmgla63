/* Главная страница: hero, радио и блоки из конструктора сайта */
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
      <div class="hero-stat"><div class="value">${BM.fmtPlays(stats.plays || 0)}</div><div class="label" data-text="home.stat.plays">запусков игр</div></div>
      <div class="hero-stat"><div class="value">${BM.fmtNum(stats.users || 0)}</div><div class="label" data-text="home.stat.users">выживших на станции</div></div>
      <div class="hero-stat"><div class="value">−41 °C</div><div class="label" data-text="home.stat.temp">средняя температура</div></div>`;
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

  const [popular, fresh, featured] = await Promise.all([
    loadGames('sort=popular&limit=8'),
    loadGames('sort=new&limit=4'),
    loadGames('section=featured&limit=3')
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

  const COLLECTION_CHIPS = [
    { label: 'Все игры', href: '/library' },
    { label: 'Выбор редакции', href: '/library?section=featured' },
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
    popular: (section) => `<section class="section home-block" data-block="popular">
        <div class="container">
          ${head(section)}
          <div class="game-grid">${grid(popular)}</div>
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
    new: (section) => `<section class="section home-block" data-block="new" style="padding-top:0">
        <div class="container">
          ${head(section)}
          <div class="game-grid">${grid(fresh)}</div>
        </div>
      </section>`,
    featured: (section) => `<section class="section home-block" data-block="featured" style="padding-top:0">
        <div class="container">
          ${head(section)}
          <div class="game-grid cols-3">${grid(featured, { big: true })}</div>
        </div>
      </section>`,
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
    }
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
      { key: 'popular', eyebrow: 'Сейчас играют', title: 'Популярные игры', subtitle: '', linkHref: '/library?sort=popular', linkLabel: 'Библиотека игр →' },
      { key: 'new', eyebrow: 'Новинки библиотеки', title: 'Недавно добавленные', subtitle: '', linkHref: '/library?sort=new', linkLabel: 'Все новинки →' },
      { key: 'news', eyebrow: 'Станция жива', title: 'Новости дня', subtitle: '', linkHref: '/news', linkLabel: 'Все новости →' }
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

  /* ================= РАДИО ================= */
  const audio = new Audio();
  audio.preload = 'none';
  audio.volume = 0.65;

  let stations = [];
  let current = 0;
  let metaTimer = null;
  let isPlaying = false;

  const playBtn = document.getElementById('radioPlay');
  const playIcon = document.getElementById('radioPlayIcon');
  const select = document.getElementById('radioSelect');
  const nowEl = document.getElementById('radioNow');
  const stationEl = document.getElementById('radioStation');
  const eq = document.getElementById('radioEq');
  const volume = document.getElementById('radioVolume');

  const PLAY_ICON = '<path d="M8 5v14l11-7z"/>';
  const PAUSE_ICON = '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>';

  const setPlayingUI = (playing) => {
    isPlaying = playing;
    playBtn.classList.toggle('playing', playing);
    eq.classList.toggle('playing', playing);
    playIcon.innerHTML = playing ? PAUSE_ICON : PLAY_ICON;
    playBtn.setAttribute('aria-label', playing ? 'Пауза' : 'Включить радио');
  };

  const updateMeta = async () => {
    const station = stations[current];
    if (!station) return;
    stationEl.textContent = `${station.name} · ${station.genre}`;
    if (!isPlaying) {
      nowEl.textContent = station.description || 'Нажмите ▶, чтобы слушать';
      return;
    }
    nowEl.textContent = 'Слушаем…';
    try {
      const data = await BM.api(`/api/radio/now?station=${station.id}`);
      if (data.title) nowEl.textContent = `Сейчас играет: ${data.title}`;
      else nowEl.textContent = station.description || 'Прямой эфир';
    } catch {
      nowEl.textContent = station.description || 'Прямой эфир';
    }
  };

  const startMetaTimer = () => {
    clearInterval(metaTimer);
    metaTimer = setInterval(updateMeta, 30000);
  };

  const play = async () => {
    const station = stations[current];
    if (!station) return;
    if (!audio.src || audio.dataset.station !== String(station.id)) {
      audio.src = station.url;
      audio.dataset.station = String(station.id);
    }
    nowEl.textContent = 'Подключаемся к потоку…';
    try {
      await audio.play();
      setPlayingUI(true);
      updateMeta();
      startMetaTimer();
    } catch {
      setPlayingUI(false);
      nowEl.textContent = 'Поток недоступен — выберите другую станцию';
      BM.toast('Не удалось включить поток. Возможно, он недоступен в вашей сети.', 'err');
    }
  };

  const pause = () => {
    audio.pause();
    setPlayingUI(false);
    clearInterval(metaTimer);
    updateMeta();
  };

  playBtn?.addEventListener('click', () => (isPlaying ? pause() : play()));
  audio.addEventListener('error', () => {
    setPlayingUI(false);
    nowEl.textContent = 'Ошибка потока — попробуйте другую станцию';
  });
  volume?.addEventListener('input', () => { audio.volume = Number(volume.value) / 100; });

  try {
    const data = await BM.api('/api/radio');
    stations = data.stations || [];
    if (stations.length) {
      select.innerHTML = stations.map((s, i) => `<option value="${i}">${BM.esc(s.name)}</option>`).join('');
      select.value = '0';
      updateMeta();
      select.addEventListener('change', () => {
        current = Number(select.value);
        audio.dataset.station = '';
        if (isPlaying) play();
        else updateMeta();
      });
    } else {
      select.innerHTML = '<option>Станций нет</option>';
    }
  } catch {
    select.innerHTML = '<option>Радио недоступно</option>';
  }
})();
