/* Страница игры */
(async function () {
  const state = await BM.ready;
  const slug = decodeURIComponent(location.pathname.replace(window.__BM_BASE__ || '/', '/').split('/').filter(Boolean)[1] || '');

  const root = document.getElementById('gameRoot');
  if (!slug) { location.href = '/bmgla63/library'; return; }

  let game = null;

  function renderStars(value) {
    const starsEl = document.getElementById('ratingStars');
    if (!starsEl) return;
    starsEl.innerHTML = [1, 2, 3, 4, 5].map((v) =>
      `<button class="star ${v <= value ? 'on' : ''}" data-value="${v}" aria-label="${v} из 5">★</button>`
    ).join('');
  }

  async function rate(value) {
    if (!game) return;
    if (!state.user) { location.href = `/bmgla63/login?next=${encodeURIComponent(location.pathname)}`; return; }
    try {
      const data = await BM.api(`/bmgla63/api/games/${game.slug}/rate`, { method: 'POST', body: { value } });
      renderStars(data.myRating);
      document.getElementById('ratingValue').textContent = data.rating ? `★ ${data.rating}` : '—';
      document.getElementById('ratingHint').textContent = `Ваша оценка: ${data.myRating} · всего оценок: ${data.ratingCount}`;
      BM.toast('Спасибо за оценку!');
    } catch (err) {
      BM.toast(err.message, 'err');
    }
  }

  try {
    const data = await BM.api(`/bmgla63/api/games/${encodeURIComponent(slug)}`);
    game = data.game;
    document.title = `${game.title} — Белая мгла`;
    document.getElementById('crumbTitle').textContent = game.title;

    const bg = document.getElementById('heroBg');
    if (game.cover) bg.style.backgroundImage = `url('${game.cover}')`;

    document.getElementById('coverBox').innerHTML = game.cover
      ? `<img src="${BM.esc(game.cover)}" alt="${BM.esc(game.title)}">`
      : '<div class="cover-empty" style="position:relative;height:100%">' + BM.esc(BM.initials(game.title)) + '</div>';

    /* заголовок и теги */
    root.querySelector('.game-main > div').insertAdjacentHTML('afterbegin', `
      <h1 class="game-title-lg">${BM.esc(game.title)}</h1>
      <div class="flex wrap center gap-2 mb-2">
        <span class="genre-chip">${BM.esc(game.genre)}</span>
        ${game.featured ? '<span class="badge on">Выбор редакции</span>' : ''}
        <span class="dim" style="font-size:12px">${BM.esc(game.author)} · добавлена ${BM.fmtDate(game.createdAt)}</span>
      </div>
      <div class="game-tags">${(game.tags || []).map((t) => `<span class="tag">${BM.esc(t)}</span>`).join('')}</div>
    `);

    /* описание */
    document.getElementById('gameDescription').innerHTML = String(game.description || '')
      .split(/\n{2,}/).map((p) => `<p>${BM.esc(p).replace(/\n/g, '<br>')}</p>`).join('');

    /* действия */
    /* внешняя игра (мини-игры Таши) открывается на своём сайте в новой вкладке */
    const isExternal = Boolean(game.gameUrl && game.gameUrl.startsWith('http'));
    const playUrl = isExternal ? game.gameUrl : game.playUrl;
    const favButton = BM.static ? '' : `
        <button class="btn btn-ghost btn-lg" id="favBtn">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20s-7-4.4-7-9.3A4.1 4.1 0 0112 8a4.1 4.1 0 017 2.7C19 15.6 12 20 12 20z"/></svg>
          <span id="favLabel">${game.favorited ? 'В избранном' : 'В избранное'}</span>
        </button>`;
    document.getElementById('actionRow').innerHTML = `
      <div class="game-actions">
        ${isExternal
          ? `<a class="btn btn-emerald btn-lg" href="${BM.esc(playUrl)}" target="_blank" rel="noopener noreferrer">
               <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
               ИГРАТЬ
             </a>`
          : `<button class="btn btn-emerald btn-lg" id="playBtn">
               <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
               ИГРАТЬ
             </button>`}
        ${favButton}
      </div>
      ${isExternal ? '<p class="dim mt-2" style="font-size:12.5px">Игра откроется на сайте игры в новой вкладке — там же работают онлайн-режим и общий рейтинг.</p>' : ''}`;

    if (BM.static) {
      document.getElementById('actionRow').insertAdjacentHTML('beforeend', BM.staticNoteHtml(
        'Оценки и избранное — функционал в разработке. Скоро всё сохранится в вашем профиле.'
      ));
    }

    const playBtn = document.getElementById('playBtn');
    if (playBtn) {
      playBtn.addEventListener('click', () => {
        location.href = `/bmgla63/play/${encodeURIComponent(game.slug)}`;
      });
    }

    const favBtn = document.getElementById('favBtn');
    if (favBtn) favBtn.addEventListener('click', async () => {
      if (!state.user) { location.href = `/bmgla63/login?next=${encodeURIComponent(location.pathname)}`; return; }
      try {
        const data = await BM.api(`/bmgla63/api/games/${game.slug}/favorite`, { method: 'POST' });
        document.getElementById('favLabel').textContent = data.favorited ? 'В избранном' : 'В избранное';
        BM.toast(data.favorited ? 'Игра добавлена в избранное' : 'Игра удалена из избранного');
      } catch (err) { BM.toast(err.message, 'err'); }
    });

    /* метаданные */
    document.getElementById('playsValue').textContent = BM.fmtPlays(game.plays);
    document.getElementById('ratingValue').textContent = game.rating ? `★ ${game.rating}` : '—';
    document.getElementById('metaList').innerHTML = [
      ['Жанр', game.genre],
      ['Автор', game.author],
      ['Добавлена', BM.fmtDate(game.createdAt)],
      ['Оценок', String(game.ratingCount)],
      ['Технология', 'HTML5 · Canvas'],
      ['Устройства', 'ПК · планшет · телефон']
    ].map(([k, v]) => `<div class="meta-row"><span class="k">${BM.esc(k)}</span><span class="v">${BM.esc(v)}</span></div>`).join('');

    /* оценки */
    renderStars(game.myRating || 0);
    if (BM.static) {
      document.getElementById('ratingHint').textContent = 'Оценки — функционал в разработке';
      document.getElementById('ratingStars').classList.add('is-disabled');
      document.getElementById('ratingStars').setAttribute('aria-disabled', 'true');
    } else {
      document.getElementById('ratingHint').textContent = state.user
        ? (game.myRating ? `Ваша оценка: ${game.myRating} из 5` : 'Поставьте оценку — это поможет другим')
        : 'Войдите, чтобы оценить игру';
      document.getElementById('ratingStars').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-value]');
        if (btn) rate(Number(btn.dataset.value));
      });
    }

    /* управление */
    if (game.controls && game.controls.length) {
      document.getElementById('controlsTable').innerHTML = game.controls
        .map((c) => `<div class="controls-row"><div>${String(c.keys).split(' / ').map((k) => `<kbd>${BM.esc(k)}</kbd>`).join(' ')}</div><div class="muted">${BM.esc(c.action)}</div></div>`)
        .join('');
    } else {
      document.getElementById('controlsSection').style.display = 'none';
    }

    /* скриншоты и живое превью */
    const shots = document.getElementById('screenshots');
    if (game.screenshots && game.screenshots.length) {
      shots.innerHTML = `<div class="screenshots">${game.screenshots.map((s) => `<div class="screenshot"><img src="${BM.esc(s)}" alt="Скриншот ${BM.esc(game.title)}" loading="lazy"></div>`).join('')}</div>`;
    } else if (isExternal) {
      shots.innerHTML = '<div class="notice emerald">Игра открывается на отдельном сайте — нажмите «ИГРАТЬ» выше. Внутри нашего сайта она не запускается.</div>';
    } else {
      const canInline = game.gameUrl && game.gameUrl.startsWith('/bmgla63/play/');
      shots.innerHTML = canInline
        ? `<div class="live-preview" id="previewBox">
             <span class="preview-badge">Живое превью · игра запущена</span>
             <iframe src="${game.playUrl}" sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-popups" title="Превью игры" loading="lazy"></iframe>
           </div>
           <p class="dim mt-2" style="font-size:12px">Превью работает прямо на странице. Для полного экрана нажмите «ИГРАТЬ».</p>`
        : `<div class="notice emerald">Скриншоты для этой игры пока не добавлены — администратор может загрузить их в панели управления.</div>`;
    }

    const previewToggle = document.getElementById('togglePreview');
    previewToggle.addEventListener('click', () => {
      const box = document.getElementById('previewBox');
      if (box) {
        box.remove();
        shots.innerHTML = '<div class="notice emerald">Превью остановлено — нажмите «ИГРАТЬ», чтобы открыть игру на весь экран.</div>';
        previewToggle.textContent = 'Вернуть превью';
      } else {
        shots.innerHTML = `<div class="live-preview" id="previewBox"><span class="preview-badge">Живое превью</span><iframe src="${game.playUrl}" sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-popups"></iframe></div>`;
        previewToggle.textContent = 'Остановить превью';
      }
    });

    /* похожие */
    const similar = data.similar || [];
    const similarCard = document.getElementById('similarCard');
    if (!similar.length) similarCard.style.display = 'none';
    document.getElementById('similarList').innerHTML = similar.map((g) => `
      <a class="news-mini" href="/bmgla63/game/${encodeURIComponent(g.slug)}" style="padding:8px">
        ${g.cover ? `<img class="news-mini-img" style="width:72px;height:52px" src="${BM.esc(g.cover)}" alt="">` : '<div class="news-mini-img" style="width:72px;height:52px"></div>'}
        <div>
          <div class="news-mini-title" style="font-size:12.5px">${BM.esc(g.title)}</div>
          <div class="news-mini-meta">${BM.esc(g.genre)} · ★ ${g.rating || '—'}</div>
        </div>
      </a>`).join('');

    BM.reveal();
  } catch (err) {
    root.innerHTML = `<div class="container" style="padding:80px 0">
      <div class="empty-state">
        <h2 style="margin-bottom:10px">Игра не найдена</h2>
        <p class="muted">Возможно, она снята с публикации или адрес изменился.</p>
        <a class="btn btn-primary mt-2" href="/bmgla63/library">В библиотеку</a>
      </div>
    </div>`;
    console.warn(err);
  }
})();
