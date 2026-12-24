/* Главная страница */
(async function () {
  const state = await BM.ready;

  /* ---------- погода в hero ---------- */
  BM.weather(document.getElementById('heroCanvas'));

  /* ---------- статистика ---------- */
  const stats = state?.stats || {};
  const statsEl = document.getElementById('heroStats');
  if (statsEl) {
    statsEl.innerHTML = `
      <div class="hero-stat"><div class="value">${BM.fmtNum(stats.games || 0)}</div><div class="label">игр в библиотеке</div></div>
      <div class="hero-stat"><div class="value">${BM.fmtPlays(stats.plays || 0)}</div><div class="label">запусков игр</div></div>
      <div class="hero-stat"><div class="value">${BM.fmtNum(stats.users || 0)}</div><div class="label">выживших на станции</div></div>
      <div class="hero-stat"><div class="value">−41 °C</div><div class="label">средняя температура</div></div>`;
  }

  /* ---------- игры ---------- */
  const grid = (id, games, opts = {}) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (!games.length) {
      el.innerHTML = '<div class="empty-state">Пока нет игр в этой подборке</div>';
      return;
    }
    el.innerHTML = games.map((g) => BM.gameCard(g, opts)).join('');
  };

  const loadGames = async (query) => {
    try {
      const data = await BM.api(`/api/games?${query}`);
      return data.games || [];
    } catch (err) {
      return [];
    }
  };

  const [popular, fresh, featured, tasha] = await Promise.all([
    loadGames('sort=popular&limit=8'),
    loadGames('sort=new&limit=4'),
    loadGames('section=featured&limit=3'),
    loadGames('author=' + encodeURIComponent('Таша') + '&limit=2')
  ]);

  grid('popularGrid', popular, {});
  grid('newGrid', fresh, {});
  grid('featuredGrid', featured, { big: true });
  grid('tashaMini', tasha, {});

  /* ---------- рекомендация в hero ---------- */
  const hero = document.getElementById('heroPlay');
  const heroHint = document.getElementById('heroHint');
  const heroBg = document.getElementById('heroBg');
  const recommended = featured[0] || popular[0];
  if (recommended) {
    hero.href = `/game/${recommended.slug}`;
    heroHint.innerHTML = `Рекомендуем сегодня: <a class="link-emerald" href="/game/${encodeURIComponent(recommended.slug)}">${BM.esc(recommended.title)}</a> · ${BM.esc(recommended.genre)} · ★ ${recommended.rating || '—'}`;
    if (recommended.cover) heroBg.style.backgroundImage = `url('${recommended.cover}')`;
  } else {
    heroHint.textContent = 'Библиотека пока пуста — загляните позже.';
  }

  /* ---------- недавно играли ---------- */
  if (state?.user) {
    try {
      const library = await BM.api('/api/me/library');
      if (library.history?.length) {
        const section = document.getElementById('recentSection');
        const grid = document.getElementById('recentGrid');
        section.style.display = 'block';
        grid.innerHTML = library.history.slice(0, 5).map((g) => BM.gameCard(g)).join('');
      }
    } catch {}
  }

  /* ---------- новости ---------- */
  try {
    const { news } = await BM.api('/api/news?limit=4');
    const feature = document.getElementById('newsFeature');
    const side = document.getElementById('newsSide');
    if (!news.length) {
      feature.innerHTML = '<div class="empty-state">Новостей пока нет</div>';
      side.innerHTML = '';
    } else {
      const [first, ...rest] = news;
      feature.innerHTML = `
        <a class="news-feature reveal" href="${first.url}">
          ${first.cover ? `<img src="${BM.esc(first.cover)}" alt="">` : ''}
          <span class="news-tag">${BM.esc(first.tag)}</span>
          <h3>${BM.esc(first.title)}</h3>
          <p>${BM.esc(first.excerpt)}</p>
          <div class="flex gap-2 center mt-2 dim" style="font-size:11.5px">
            <span>${BM.fmtDate(first.publishedAt)}</span><span>·</span><span>${BM.esc(first.author)}</span>
          </div>
        </a>`;
      side.innerHTML = rest.map((n) => `
        <a class="news-mini reveal" href="${n.url}">
          ${n.cover ? `<img class="news-mini-img" src="${BM.esc(n.cover)}" alt="">` : '<div class="news-mini-img"></div>'}
          <div>
            <div class="news-mini-title">${BM.esc(n.title)}</div>
            <div class="news-mini-meta">${BM.esc(n.tag)} · ${BM.fmtDateShort(n.publishedAt)}</div>
          </div>
        </a>`).join('');
    }
  } catch (err) {
    console.warn(err);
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
    } catch (err) {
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
  } catch (err) {
    select.innerHTML = '<option>Радио недоступно</option>';
  }
})();
