/* Личный кабинет */
(async function () {
  const state = await BM.ready;

  /* На GitHub Pages кабинета нет — вместо редиректа на форму входа показываем пояснение. */
  if (BM.static) {
    const main = document.querySelector('main');
    if (main) {
      main.innerHTML = `
        <div class="container section">
          <h1 style="margin-bottom:8px">Личный кабинет в разработке</h1>
          <p class="muted" style="max-width:640px">Избранное, история запусков, смена пароля и почты, загрузка аватара — всё это появится в ближайших обновлениях.</p>
          ${BM.staticNoteHtml(BM.STATIC_NOTE)}
          <div class="flex gap-2 wrap mt-3">
            <a class="btn btn-emerald" href="/bmgla63/library">Библиотека игр</a>
            <a class="btn btn-ghost" href="/bmgla63/news">Новости</a>
          </div>
        </div>`;
    }
    return;
  }

  if (!state.user) {
    location.href = `/bmgla63/login?next=${encodeURIComponent('/bmgla63/account')}`;
    return;
  }
  let user = state.user;
  let library = { favorites: [], favoriteGuides: [], history: [] };

  const head = document.getElementById('accountHead');
  const favGrid = document.getElementById('favoritesGrid');
  const histGrid = document.getElementById('historyGrid');

  function renderHead() {
    head.innerHTML = `
      <div style="position:relative">
        ${BM.avatarHTML({ ...user, avatar: user.avatar }, 'avatar-lg')}
        <label for="avatarQuick" style="position:absolute;right:-4px;bottom:-4px;width:32px;height:32px;border-radius:50%;display:grid;place-items:center;background:#0e1a16;border:1px solid var(--line-strong);cursor:pointer" title="Сменить аватар">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20h4l10-10-4-4L4 16v4z"/></svg>
        </label>
        <input type="file" id="avatarQuick" accept="image/jpeg,image/png,image/webp" style="display:none">
      </div>
      <div>
        <div class="account-name">${BM.esc(user.displayName)}</div>
        <div class="account-since">@${BM.esc(user.username)} · ${BM.esc(user.email)}</div>
        <div class="flex gap-1 center mt-1">
          <span class="badge ${user.isAdmin ? 'warn' : 'on'}">${user.isAdmin ? 'Администратор' : 'Выживший'}</span>
          <span class="dim" style="font-size:12px">на станции с ${BM.fmtDate(user.createdAt)}</span>
        </div>
      </div>
      <div class="account-stats">
        <div class="account-stat"><div class="v" id="favCount">0</div><div class="k">в избранном</div></div>
        <div class="account-stat"><div class="v" id="playedCount">0</div><div class="k">игр запущено</div></div>
        <div class="account-stat"><div class="v">${user.isAdmin ? '★' : '—'}</div><div class="k">доступ к админке</div></div>
      </div>
    `;
    document.getElementById('avatarQuick').addEventListener('change', (e) => uploadAvatar(e.target.files[0]));
    document.getElementById('displayName').value = user.displayName;
    document.getElementById('bio').value = user.bio || '';
  }

  async function uploadAvatar(file) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { BM.toast('Файл больше 2 МБ', 'err'); return; }
    const fd = new FormData();
    fd.append('avatar', file);
    try {
      const data = await BM.api('/bmgla63/api/me/avatar', { method: 'POST', body: fd });
      user.avatar = data.avatar;
      BM.state.user.avatar = data.avatar;
      renderHead();
      BM.mountHeader();
      BM.toast('Аватар обновлён');
    } catch (err) {
      BM.toast(err.message, 'err');
    }
  }

  function renderFavorites() {
    const guides = library.favoriteGuides || [];
    const games = library.favorites || [];
    if (!guides.length && !games.length) {
      favGrid.innerHTML = `<div class="empty-state">Пока ничего не добавлено. Откройте <a class="link-emerald" href="/bmgla63/guides">гайд или ивент</a> и нажмите «В избранное» — или загляните в <a class="link-emerald" href="/bmgla63/library">библиотеку игр</a>.</div>`;
      return;
    }

    const guidesBlock = `
      <div class="fav-block">
        <div class="section-head" style="margin-bottom:14px">
          <div class="section-title-wrap">
            <span class="eyebrow">Гайды и ивенты</span>
            <h3 class="section-title" style="font-size:1.15rem">Сохранённые страницы</h3>
          </div>
        </div>
        ${guides.length ? `<div class="fav-guides">${guides.map((g) => `
          <div class="fav-guide">
            <a href="${BM.esc(g.url)}">
              <span class="news-tag">${g.kind === 'event' ? 'Ивент' : 'Гайд'}</span>
              <b>${BM.esc(g.title)}</b>
              <span class="dim">${BM.esc(g.excerpt || '')}</span>
            </a>
            <button class="fav-btn on" data-guide="${BM.esc(g.slug)}" title="Убрать из избранного" aria-label="Убрать из избранного">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8"><path d="M12 20s-7-4.35-7-9a4 4 0 017-2.65A4 4 0 0119 11c0 4.65-7 9-7 9z"/></svg>
            </button>
          </div>`).join('')}</div>` : '<div class="empty-state">Гайды пока не добавлены — откройте <a class="link-emerald" href="/bmgla63/guides">гайды и ивенты</a>.</div>'}
      </div>`;

    const gamesBlock = games.length ? `
      <div class="fav-block mt-4">
        <div class="section-head" style="margin-bottom:14px">
          <div class="section-title-wrap">
            <span class="eyebrow">Игры</span>
            <h3 class="section-title" style="font-size:1.15rem">Игры в избранном</h3>
          </div>
        </div>
        <div class="cards-panel-grid">${games.map((g) => BM.gameCard(g)).join('')}</div>
      </div>` : '';

    favGrid.innerHTML = guidesBlock + gamesBlock;
    BM.reveal(favGrid);
  }

  favGrid.addEventListener('click', async (e) => {
    const btn = e.target.closest('.fav-btn[data-guide]');
    if (!btn) return;
    e.preventDefault();
    try {
      await BM.api(`/bmgla63/api/guides/${encodeURIComponent(btn.dataset.guide)}/favorite`, { method: 'POST' });
      BM.toast('Гайд убран из избранного');
      loadLibrary();
    } catch (err) {
      BM.toast(err.message, 'err');
    }
  });

  function renderHistory() {
    if (!library.history.length) {
      histGrid.innerHTML = `<div class="empty-state">История пуста — запустите любую игру, и она появится здесь. <a class="link-emerald" href="/bmgla63/library">В библиотеку →</a></div>`;
      return;
    }
    histGrid.innerHTML = library.history.map((g) => `
      <a class="news-card" href="/bmgla63/game/${encodeURIComponent(g.slug)}" style="min-height:0">
        ${g.cover ? `<img class="news-card-img" src="${BM.esc(g.cover)}" alt="" loading="lazy" style="aspect-ratio:16/8">` : ''}
        <div class="news-card-body" style="padding:14px">
          <h3 style="font-size:14px">${BM.esc(g.title)}</h3>
          <div class="meta"><span>${BM.relative(g.playedAt)}</span><span>${BM.esc(g.genre)}</span></div>
        </div>
      </a>`).join('');
    BM.reveal(histGrid);
  }

  async function loadLibrary() {
    try {
      const data = await BM.api('/bmgla63/api/me/library');
      library = {
        favorites: data.favorites || [],
        favoriteGuides: data.favoriteGuides || [],
        history: data.history || []
      };
      document.getElementById('favCount').textContent = library.favoriteGuides.length + library.favorites.length;
      document.getElementById('playedCount').textContent = library.history.length;
      renderFavorites();
      renderHistory();
    } catch (err) {
      BM.toast(err.message, 'err');
    }
  }

  /* ---------- пять готовых аватаров ---------- */
  const presetsBox = document.getElementById('avatarPresets');
  const presets = BM.state?.avatarPresets || [];
  if (presetsBox && presets.length) {
    presetsBox.innerHTML = `
      <div class="field">
        <label>Готовые аватары</label>
        <div class="avatar-presets">
          ${presets.map((preset) => `
            <button type="button" class="avatar-preset ${user.avatar === preset.url ? 'active' : ''}" data-preset="${BM.esc(preset.id)}" title="${BM.esc(preset.label)}">
              <img src="${BM.esc(preset.url)}" alt="${BM.esc(preset.label)}" loading="lazy">
              <span>${BM.esc(preset.label)}</span>
            </button>`).join('')}
        </div>
        <div class="hint">Выберите один из пяти — или загрузите своё изображение ниже.</div>
      </div>`;
    presetsBox.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-preset]');
      if (!btn) return;
      try {
        const data = await BM.api('/bmgla63/api/me/avatar/preset', { method: 'POST', body: { preset: btn.dataset.preset } });
        user.avatar = data.avatar;
        BM.state.user.avatar = data.avatar;
        presetsBox.querySelectorAll('.avatar-preset').forEach((el) => el.classList.toggle('active', el === btn));
        renderHead();
        BM.mountHeader();
        BM.toast('Аватар обновлён');
      } catch (err) {
        BM.toast(err.message, 'err');
      }
    });
  }

  /* вкладки */
  const tabs = document.getElementById('accountTabs');
  tabs.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tab]');
    if (!btn) return;
    tabs.querySelectorAll('.tab').forEach((el) => el.classList.toggle('active', el === btn));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `panel-${btn.dataset.tab}`));
    history.replaceState(null, '', btn.dataset.tab === 'favorites' ? '/bmgla63/account' : `/bmgla63/account#${btn.dataset.tab}`);
  });

  const initial = location.hash.replace('#', '');
  if (initial) {
    const btn = tabs.querySelector(`[data-tab="${initial}"]`);
    if (btn) btn.click();
  }

  /* профиль */
  document.getElementById('profileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('profileError');
    const okBox = document.getElementById('profileOk');
    errBox.classList.remove('show');
    okBox.classList.remove('show');
    try {
      const data = await BM.api('/bmgla63/api/me', {
        method: 'PATCH',
        body: {
          displayName: document.getElementById('displayName').value.trim(),
          bio: document.getElementById('bio').value.trim()
        }
      });
      user = data.user;
      BM.state.user = data.user;
      BM.mountHeader();
      renderHead();
      okBox.textContent = 'Профиль обновлён';
      okBox.classList.add('show');
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.add('show');
    }
  });

  /* пароль */
  document.getElementById('passwordForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('passwordError');
    const okBox = document.getElementById('passwordOk');
    errBox.classList.remove('show');
    okBox.classList.remove('show');
    try {
      await BM.api('/bmgla63/api/me/password', {
        method: 'POST',
        body: {
          current: document.getElementById('currentPassword').value,
          next: document.getElementById('newPassword').value
        }
      });
      okBox.textContent = 'Пароль изменён';
      okBox.classList.add('show');
      e.target.reset();
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.add('show');
    }
  });

  /* ---------- смена почты с подтверждением кодом ---------- */
  const email = {
    current: document.getElementById('currentEmail'),
    form: document.getElementById('emailForm'),
    confirm: document.getElementById('emailConfirmForm'),
    error: document.getElementById('emailError'),
    ok: document.getElementById('emailOk'),
    code: document.getElementById('emailCode'),
    hint: document.getElementById('emailDeliveryHint'),
    resend: document.getElementById('emailResendBtn'),
    cancel: document.getElementById('emailCancelBtn')
  };
  let emailPassword = '';
  let resendTimer = null;
  let emailManualCode = '';

  function emailFlash(errorText, okText) {
    email.error.classList.remove('show');
    email.ok.classList.remove('show');
    if (errorText) { email.error.textContent = errorText; email.error.classList.add('show'); }
    if (okText) { email.ok.textContent = okText; email.ok.classList.add('show'); }
  }

  function startResendCountdown(seconds) {
    clearInterval(resendTimer);
    let left = Math.max(0, Math.round(Number(seconds) || 0));
    const paint = () => {
      email.resend.disabled = left > 0;
      email.resend.textContent = left > 0 ? `Отправить снова (${left} с)` : 'Отправить код снова';
    };
    paint();
    if (left <= 0) return;
    resendTimer = setInterval(() => {
      left -= 1;
      if (left <= 0) { clearInterval(resendTimer); left = 0; }
      paint();
    }, 1000);
  }

  function showPending(pending) {
    if (!pending) {
      email.confirm.style.display = 'none';
      email.code.value = '';
      emailManualCode = '';
      clearInterval(resendTimer);
      email.resend.disabled = true;
      email.resend.textContent = 'Отправить код снова';
      return;
    }
    email.confirm.style.display = 'block';
    email.hint.textContent = emailManualCode
      ? `SMTP не настроен — тестовый режим. Код: ${emailManualCode}. Действует 15 минут.`
      : `Код отправлен на ${pending.newEmail} и действует 15 минут. Не пришёл? Проверьте «Спам» или запросите новый.`;
    startResendCountdown(pending.resendIn);
  }

  async function loadEmailState() {
    try {
      const data = await BM.api('/bmgla63/api/me/email');
      email.current.textContent = data.email || user.email;
      showPending(data.pending);
    } catch (err) {
      email.current.textContent = user.email || '—';
      emailFlash(err.message);
    }
  }

  async function requestEmailCode() {
    const emailValue = document.getElementById('newEmail').value.trim();
    if (!emailValue) { emailFlash('Укажите новую почту'); return; }
    emailPassword = document.getElementById('emailPassword').value || emailPassword;
    if (!emailPassword) { emailFlash('Введите текущий пароль'); return; }
    emailFlash();
    try {
      const data = await BM.api('/bmgla63/api/me/email', {
        method: 'POST',
        body: { email: emailValue, password: emailPassword }
      });
      emailManualCode = data.code || '';
      showPending(data.pending);
      emailFlash(data.warning || '', data.delivery === 'email'
        ? `Код отправлен на ${emailValue}`
        : 'Код сформирован — SMTP не настроен, он показан ниже');
      email.code.focus();
    } catch (err) {
      if (err.status === 429) startResendCountdown(60);
      emailFlash(err.message);
    }
  }

  email.form.addEventListener('submit', async (e) => {
    e.preventDefault();
    await requestEmailCode();
  });

  email.resend.addEventListener('click', async () => {
    if (email.resend.disabled) return;
    await requestEmailCode();
  });

  email.confirm.addEventListener('submit', async (e) => {
    e.preventDefault();
    emailFlash();
    try {
      const data = await BM.api('/bmgla63/api/me/email/confirm', {
        method: 'POST',
        body: { code: email.code.value.trim() }
      });
      user = data.user;
      BM.state.user = data.user;
      renderHead();
      BM.mountHeader();
      email.current.textContent = data.user.email;
      emailManualCode = '';
      showPending(null);
      email.form.reset();
      emailPassword = '';
      emailFlash('', 'Почта обновлена — используйте новый адрес для входа и связи');
    } catch (err) {
      emailFlash(err.message);
    }
  });

  email.cancel.addEventListener('click', async () => {
    try {
      await BM.api('/bmgla63/api/me/email', { method: 'DELETE' });
      emailManualCode = '';
      showPending(null);
      emailFlash('', 'Смена почты отменена');
    } catch (err) {
      emailFlash(err.message);
    }
  });

  loadEmailState();

  document.getElementById('logoutBtnAccount').addEventListener('click', async () => {
    await BM.api('/bmgla63/api/auth/logout', { method: 'POST' });
    location.href = '/';
  });

  renderHead();
  loadLibrary();
})();
