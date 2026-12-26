/* Полноэкранный игровой режим */
(async function () {
  await BM.ready;

  const parts = location.pathname.replace(window.__BM_BASE__ || '/', '/').split('/').filter(Boolean);
  const slug = decodeURIComponent(parts[1] || BM.param('slug') || '');
  const frame = document.getElementById('frame');
  const loading = document.getElementById('loading');
  const titleEl = document.getElementById('playerTitle');
  const subEl = document.getElementById('playerSub');
  const backBtn = document.getElementById('backBtn');
  const gamePageBtn = document.getElementById('gamePageBtn');

  if (!slug) { location.href = '/bmgla63/library'; return; }

  document.title = 'Игра — Белая мгла';

  try {
    const { game } = await BM.api(`/bmgla63/api/games/${encodeURIComponent(slug)}`);
    document.title = `${game.title} — играть`;
    titleEl.textContent = game.title;
    subEl.textContent = `${game.genre} · ${game.author}`;
    backBtn.href = '/bmgla63/library';
    gamePageBtn.href = `/bmgla63/game/${encodeURIComponent(game.slug)}`;

    /* внешняя игра открывается на своём сайте — здесь только переадресация */
    const isExternal = Boolean(game.gameUrl && game.gameUrl.startsWith('http'));
    if (isExternal) {
      subEl.textContent = `${game.genre} · ${game.author} · на сайте игры`;
      loading.innerHTML = `<div class="player-error">
        <h3 style="margin-bottom:10px">Открываем игру на её сайте</h3>
        <p class="muted" style="font-size:13px">Онлайн-режим и рейтинг работают там. Если переход не начался — нажмите кнопку.</p>
        <a class="btn btn-emerald mt-2" href="${BM.esc(game.gameUrl)}">Перейти к игре</a>
      </div>`;
      location.replace(game.gameUrl);
      return;
    }
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-pointer-lock allow-popups allow-modals allow-forms allow-downloads allow-fullscreen');
    frame.setAttribute('allow', 'fullscreen; autoplay; clipboard-write');
    frame.setAttribute('src', game.playUrl);

    /* подсказка по управлению: отдельно для компьютера и телефона */
    const controlsToggle = document.getElementById('controlsToggle');
    const controlsPanel = document.getElementById('controlsPanel');
    const controls = Array.isArray(game.controls) ? game.controls : [];
    if (controls.length) {
      const rows = (device) => controls
        .filter((c) => (c.device || 'pc') === device)
        .map((c) => `<div class="controls-row">
            <div>${String(c.keys).split(' / ').map((k) => `<kbd>${BM.esc(k)}</kbd>`).join(' ')}</div>
            <div class="muted">${BM.esc(c.action)}</div>
          </div>`).join('');
      const pc = rows('pc');
      const touch = rows('mobile');
      controlsPanel.innerHTML = [
        pc ? `<div class="controls-group"><div class="controls-group-title">На компьютере</div><div class="controls-table">${pc}</div></div>` : '',
        touch ? `<div class="controls-group"><div class="controls-group-title">На телефоне и планшете</div><div class="controls-table">${touch}</div></div>` : ''
      ].join('');
      controlsToggle.style.display = '';
      controlsToggle.addEventListener('click', () => {
        const open = controlsPanel.hasAttribute('hidden');
        controlsPanel.toggleAttribute('hidden', !open);
        controlsToggle.setAttribute('aria-expanded', String(open));
      });
    }

    // учёт запуска
    BM.api(`/bmgla63/api/games/${game.slug}/play`, { method: 'POST' }).catch(() => {});

    frame.addEventListener('load', () => {
      loading.classList.add('hide');
      setTimeout(() => loading.remove(), 500);
    });
    setTimeout(() => loading.classList.add('hide'), 4000);

    if (window.matchMedia('(pointer: coarse)').matches) {
      const hint = document.getElementById('mobileHint');
      hint.style.display = 'block';
      setTimeout(() => { hint.style.opacity = '0'; hint.style.transition = 'opacity .6s'; }, 5000);
    }
  } catch (err) {
    loading.innerHTML = `<div class="player-error">
      <h3 style="margin-bottom:10px">Не удалось загрузить игру</h3>
      <p class="muted" style="font-size:13px">${BM.esc(err.message)}</p>
      <a class="btn btn-primary mt-2" href="/bmgla63/library">Вернуться в библиотеку</a>
    </div>`;
    return;
  }

  /* перезапуск */
  document.getElementById('restartBtn').addEventListener('click', () => {
    const src = frame.src;
    frame.src = 'about:blank';
    setTimeout(() => { frame.src = src; }, 120);
  });

  /* полный экран */
  const shell = document.querySelector('.player-shell');
  document.getElementById('fullBtn').addEventListener('click', async () => {
    try {
      if (!document.fullscreenElement) await shell.requestFullscreen();
      else await document.exitFullscreen();
    } catch (err) {
      BM.toast('Полный экран недоступен в этом браузере', 'err');
    }
  });

  /* автоматическое скрытие панели */
  let hideTimer = null;
  const showChrome = () => {
    document.body.classList.remove('chrome-hidden');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      if (!document.querySelector('.player-bar:hover')) document.body.classList.add('chrome-hidden');
    }, 3600);
  };
  ['mousemove', 'pointerdown', 'touchstart', 'keydown'].forEach((evt) =>
    window.addEventListener(evt, showChrome, { passive: true }));
  showChrome();

  /* выход по Esc — к странице игры */
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !document.fullscreenElement) {
      location.href = gamePageBtn.href;
    }
  });

  /* если игра потерялась/пустая */
  window.addEventListener('error', () => {});
})();
