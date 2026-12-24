/* Личный кабинет */
(async function () {
  const state = await BM.ready;
  if (!state.user) {
    location.href = `/login?next=${encodeURIComponent('/account')}`;
    return;
  }
  let user = state.user;
  let library = { favorites: [], history: [] };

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
      const data = await BM.api('/api/me/avatar', { method: 'POST', body: fd });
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
    if (!library.favorites.length) {
      favGrid.innerHTML = `<div class="empty-state">Пока ничего не добавлено. Загляните в <a class="link-emerald" href="/library">библиотеку</a> и нажмите «В избранное».</div>`;
      return;
    }
    favGrid.innerHTML = library.favorites.map((g) => BM.gameCard(g)).join('');
    BM.reveal(favGrid);
  }

  function renderHistory() {
    if (!library.history.length) {
      histGrid.innerHTML = `<div class="empty-state">История пуста — запустите любую игру, и она появится здесь. <a class="link-emerald" href="/library">В библиотеку →</a></div>`;
      return;
    }
    histGrid.innerHTML = library.history.map((g) => `
      <a class="news-card" href="/game/${encodeURIComponent(g.slug)}" style="min-height:0">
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
      const data = await BM.api('/api/me/library');
      library = { favorites: data.favorites || [], history: data.history || [] };
      document.getElementById('favCount').textContent = library.favorites.length;
      document.getElementById('playedCount').textContent = library.history.length;
      renderFavorites();
      renderHistory();
    } catch (err) {
      BM.toast(err.message, 'err');
    }
  }

  /* вкладки */
  const tabs = document.getElementById('accountTabs');
  tabs.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tab]');
    if (!btn) return;
    tabs.querySelectorAll('.tab').forEach((el) => el.classList.toggle('active', el === btn));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `panel-${btn.dataset.tab}`));
    history.replaceState(null, '', btn.dataset.tab === 'favorites' ? '/account' : `/account#${btn.dataset.tab}`);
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
      const data = await BM.api('/api/me', {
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
      await BM.api('/api/me/password', {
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

  document.getElementById('logoutBtnAccount').addEventListener('click', async () => {
    await BM.api('/api/auth/logout', { method: 'POST' });
    location.href = '/';
  });

  renderHead();
  loadLibrary();
})();
