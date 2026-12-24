/* Административная панель владельца */
(async function () {
  const state = await BM.ready;
  if (!state.user) { location.href = '/bmgla63/login?next=%2Fadmin'; return; }
  if (!state.user.isStaff) {
    document.getElementById('forbidden').style.display = 'block';
    document.getElementById('adminRoot').querySelector('.admin-layout').style.display = 'none';
    return;
  }
  const isOwner = !!state.user.isAdmin;

  const layout = document.getElementById('adminLayout');
  layout.style.display = 'grid';
  const view = document.getElementById('adminView');
  const overlay = document.getElementById('editorOverlay');
  const editor = document.getElementById('editor');
  const nav = document.getElementById('adminNav');
  const GENRES = state.genres || [];
  const OWNER_ONLY = ['site', 'games', 'news', 'guides', 'heroes', 'team', 'radio', 'contacts', 'mail'];
  if (!isOwner) {
    nav.querySelectorAll('[data-section]').forEach((btn) => {
      if (OWNER_ONLY.includes(btn.dataset.section)) btn.remove();
    });
  }

  const esc = BM.esc;
  const api = BM.api;
  const cache = { games: [], news: [], guides: [], heroes: [], team: [], radio: [], messages: [], users: [], chat: [], faq: [], mail: [] };
  let section = 'overview';

  /* ================= утилиты ================= */
  const fmtDateTime = (iso) => {
    if (!iso) return '—';
    return new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };
  const toInputDateTime = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  const thumb = (src, w = 54, h = 34) => src
    ? `<img src="${esc(src)}" style="width:${w}px;height:${h}px;border-radius:6px;object-fit:cover;background:#131a17" alt="">`
    : `<div style="width:${w}px;height:${h}px;border-radius:6px;background:linear-gradient(135deg,#13201c,#0b1210);border:1px solid var(--line)"></div>`;

  async function uploadImage(file, target) {
    const fd = new FormData();
    fd.append('image', file);
    fd.append('target', target);
    const data = await api('/bmgla63/api/admin/image', { method: 'POST', body: fd });
    return data.url;
  }

  /* ================= конструктор форм ================= */
  function fieldHTML(f, values) {
    const value = values[f.name] !== undefined && values[f.name] !== null ? values[f.name] : (f.value ?? '');
    const id = `f-${f.name}`;
    const wrapClass = `field ${f.full ? 'full' : ''}`;
    const label = `<label for="${id}">${esc(f.label)}${f.required ? ' *' : ''}</label>`;
    const hint = f.hint ? `<div class="hint">${esc(f.hint)}</div>` : '';

    if (f.type === 'textarea') {
      return `<div class="${wrapClass}">${label}<textarea class="textarea" id="${id}" name="${f.name}" rows="${f.rows || 4}" placeholder="${esc(f.placeholder || '')}">${esc(value)}</textarea>${hint}</div>`;
    }
    if (f.type === 'select') {
      return `<div class="${wrapClass}">${label}<select class="select" id="${id}" name="${f.name}" style="width:100%">${(f.options || []).map((o) =>
        `<option value="${esc(o.value)}" ${String(o.value) === String(value) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>${hint}</div>`;
    }
    if (f.type === 'checkbox') {
      return `<div class="${wrapClass}"><label class="switch-row"><span class="switch"><input type="checkbox" id="${id}" name="${f.name}" ${value ? 'checked' : ''}><span></span></span>${esc(f.label)}</label>${hint}</div>`;
    }
    if (f.type === 'image') {
      return `<div class="${wrapClass}">${label}
        <div class="flex gap-1 center">
          <img id="prev-${f.name}" src="${value ? esc(value) : ''}" alt="" style="width:96px;height:58px;object-fit:cover;border-radius:8px;border:1px solid var(--line);background:#0f1513;${value ? '' : 'display:none'}">
          <div style="flex:1">
            <input class="input" id="${id}" name="${f.name}" value="${esc(value)}" placeholder="URL или загрузите файл">
            <label class="btn btn-ghost btn-sm mt-1" style="cursor:pointer">
              Загрузить изображение
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" style="display:none" data-image-input="${f.name}" data-target="${f.target || 'news'}">
            </label>
          </div>
        </div>${hint}</div>`;
    }
    if (f.type === 'number') {
      return `<div class="${wrapClass}">${label}<input class="input" id="${id}" name="${f.name}" type="number" value="${esc(value)}" placeholder="${esc(f.placeholder || '')}">${hint}</div>`;
    }
    if (f.type === 'datetime') {
      return `<div class="${wrapClass}">${label}<input class="input" id="${id}" name="${f.name}" type="datetime-local" value="${esc(value)}">${hint}</div>`;
    }
    return `<div class="${wrapClass}">${label}<input class="input" id="${id}" name="${f.name}" type="${f.type || 'text'}" value="${esc(value)}" placeholder="${esc(f.placeholder || '')}" ${f.maxlength ? `maxlength="${f.maxlength}"` : ''}>${hint}</div>`;
  }

  function closeEditor() {
    overlay.classList.remove('open');
    editor.innerHTML = '';
    document.body.style.overflow = '';
  }

  function openEditor({ title, fields = [], values = {}, extraHTML = '', submitText = 'Сохранить', onSubmit, wide = true }) {
    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
    editor.style.width = wide ? 'min(900px, 100%)' : 'min(620px, 100%)';
    editor.innerHTML = `
      <form id="edForm" novalidate>
        <div class="editor-head">
          <h3 style="font-size:1.05rem">${esc(title)}</h3>
          <button type="button" class="btn btn-ghost btn-sm" id="edClose">✕</button>
        </div>
        <div class="editor-body">
          <div class="form-grid">${fields.map((f) => fieldHTML(f, values)).join('')}</div>
          ${extraHTML}
          <div class="form-error" id="edError"></div>
        </div>
        <div class="editor-foot">
          <button type="button" class="btn btn-ghost" id="edCancel">Отмена</button>
          <button type="submit" class="btn btn-emerald" id="edSubmit">${esc(submitText)}</button>
        </div>
      </form>`;

    document.getElementById('edClose').addEventListener('click', closeEditor);
    document.getElementById('edCancel').addEventListener('click', closeEditor);

    // загрузка изображений
    editor.querySelectorAll('[data-image-input]').forEach((input) => {
      input.addEventListener('change', async () => {
        const file = input.files[0];
        if (!file) return;
        const name = input.dataset.imageInput;
        const field = editor.querySelector(`[name="${name}"]`);
        try {
          BM.toast('Загружаем изображение…');
          const url = await uploadImage(file, input.dataset.target);
          field.value = url;
          const prev = document.getElementById(`prev-${name}`);
          if (prev) { prev.src = url; prev.style.display = 'block'; }
          BM.toast('Изображение загружено');
        } catch (err) {
          BM.toast(err.message, 'err');
        }
      });
    });

    const form = document.getElementById('edForm');
    const errorBox = document.getElementById('edError');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errorBox.classList.remove('show');
      const submit = document.getElementById('edSubmit');
      const label = submit.textContent;
      submit.disabled = true;
      submit.textContent = 'Сохраняем…';

      const result = {};
      for (const f of fields) {
        const el = form.querySelector(`[name="${f.name}"]`);
        if (!el) continue;
        if (f.type === 'checkbox') result[f.name] = el.checked;
        else if (f.type === 'number') result[f.name] = el.value === '' ? 0 : Number(el.value);
        else result[f.name] = el.value;
      }
      try {
        await onSubmit(result, form);
        closeEditor();
      } catch (err) {
        errorBox.textContent = err.message;
        errorBox.classList.add('show');
        submit.disabled = false;
        submit.textContent = label;
      }
    });
  }

  /* ================= обзор ================= */
  async function renderOverview() {
    view.innerHTML = '<div class="skeleton" style="height:120px;margin-bottom:16px"></div><div class="skeleton" style="height:280px"></div>';
    const data = await api('/bmgla63/api/admin/overview');
    cache.games = data.recentGames || [];
    updateCounts(data.stats);

    view.innerHTML = `
      <div class="admin-head">
        <div>
          <span class="eyebrow">Панель владельца</span>
          <h1 class="section-title mt-1" style="font-size:1.6rem">Обзор станции</h1>
        </div>
        <div class="flex gap-1 wrap">
          ${isOwner ? '<button class="btn btn-emerald btn-sm" data-action="game-new">+ Добавить игру</button>' : ''}
          ${isOwner ? '<button class="btn btn-ghost btn-sm" data-action="backup">Скачать базу</button>' : ''}
          <a class="btn btn-ghost btn-sm" href="/bmgla63/">Открыть сайт</a>
        </div>
      </div>

      <div class="stat-grid">
        <div class="stat-card"><div class="v">${data.stats.totalGames}</div><div class="k">всего игр</div></div>
        <div class="stat-card"><div class="v">${data.stats.publishedGames}</div><div class="k">опубликовано</div></div>
        <div class="stat-card"><div class="v">${data.stats.draftGames}</div><div class="k">черновиков</div></div>
        <div class="stat-card"><div class="v">${data.stats.users}</div><div class="k">пользователей</div></div>
        <div class="stat-card"><div class="v">${data.stats.unreadMessages}</div><div class="k">новых сообщений</div></div>
      </div>

      <div class="notice emerald mb-3">
        Правки из админ-панели хранятся в базе сайта и <b>не перезаписываются</b> при обновлении кода.
        База живёт внутри Codespace: перед переездом или удалением кодспейса нажмите «Скачать базу».
      </div>

      <div class="flex between center mb-2 wrap gap-2">
        <h2 style="font-size:1.1rem">Последние игры</h2>
        <button class="section-link" data-goto="games">Все игры →</button>
      </div>
      <div class="table-wrap mb-3">
        <table>
          <thead><tr><th>Игра</th><th>Жанр</th><th>Статус</th><th>Запуски</th><th></th></tr></thead>
          <tbody>${data.recentGames.map((g) => `
            <tr>
              <td><div class="table-game">${thumb(g.cover)}<div><div class="t">${esc(g.title)}</div><div class="s">${esc(g.slug)}</div></div></div></td>
              <td>${esc(g.genre)}</td>
              <td><span class="badge ${g.published ? 'on' : 'off'}">${g.published ? 'опубликована' : 'черновик'}</span></td>
              <td>${BM.fmtPlays(g.plays)}</td>
              <td><button class="btn btn-ghost btn-sm" data-action="game-edit" data-id="${g.id}">Изменить</button></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>

      <div class="flex between center mb-2 wrap gap-2">
        <h2 style="font-size:1.1rem">Обращения</h2>
        <button class="section-link" data-goto="messages">Все сообщения →</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>От</th><th>Тема</th><th>Сообщение</th><th>Дата</th></tr></thead>
          <tbody>${(data.recentMessages || []).length ? data.recentMessages.map((m) => `
            <tr>
              <td><div class="t" style="font-weight:700">${esc(m.name)}</div><div class="s" style="font-size:11px;color:var(--dim)">${esc(m.email)}</div></td>
              <td>${esc(m.topic)}</td>
              <td style="max-width:320px"><div style="font-size:12px;color:var(--muted)">${esc(m.message.slice(0, 120))}${m.message.length > 120 ? '…' : ''}</div></td>
              <td class="dim" style="font-size:11.5px">${fmtDateTime(m.created_at)}</td>
            </tr>`).join('') : '<tr><td colspan="4" class="dim">Сообщений пока нет</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  }

  function updateCounts(stats) {
    if (!stats) return;
    const gamesCount = document.getElementById('gamesCount');
    if (gamesCount) gamesCount.textContent = stats.totalGames;
    const unread = document.getElementById('unreadCount');
    if (unread) {
      unread.textContent = stats.unreadMessages;
      unread.style.display = stats.unreadMessages ? 'inline-block' : 'none';
    }
  }

  /* ================= игры ================= */
  async function renderGames() {
    view.innerHTML = '<div class="skeleton" style="height:320px"></div>';
    const data = await api('/bmgla63/api/admin/games');
    cache.games = data.games;

    view.innerHTML = `
      <div class="admin-head">
        <div>
          <span class="eyebrow">Каталог</span>
          <h1 class="section-title mt-1" style="font-size:1.6rem">Управление играми</h1>
          <p class="section-sub mt-1">${data.games.length} игр · порядок отображения задаётся кнопками ↑ ↓</p>
        </div>
        <button class="btn btn-emerald" data-action="game-new">+ Добавить игру</button>
      </div>

      <div class="library-toolbar">
        <input class="input" id="adminGameSearch" placeholder="Поиск по названию…" style="max-width:280px">
        <span class="result-count" id="adminGamesCount"></span>
      </div>

      <div class="table-wrap">
        <table>
          <thead><tr><th>Игра</th><th>Жанр</th><th>Статус</th><th>Метки</th><th>Запуски</th><th>Порядок</th><th>Действия</th></tr></thead>
          <tbody id="gamesTbody"></tbody>
        </table>
      </div>
    `;

    const tbody = document.getElementById('gamesTbody');
    const search = document.getElementById('adminGameSearch');
    const countEl = document.getElementById('adminGamesCount');

    const draw = (query = '') => {
      const list = data.games.filter((g) => g.title.toLowerCase().includes(query.toLowerCase()));
      countEl.textContent = `Показано ${list.length} из ${data.games.length}`;
      tbody.innerHTML = list.map((g) => `
        <tr>
          <td><div class="table-game">${thumb(g.cover)}<div>
            <div class="t">${esc(g.title)}</div>
            <div class="s">/game/${esc(g.slug)}</div>
          </div></div></td>
          <td>${esc(g.genre)}</td>
          <td><span class="badge ${g.published ? 'on' : 'off'}">${g.published ? 'опубликована' : 'черновик'}</span></td>
          <td>
            ${g.featured ? '<span class="badge warn">реком.</span> ' : ''}
            ${g.popular ? '<span class="badge on">популярна</span>' : ''}
            ${!g.featured && !g.popular ? '<span class="dim" style="font-size:11px">—</span>' : ''}
          </td>
          <td>${BM.fmtPlays(g.plays)}</td>
          <td><div class="row-actions">
            <button class="btn btn-ghost btn-sm" data-action="game-up" data-id="${g.id}" title="Выше">↑</button>
            <button class="btn btn-ghost btn-sm" data-action="game-down" data-id="${g.id}" title="Ниже">↓</button>
          </div></td>
          <td><div class="row-actions">
            <button class="btn btn-ghost btn-sm" data-action="game-edit" data-id="${g.id}">Изменить</button>
            <button class="btn btn-ghost btn-sm" data-action="game-publish" data-id="${g.id}">${g.published ? 'Скрыть' : 'Опубликовать'}</button>
            <button class="btn btn-ghost btn-sm" data-action="game-featured" data-id="${g.id}">${g.featured ? 'Снять реком.' : 'Рекомендовать'}</button>
            <button class="btn btn-ghost btn-sm" data-action="game-popular" data-id="${g.id}">${g.popular ? 'Снять популярную' : 'В популярные'}</button>
            <button class="btn btn-danger btn-sm" data-action="game-delete" data-id="${g.id}">Удалить</button>
          </div></td>
        </tr>`).join('') || '<tr><td colspan="7" class="dim">Ничего не найдено</td></tr>';
    };

    draw();
    search.addEventListener('input', () => draw(search.value));
  }

  function openGameEditor(game) {
    const values = game ? {
      ...game,
      tags: (game.tags || []).join(', '),
      controls: (game.controls || []).map((c) => `${c.keys} — ${c.action}`).join('\n'),
      gameUrl: game.gameUrl && game.gameUrl.startsWith('http') ? game.gameUrl : ''
    } : { published: true, genre: GENRES[0], sortOrder: 100, author: 'Редакция «Белой мглы»' };

    const shots = game ? (game.screenshots || []) : [];
    const zipInputId = 'gameZipInput';
    const shotInputId = 'gameShotsInput';

    openEditor({
      title: game ? `Игра: ${game.title}` : 'Новая игра',
      values,
      fields: [
        { name: 'title', label: 'Название', required: true, placeholder: 'Ледяной дозор', maxlength: 80 },
        { name: 'genre', label: 'Жанр', type: 'select', options: GENRES.map((g) => ({ value: g, label: g })) },
        { name: 'shortDesc', label: 'Краткое описание', type: 'textarea', full: true, rows: 2, hint: 'Показывается в карточке, до 200 символов' },
        { name: 'description', label: 'Полное описание', type: 'textarea', full: true, rows: 6, hint: 'Абзацы разделяйте пустой строкой' },
        { name: 'author', label: 'Автор', placeholder: 'Редакция «Белой мглы»' },
        { name: 'tags', label: 'Теги', hint: 'Через запятую' },
        { name: 'cover', label: 'Обложка', type: 'image', target: 'games', full: true },
        { name: 'gameUrl', label: 'Ссылка на HTML5-игру', hint: 'Внешний URL (https://…). Оставьте пустым, если загрузите ZIP.', full: true },
        { name: 'controls', label: 'Управление', type: 'textarea', full: true, rows: 3, hint: 'Каждая строка: «клавиша — действие»' },
        { name: 'sortOrder', label: 'Порядок отображения', type: 'number', hint: 'Меньше — выше в списках' },
        { name: 'published', label: 'Опубликована', type: 'checkbox' },
        { name: 'featured', label: 'Рекомендуемая', type: 'checkbox' },
        { name: 'popular', label: 'Популярная', type: 'checkbox' }
      ],
      extraHTML: `
        <div class="divider-line" style="margin:4px 0"></div>
        <div class="form-grid">
          <div class="field full">
            <label>Файл игры (ZIP с HTML5-игрой)</label>
            <label class="upload-zone" for="${zipInputId}">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v4h16v-4"/></svg>
              <div><div class="uz-title">Выбрать ZIP-архив</div><div class="uz-sub">До 40 МБ · внутри обязателен index.html</div></div>
              <input type="file" id="${zipInputId}" accept=".zip,application/zip">
            </label>
            <div class="hint" id="zipState">${game && game.gameType === 'upload' ? 'Архив игры установлен — новый ZIP заменит его.' : (game && game.gameType === 'external' ? 'Используется внешняя ссылка на игру.' : 'Архив не загружен.')}</div>
          </div>
          <div class="field full">
            <label>Скриншоты</label>
            <div class="thumbs" id="shotsPreview">${shots.map((s) => `<div class="thumb"><img src="${esc(s)}" alt=""></div>`).join('') || '<span class="dim" style="font-size:12px">Скриншотов пока нет</span>'}</div>
            <label class="upload-zone mt-1" for="${shotInputId}">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 13l3-3 3 3 2-2 3 3"/></svg>
              <div><div class="uz-title">Добавить скриншоты</div><div class="uz-sub">JPG, PNG или WEBP · до 8 файлов за раз</div></div>
              <input type="file" id="${shotInputId}" accept="image/jpeg,image/png,image/webp" multiple>
            </label>
            ${shots.length ? '<label class="switch-row mt-1"><span class="switch"><input type="checkbox" id="resetShots"><span></span></span>Очистить все скриншоты</label>' : ''}
          </div>
        </div>`,
      submitText: game ? 'Сохранить изменения' : 'Создать игру',
      onSubmit: async (values) => {
        const payload = {
          title: values.title,
          genre: values.genre,
          shortDesc: values.shortDesc,
          description: values.description,
          author: values.author,
          tags: values.tags,
          cover: values.cover,
          gameUrl: values.gameUrl,
          controls: values.controls,
          sortOrder: values.sortOrder,
          published: values.published,
          featured: values.featured,
          popular: values.popular
        };
        const saved = game
          ? await api(`/bmgla63/api/admin/games/${game.id}`, { method: 'PUT', body: payload })
          : await api('/bmgla63/api/admin/games', { method: 'POST', body: payload });
        const id = saved.game.id;

        const fd = new FormData();
        let hasFiles = false;
        const zip = document.getElementById(zipInputId)?.files?.[0];
        if (zip) { fd.append('gamezip', zip); hasFiles = true; }
        const shotsInput = document.getElementById(shotInputId);
        if (shotsInput?.files?.length) {
          [...shotsInput.files].slice(0, 8).forEach((f) => fd.append('screenshots', f));
          hasFiles = true;
        }
        if (document.getElementById('resetShots')?.checked) { fd.append('resetScreenshots', '1'); hasFiles = true; }
        if (hasFiles) await api(`/bmgla63/api/admin/games/${id}/assets`, { method: 'POST', body: fd });

        BM.toast(game ? 'Игра обновлена' : 'Игра создана');
        refreshCounts();
        if (section === 'games') renderGames(); else renderOverview();
      }
    });
  }

  /* ================= новости ================= */
  async function renderNews() {
    view.innerHTML = '<div class="skeleton" style="height:300px"></div>';
    const data = await api('/bmgla63/api/admin/news');
    cache.news = data.news;
    view.innerHTML = `
      <div class="admin-head">
        <div>
          <span class="eyebrow">Контент</span>
          <h1 class="section-title mt-1" style="font-size:1.6rem">Новости</h1>
        </div>
        <button class="btn btn-emerald" data-action="news-new">+ Добавить новость</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Заголовок</th><th>Рубрика</th><th>Статус</th><th>Дата</th><th>Действия</th></tr></thead>
          <tbody>${data.news.map((n) => `
            <tr>
              <td><div class="table-game">${thumb(n.cover, 54, 34)}<div><div class="t">${esc(n.title)}</div><div class="s">/news/${esc(n.slug)}</div></div></div></td>
              <td>${esc(n.tag)}</td>
              <td><span class="badge ${n.published ? 'on' : 'off'}">${n.published ? 'опубликована' : 'черновик'}</span></td>
              <td class="dim" style="font-size:12px">${fmtDateTime(n.publishedAt)}</td>
              <td><div class="row-actions">
                <button class="btn btn-ghost btn-sm" data-action="news-edit" data-id="${n.id}">Изменить</button>
                <a class="btn btn-ghost btn-sm" href="${n.url}" target="_blank" rel="noopener">Открыть</a>
                <button class="btn btn-danger btn-sm" data-action="news-delete" data-id="${n.id}">Удалить</button>
              </div></td>
            </tr>`).join('') || '<tr><td colspan="5" class="dim">Новостей пока нет</td></tr>'}
          </tbody>
        </table>
      </div>`;
  }

  function openNewsEditor(item) {
    openEditor({
      title: item ? `Новость: ${item.title}` : 'Новая новость',
      wide: false,
      values: item ? { ...item, publishedAt: toInputDateTime(item.publishedAt), cover: item.cover || '' } : { published: true, tag: 'Новости', publishedAt: toInputDateTime(new Date().toISOString()) },
      fields: [
        { name: 'title', label: 'Заголовок', required: true, full: true, maxlength: 140 },
        { name: 'tag', label: 'Рубрика', placeholder: 'Обновление' },
        { name: 'publishedAt', label: 'Дата публикации', type: 'datetime' },
        { name: 'excerpt', label: 'Краткое описание', type: 'textarea', rows: 2, full: true },
        { name: 'body', label: 'Текст', type: 'textarea', rows: 8, full: true, hint: 'Абзацы разделяйте пустой строкой' },
        { name: 'cover', label: 'Обложка', type: 'image', target: 'news', full: true },
        { name: 'author', label: 'Автор' },
        { name: 'published', label: 'Опубликована', type: 'checkbox' }
      ],
      onSubmit: async (v) => {
        const payload = { ...v, publishedAt: v.publishedAt ? new Date(v.publishedAt).toISOString() : new Date().toISOString() };
        if (item) await api(`/bmgla63/api/admin/news/${item.id}`, { method: 'PUT', body: payload });
        else await api('/bmgla63/api/admin/news', { method: 'POST', body: payload });
        BM.toast(item ? 'Новость обновлена' : 'Новость создана');
        renderNews();
      }
    });
  }

  /* ================= гайды и ивенты ================= */
  async function renderGuides() {
    view.innerHTML = '<div class="skeleton" style="height:300px"></div>';
    const data = await api('/bmgla63/api/admin/guides');
    cache.guides = data.guides;
    view.innerHTML = `
      <div class="admin-head">
        <div>
          <span class="eyebrow">Контент</span>
          <h1 class="section-title mt-1" style="font-size:1.6rem">Гайды и ивенты</h1>
        </div>
        <button class="btn btn-emerald" data-action="guide-new">+ Добавить материал</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Материал</th><th>Тип</th><th>Даты ивента</th><th>Статус</th><th>Действия</th></tr></thead>
          <tbody>${data.guides.map((g) => `
            <tr>
              <td><div class="table-game">${thumb(g.cover, 54, 34)}<div><div class="t">${esc(g.title)}</div><div class="s">/guides/${esc(g.slug)}</div></div></div></td>
              <td><span class="badge ${g.kind === 'event' ? 'warn' : 'on'}">${g.kind === 'event' ? 'ивент' : 'гайд'}</span></td>
              <td class="dim" style="font-size:12px">${g.kind === 'event' ? `${fmtDateTime(g.startsAt)}<br>${g.endsAt ? '— ' + fmtDateTime(g.endsAt) : ''}` : '—'}</td>
              <td><span class="badge ${g.published ? 'on' : 'off'}">${g.published ? 'опубликован' : 'черновик'}</span></td>
              <td><div class="row-actions">
                <button class="btn btn-ghost btn-sm" data-action="guide-edit" data-id="${g.id}">Изменить</button>
                <a class="btn btn-ghost btn-sm" href="${g.url}" target="_blank" rel="noopener">Открыть</a>
                <button class="btn btn-danger btn-sm" data-action="guide-delete" data-id="${g.id}">Удалить</button>
              </div></td>
            </tr>`).join('') || '<tr><td colspan="5" class="dim">Материалов пока нет</td></tr>'}
          </tbody>
        </table>
      </div>`;
  }

  function openGuideEditor(item) {
    openEditor({
      title: item ? `Материал: ${item.title}` : 'Новый материал',
      wide: false,
      values: item ? {
        ...item,
        startsAt: toInputDateTime(item.startsAt),
        endsAt: toInputDateTime(item.endsAt),
        publishedAt: toInputDateTime(item.publishedAt),
        cover: item.cover || ''
      } : { kind: 'guide', published: true, difficulty: 'Средне', publishedAt: toInputDateTime(new Date().toISOString()) },
      fields: [
        { name: 'title', label: 'Заголовок', required: true, full: true, maxlength: 140 },
        { name: 'kind', label: 'Тип', type: 'select', options: [{ value: 'guide', label: 'Гайд' }, { value: 'event', label: 'Ивент' }] },
        { name: 'difficulty', label: 'Сложность / формат', placeholder: 'Средний' },
        { name: 'excerpt', label: 'Краткое описание', type: 'textarea', rows: 2, full: true },
        { name: 'body', label: 'Текст', type: 'textarea', rows: 8, full: true, hint: 'Абзацы разделяйте пустой строкой, списки начинайте с «—»' },
        { name: 'cover', label: 'Обложка', type: 'image', target: 'guides', full: true },
        { name: 'startsAt', label: 'Начало (для ивента)', type: 'datetime' },
        { name: 'endsAt', label: 'Окончание (для ивента)', type: 'datetime' },
        { name: 'reward', label: 'Награда', full: true },
        { name: 'publishedAt', label: 'Дата публикации', type: 'datetime' },
        { name: 'published', label: 'Опубликован', type: 'checkbox' }
      ],
      onSubmit: async (v) => {
        const payload = {
          ...v,
          startsAt: v.startsAt ? new Date(v.startsAt).toISOString() : null,
          endsAt: v.endsAt ? new Date(v.endsAt).toISOString() : null,
          publishedAt: v.publishedAt ? new Date(v.publishedAt).toISOString() : new Date().toISOString()
        };
        if (item) await api(`/bmgla63/api/admin/guides/${item.id}`, { method: 'PUT', body: payload });
        else await api('/bmgla63/api/admin/guides', { method: 'POST', body: payload });
        BM.toast('Материал сохранён');
        renderGuides();
      }
    });
  }

  /* ================= герои ================= */
  async function renderHeroes() {
    view.innerHTML = '<div class="skeleton" style="height:300px"></div>';
    const data = await api('/bmgla63/api/admin/heroes');
    cache.heroes = data.heroes;
    view.innerHTML = `
      <div class="admin-head">
        <div>
          <span class="eyebrow">Лор</span>
          <h1 class="section-title mt-1" style="font-size:1.6rem">Герои по поколениям</h1>
        </div>
        <button class="btn btn-emerald" data-action="hero-new">+ Добавить героя</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Герой</th><th>Поколение</th><th>Роль</th><th>Полезность</th><th>Действия</th></tr></thead>
          <tbody>${data.heroes.map((h) => `
            <tr>
              <td><div class="table-game">${h.image ? `<img src="${esc(h.image)}" style="width:44px;height:44px;border-radius:10px;object-fit:cover" alt="">` : thumb(null, 44, 44)}<div><div class="t">${esc(h.name)}</div><div class="s">«${esc(h.quote || '')}»</div></div></div></td>
              <td><span class="badge on">${esc(h.generation)}</span></td>
              <td>${esc(h.role)}</td>
              <td>${h.power}%</td>
              <td><div class="row-actions">
                <button class="btn btn-ghost btn-sm" data-action="hero-edit" data-id="${h.id}">Изменить</button>
                <button class="btn btn-danger btn-sm" data-action="hero-delete" data-id="${h.id}">Удалить</button>
              </div></td>
            </tr>`).join('') || '<tr><td colspan="5" class="dim">Героев пока нет</td></tr>'}
          </tbody>
        </table>
      </div>`;
  }

  function openHeroEditor(hero) {
    const values = hero
      ? { ...hero, skills: (hero.skills || []).map((sk) => `${sk.name}${sk.desc ? ` — ${sk.desc}` : ''}`).join('\n') }
      : { generation: 'I', rarity: 'Обычный', power: 60, sortOrder: 100 };
    openEditor({
      title: hero ? `Герой: ${hero.name}` : 'Новый герой',
      wide: false,
      values,
      fields: [
        { name: 'name', label: 'Имя', required: true },
        { name: 'generation', label: 'Поколение', type: 'select', options: [{ value: 'I', label: 'I' }, { value: 'II', label: 'II' }, { value: 'III', label: 'III' }, { value: 'IV', label: 'IV' }, { value: 'V', label: 'V' }] },
        { name: 'rarity', label: 'Редкость', type: 'select', options: [{ value: 'Обычный', label: 'Обычный' }, { value: 'Редкий', label: 'Редкий' }, { value: 'Эпический', label: 'Эпический' }, { value: 'Легендарный', label: 'Легендарный' }] },
        { name: 'role', label: 'Роль' },
        { name: 'power', label: 'Полезность, % (1–100)', type: 'number' },
        { name: 'sortOrder', label: 'Порядок', type: 'number' },
        { name: 'quote', label: 'Цитата', full: true },
        { name: 'description', label: 'Описание', type: 'textarea', rows: 4, full: true },
        { name: 'useful', label: 'Где полезен', type: 'textarea', rows: 3, full: true, hint: 'Например: ловушки, разведка, поддержка отряда.' },
        { name: 'skills', label: 'Навыки', type: 'textarea', rows: 5, full: true, hint: 'По одному в строке в формате: Название — описание' },
        { name: 'fragments', label: 'Как получить фрагменты', type: 'textarea', rows: 3, full: true, hint: 'Где падают фрагменты, шансы и гарантированные награды.' },
        { name: 'image', label: 'Изображение', type: 'image', target: 'heroes', full: true }
      ],
      onSubmit: async (v) => {
        if (hero) await api(`/bmgla63/api/admin/heroes/${hero.id}`, { method: 'PUT', body: v });
        else await api('/bmgla63/api/admin/heroes', { method: 'POST', body: v });
        BM.toast('Герой сохранён');
        renderHeroes();
      }
    });
  }

  /* ================= команда ================= */
  async function renderTeam() {
    view.innerHTML = '<div class="skeleton" style="height:260px"></div>';
    const data = await api('/bmgla63/api/admin/team');
    cache.team = data.team;
    view.innerHTML = `
      <div class="admin-head">
        <div>
          <span class="eyebrow">Раздел «Администрация»</span>
          <h1 class="section-title mt-1" style="font-size:1.6rem">Команда платформы</h1>
        </div>
        <button class="btn btn-emerald" data-action="team-new">+ Добавить участника</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Участник</th><th>Роль</th><th>Контакт</th><th>Действия</th></tr></thead>
          <tbody>${data.team.map((m) => `
            <tr>
              <td><div class="table-game">${m.avatar ? `<img src="${esc(m.avatar)}" style="width:38px;height:38px;border-radius:10px;object-fit:cover" alt="">` : '<div style="width:38px;height:38px;border-radius:10px;background:linear-gradient(135deg,#3ee0a5,#1b8f66)"></div>'}<div><div class="t">${esc(m.name)}</div><div class="s">${esc(m.description.slice(0, 60))}…</div></div></div></td>
              <td>${esc(m.role)}</td>
              <td>${esc(m.contact || '—')}</td>
              <td><div class="row-actions">
                <button class="btn btn-ghost btn-sm" data-action="team-edit" data-id="${m.id}">Изменить</button>
                <button class="btn btn-danger btn-sm" data-action="team-delete" data-id="${m.id}">Удалить</button>
              </div></td>
            </tr>`).join('') || '<tr><td colspan="4" class="dim">Участников пока нет</td></tr>'}
          </tbody>
        </table>
      </div>`;
  }

  function openTeamEditor(member) {
    openEditor({
      title: member ? `Участник: ${member.name}` : 'Новый участник',
      wide: false,
      values: member || { sortOrder: 100 },
      fields: [
        { name: 'name', label: 'Имя', required: true },
        { name: 'role', label: 'Роль', required: true },
        { name: 'contact', label: 'Контакт', full: true },
        { name: 'description', label: 'Описание', type: 'textarea', rows: 4, full: true },
        { name: 'avatar', label: 'Аватар', type: 'image', target: 'team', full: true },
        { name: 'sortOrder', label: 'Порядок', type: 'number' }
      ],
      onSubmit: async (v) => {
        if (member) await api(`/bmgla63/api/admin/team/${member.id}`, { method: 'PUT', body: v });
        else await api('/bmgla63/api/admin/team', { method: 'POST', body: v });
        BM.toast('Участник сохранён');
        renderTeam();
      }
    });
  }

  /* ================= радио ================= */
  async function renderRadio() {
    view.innerHTML = '<div class="skeleton" style="height:260px"></div>';
    const data = await api('/bmgla63/api/admin/radio');
    cache.radio = data.stations;
    view.innerHTML = `
      <div class="admin-head">
        <div>
          <span class="eyebrow">Главная страница</span>
          <h1 class="section-title mt-1" style="font-size:1.6rem">Радиостанции</h1>
          <p class="section-sub mt-1">Плеер на главной берёт список отсюда. Можно менять и удалять станции.</p>
        </div>
        <button class="btn btn-emerald" data-action="radio-new">+ Добавить станцию</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Станция</th><th>Жанр</th><th>Поток</th><th>Порядок</th><th>Действия</th></tr></thead>
          <tbody>${data.stations.map((s) => `
            <tr>
              <td><div class="t" style="font-weight:700">${esc(s.name)}</div><div class="s" style="font-size:11px;color:var(--dim)">${esc(s.description)}</div></td>
              <td>${esc(s.genre)}</td>
              <td class="dim" style="font-size:11px;max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(s.url)}</td>
              <td>${s.sortOrder}</td>
              <td><div class="row-actions">
                <button class="btn btn-ghost btn-sm" data-action="radio-edit" data-id="${s.id}">Изменить</button>
                <button class="btn btn-danger btn-sm" data-action="radio-delete" data-id="${s.id}">Удалить</button>
              </div></td>
            </tr>`).join('') || '<tr><td colspan="5" class="dim">Станций пока нет</td></tr>'}
          </tbody>
        </table>
      </div>`;
  }

  function openRadioEditor(station) {
    openEditor({
      title: station ? `Станция: ${station.name}` : 'Новая станция',
      wide: false,
      values: station || { sortOrder: 100 },
      fields: [
        { name: 'name', label: 'Название', required: true },
        { name: 'genre', label: 'Жанр' },
        { name: 'url', label: 'Ссылка на поток (https)', required: true, full: true },
        { name: 'description', label: 'Описание', type: 'textarea', rows: 2, full: true },
        { name: 'sortOrder', label: 'Порядок', type: 'number' }
      ],
      onSubmit: async (v) => {
        if (station) await api(`/bmgla63/api/admin/radio/${station.id}`, { method: 'PUT', body: v });
        else await api('/bmgla63/api/admin/radio', { method: 'POST', body: v });
        BM.toast('Станция сохранена');
        renderRadio();
      }
    });
  }

  /* ================= редактор сайта ================= */
  let siteCache = null;
  let siteTab = 'sections';
  let siteDirty = false;

  const SECTION_KIND_LABEL = { nav: 'пункт меню', page: 'своя страница', block: 'блок главной' };
  const VARIANT_LABEL = { primary: 'основная', emerald: 'изумрудная', ember: 'огненная', outline: 'контурная', ghost: 'прозрачная' };
  const SLOT_LABEL = { hero: 'Первый экран главной', header: 'Шапка сайта' };

  async function refreshSiteState() {
    try {
      BM.state.site = await api('/bmgla63/api/site');
      BM.mountHeader();
      BM.mountFooter();
      BM.applyTexts();
    } catch {}
  }

  async function renderSite() {
    view.innerHTML = '<div class="skeleton" style="height:300px"></div>';
    siteCache = await api('/bmgla63/api/admin/site');
    siteDirty = false;

    view.innerHTML = `
      <div class="admin-head">
        <div>
          <span class="eyebrow">Конструктор</span>
          <h1 class="section-title mt-1" style="font-size:1.6rem">Редактор сайта</h1>
          <p class="section-sub mt-1">Разделы меню, блоки главной, тексты и кнопки. Изменения сразу видны на сайте после сохранения.</p>
        </div>
        <div class="flex gap-1 wrap">
          <a class="btn btn-ghost btn-sm" href="/bmgla63/" target="_blank" rel="noopener">Открыть сайт</a>
        </div>
      </div>
      <div class="site-tabs">
        <button class="site-tab active" data-site-tab="sections">Разделы и блоки</button>
        <button class="site-tab" data-site-tab="texts">Тексты страниц</button>
        <button class="site-tab" data-site-tab="buttons">Кнопки</button>
      </div>
      <div id="sitePanel"></div>`;
    drawSite();
  }

  function drawSite() {
    view.querySelectorAll('[data-site-tab]').forEach((b) => b.classList.toggle('active', b.dataset.siteTab === siteTab));
    const panel = document.getElementById('sitePanel');
    if (!panel || !siteCache) return;
    if (siteTab === 'texts') { panel.innerHTML = textsPanel(); bindTextInputs(); }
    else if (siteTab === 'buttons') panel.innerHTML = buttonsPanel();
    else panel.innerHTML = sectionsPanel();
  }

  function sectionsPanel() {
    const nav = siteCache.sections.filter((s) => s.kind !== 'block');
    const blocks = siteCache.sections.filter((s) => s.kind === 'block');

    const row = (section) => `
      <div class="site-row ${section.visible ? '' : 'dimmed'}">
        <div class="sr-main">
          <div class="sr-title">${esc(section.title)} ${section.visible ? '' : '<span class="badge off">скрыт</span>'}
            ${section.kind !== 'block' && section.inNav ? '<span class="badge on">в меню</span>' : ''}</div>
          <div class="sr-meta">${esc(section.kind === 'block' ? section.key : section.href)}${section.builtin ? ' · системный' : ' · свой'}</div>
        </div>
        <div class="sr-actions">
          <button class="btn btn-ghost btn-sm" data-action="section-up" data-id="${section.id}" title="Выше">↑</button>
          <button class="btn btn-ghost btn-sm" data-action="section-down" data-id="${section.id}" title="Ниже">↓</button>
          <button class="btn btn-ghost btn-sm" data-action="section-edit" data-id="${section.id}">Изменить</button>
          <button class="btn btn-ghost btn-sm" data-action="section-toggle" data-id="${section.id}">${section.visible ? 'Скрыть' : 'Показать'}</button>
          <button class="btn btn-danger btn-sm" data-action="section-delete" data-id="${section.id}">Удалить</button>
        </div>
      </div>`;

    return `
      <div class="site-note">
        <span>Меню сайта — ссылки в шапке и подвале. Блоки главной можно переименовать, скрыть, поменять местами, удалить или добавить свой текстовый блок.</span>
      </div>
      <div class="flex between center wrap gap-2 mb-1">
        <div class="site-group-title" style="margin:0">Меню и свои страницы (${nav.length})</div>
        <button class="btn btn-emerald btn-sm" data-action="section-new" data-kind="nav">+ Раздел меню</button>
        <button class="btn btn-ghost btn-sm" data-action="section-new" data-kind="page">+ Своя страница</button>
      </div>
      ${nav.map(row).join('') || '<div class="empty-state">Пунктов меню нет — шапка покажет базовый набор</div>'}

      <div class="flex between center wrap gap-2 mb-1 mt-3">
        <div class="site-group-title" style="margin:0">Блоки главной (${blocks.length})</div>
        <button class="btn btn-emerald btn-sm" data-action="section-new" data-kind="block">+ Блок главной</button>
      </div>
      ${blocks.map(row).join('') || '<div class="empty-state">Блоков нет — на главной останутся только первый экран и радио</div>'}

      <div class="mt-4">
        <button class="btn btn-ghost btn-sm" data-action="site-reset" data-target="sections">Восстановить разделы по умолчанию</button>
      </div>`;
  }

  function textsPanel() {
    const groups = {};
    for (const text of siteCache.texts) {
      (groups[text.page] = groups[text.page] || []).push(text);
    }
    const groupHTML = Object.keys(groups).map((page) => `
      <div class="site-group-title">${esc(page)}</div>
      ${groups[page].map((text) => `
        <div class="text-row">
          <div>
            <div class="tr-label">${esc(text.label)}</div>
            <div class="tr-key">${esc(text.key)}</div>
            <div class="tr-actions">
              <button class="btn btn-ghost btn-sm" data-action="text-edit" data-key="${esc(text.key)}" title="Переименовать поле / сменить раздел">Поле</button>
              <button class="btn btn-danger btn-sm" data-action="text-delete" data-key="${esc(text.key)}">Удалить</button>
            </div>
          </div>
          ${text.kind === 'textarea'
            ? `<textarea class="textarea" rows="3" data-text-key="${esc(text.key)}">${esc(text.value)}</textarea>`
            : `<input class="input" data-text-key="${esc(text.key)}" value="${esc(text.value)}">`}
        </div>`).join('')}`).join('');

    return `
      <div class="site-note"><span>Здесь редактируются заголовки, описания и подписи страниц. Пустое поле оставит блок без текста.</span></div>
      <div class="flex between center wrap gap-2 mb-2">
        <span class="dim" style="font-size:12.5px">${siteCache.texts.length} текстов</span>
        <button class="btn btn-emerald btn-sm" data-action="text-new">+ Свой текст</button>
      </div>
      ${groupHTML}
      <div class="site-save-bar">
        <span class="${siteDirty ? 'dirty' : 'dim'}" style="font-size:12.5px">${siteDirty ? 'Есть несохранённые изменения' : 'Все изменения сохранены'}</span>
        <div class="flex gap-1 wrap">
          <button class="btn btn-ghost btn-sm" data-action="site-reset" data-target="texts">Сбросить тексты</button>
          <button class="btn btn-emerald btn-sm" data-action="site-save-texts">Сохранить тексты</button>
        </div>
      </div>`;
  }

  function bindTextInputs() {
    document.querySelectorAll('[data-text-key]').forEach((el) => {
      el.addEventListener('input', () => {
        const item = siteCache.texts.find((t) => t.key === el.dataset.textKey);
        if (item) item.value = el.value;
        if (!siteDirty) {
          siteDirty = true;
          const bar = document.querySelector('.site-save-bar .dirty, .site-save-bar .dim');
          if (bar) { bar.className = 'dirty'; bar.textContent = 'Есть несохранённые изменения'; }
        }
      });
    });
  }

  function buttonsPanel() {
    const rows = (slot) => {
      const list = siteCache.buttons.filter((b) => b.slot === slot);
      return `
        <div class="flex between center wrap gap-2 mb-1 mt-3">
          <div class="site-group-title" style="margin:0">${esc(SLOT_LABEL[slot] || slot)} (${list.length})</div>
          <button class="btn btn-emerald btn-sm" data-action="button-new" data-slot="${slot}">+ Кнопка</button>
        </div>
        ${list.map((button) => `
          <div class="site-row ${button.visible ? '' : 'dimmed'}">
            <div class="sr-main">
              <div class="sr-title">${esc(button.label)} <span class="badge ${button.variant === 'primary' ? 'on' : 'warn'}">${esc(VARIANT_LABEL[button.variant] || button.variant)}</span></div>
              <div class="sr-meta">${esc(button.href)}</div>
            </div>
            <div class="sr-actions">
              <button class="btn btn-ghost btn-sm" data-action="button-up" data-id="${button.id}">↑</button>
              <button class="btn btn-ghost btn-sm" data-action="button-down" data-id="${button.id}">↓</button>
              <button class="btn btn-ghost btn-sm" data-action="button-edit" data-id="${button.id}">Изменить</button>
              <button class="btn btn-ghost btn-sm" data-action="button-toggle" data-id="${button.id}">${button.visible ? 'Скрыть' : 'Показать'}</button>
              <button class="btn btn-danger btn-sm" data-action="button-delete" data-id="${button.id}">Удалить</button>
            </div>
          </div>`).join('') || '<div class="empty-state">Кнопок нет</div>'}`;
    };

    return `
      <div class="site-note"><span>Кнопки первого экрана главной и дополнительные кнопки в шапке. Меняйте текст, ссылку, стиль и порядок — или удаляйте.</span></div>
      ${rows('hero')}
      ${rows('header')}
      <div class="mt-4">
        <button class="btn btn-ghost btn-sm" data-action="site-reset" data-target="buttons">Восстановить кнопки по умолчанию</button>
      </div>`;
  }

  function openSectionEditor(section, kindDefault) {
    const isNav = (section?.kind || kindDefault) !== 'block';
    openEditor({
      title: section ? `Раздел: ${section.title}` : (isNav ? 'Новый раздел сайта' : 'Новый блок главной'),
      values: section || { kind: kindDefault === 'page' ? 'page' : (isNav ? 'nav' : 'block'), visible: true, inNav: isNav },
      fields: [
        { name: 'title', label: 'Название', required: true, full: true, maxlength: 80 },
        { name: 'kind', label: 'Тип', type: 'select', options: [
          { value: 'nav', label: 'Пункт меню на существующую страницу' },
          { value: 'page', label: 'Своя страница с текстом' },
          { value: 'block', label: 'Блок главной страницы' }
        ] },
        { name: 'href', label: 'Ссылка', hint: 'Для меню: /library или https://… Для своей страницы оставьте пустым — адрес создастся сам (/bmgla63/p/…)' },
        { name: 'eyebrow', label: 'Надзаголовок (для блока)', full: true },
        { name: 'subtitle', label: 'Подзаголовок / описание', type: 'textarea', rows: 2, full: true },
        { name: 'body', label: 'Текст блока', type: 'textarea', rows: 4, full: true, hint: 'Абзацы разделяйте пустой строкой. Работает для своих блоков.' },
        { name: 'linkHref', label: 'Ссылка «смотреть все»', hint: 'Для блоков главной' },
        { name: 'linkLabel', label: 'Текст ссылки', placeholder: 'Все новинки →' },
        { name: 'sortOrder', label: 'Порядок', type: 'number', hint: 'Меньше — выше; можно двигать стрелками' },
        { name: 'inNav', label: 'Показывать в меню', type: 'checkbox' },
        { name: 'visible', label: 'Видно на сайте', type: 'checkbox' }
      ],
      submitText: section ? 'Сохранить раздел' : 'Создать раздел',
      onSubmit: async (v) => {
        if (section) await api(`/bmgla63/api/admin/site/sections/${section.id}`, { method: 'PUT', body: v });
        else await api('/bmgla63/api/admin/site/sections', { method: 'POST', body: v });
        siteCache = await api('/bmgla63/api/admin/site');
        drawSite();
        await refreshSiteState();
        BM.toast(section ? 'Раздел обновлён' : 'Раздел создан');
      }
    });
  }

  function openButtonEditor(button, slotDefault) {
    openEditor({
      title: button ? `Кнопка: ${button.label}` : 'Новая кнопка',
      wide: false,
      values: button || { slot: slotDefault || 'hero', variant: 'primary', visible: true },
      fields: [
        { name: 'label', label: 'Текст кнопки', required: true, full: true, maxlength: 60 },
        { name: 'href', label: 'Ссылка', required: true, full: true, placeholder: '/bmgla63/library' },
        { name: 'slot', label: 'Где показывать', type: 'select', options: [
          { value: 'hero', label: 'Первый экран главной' },
          { value: 'header', label: 'Шапка сайта' }
        ] },
        { name: 'variant', label: 'Стиль', type: 'select', options: [
          { value: 'primary', label: 'Основная (светлая)' },
          { value: 'emerald', label: 'Изумрудная' },
          { value: 'ember', label: 'Огненная' },
          { value: 'outline', label: 'Контурная' },
          { value: 'ghost', label: 'Прозрачная' }
        ] },
        { name: 'sortOrder', label: 'Порядок', type: 'number' },
        { name: 'visible', label: 'Видна на сайте', type: 'checkbox' }
      ],
      submitText: button ? 'Сохранить кнопку' : 'Создать кнопку',
      onSubmit: async (v) => {
        if (button) await api(`/bmgla63/api/admin/site/buttons/${button.id}`, { method: 'PUT', body: v });
        else await api('/bmgla63/api/admin/site/buttons', { method: 'POST', body: v });
        siteCache = await api('/bmgla63/api/admin/site');
        drawSite();
        await refreshSiteState();
        BM.toast(button ? 'Кнопка обновлена' : 'Кнопка создана');
      }
    });
  }

  function openTextCreate() {
    openEditor({
      title: 'Свой текст',
      wide: false,
      values: { page: 'Главная', kind: 'text' },
      fields: [
        { name: 'key', label: 'Ключ', required: true, full: true, hint: 'Латиница, цифры, точка: например promo.banner' },
        { name: 'label', label: 'Название поля', required: true, full: true },
        { name: 'page', label: 'Раздел', hint: 'Группа в списке' },
        { name: 'kind', label: 'Тип поля', type: 'select', options: [{ value: 'text', label: 'Строка' }, { value: 'textarea', label: 'Абзац' }] },
        { name: 'value', label: 'Текст', type: 'textarea', rows: 3, full: true }
      ],
      submitText: 'Создать',
      onSubmit: async (v) => {
        await api('/bmgla63/api/admin/site/texts', { method: 'POST', body: v });
        siteCache = await api('/bmgla63/api/admin/site');
        drawSite();
        BM.toast('Текст создан');
      }
    });
  }

  function openTextMetaEditor(text) {
    openEditor({
      title: `Поле: ${text.label}`,
      wide: false,
      values: text,
      fields: [
        { name: 'label', label: 'Название поля', required: true, full: true },
        { name: 'page', label: 'Раздел', hint: 'Группа в списке' },
        { name: 'kind', label: 'Тип поля', type: 'select', options: [{ value: 'text', label: 'Строка' }, { value: 'textarea', label: 'Абзац' }] },
        { name: 'value', label: 'Текст', type: 'textarea', rows: 3, full: true }
      ],
      onSubmit: async (v) => {
        await api(`/bmgla63/api/admin/site/texts/${encodeURIComponent(text.key)}`, { method: 'PUT', body: v });
        siteCache = await api('/bmgla63/api/admin/site');
        drawSite();
        BM.toast('Поле обновлено');
      }
    });
  }

  async function saveTexts() {
    const items = siteCache.texts.map((t) => ({ key: t.key, value: t.value }));
    await api('/bmgla63/api/admin/site/texts', { method: 'PUT', body: { items } });
    siteDirty = false;
    siteCache = await api('/bmgla63/api/admin/site');
    drawSite();
    await refreshSiteState();
    BM.toast('Тексты сохранены — обновите сайт, чтобы увидеть изменения');
  }

  async function siteMutation(request) {
    siteCache = await request();
    drawSite();
    await refreshSiteState();
  }

  /* ================= сообщения ================= */
  async function renderMessages() {
    view.innerHTML = '<div class="skeleton" style="height:300px"></div>';
    const data = await api('/bmgla63/api/admin/messages');
    cache.messages = data.messages;
    const unread = data.messages.filter((m) => !m.is_read).length;
    view.innerHTML = `
      <div class="admin-head">
        <div>
          <span class="eyebrow">Обратная связь</span>
          <h1 class="section-title mt-1" style="font-size:1.6rem">Сообщения</h1>
          <p class="section-sub mt-1">Всего ${data.messages.length} · новых ${unread}</p>
        </div>
      </div>
      <div class="flex" style="flex-direction:column;gap:12px">
        ${data.messages.map((m) => `
          <div class="contact-card" style="padding:18px;${m.is_read ? 'opacity:.72' : 'border-color:rgba(62,224,165,.3)'}">
            <div class="flex between center wrap gap-2">
              <div>
                <div style="font-weight:700;font-size:14px">${esc(m.name)} · <span class="dim" style="font-weight:500">${esc(m.email)}</span></div>
                <div class="dim" style="font-size:11.5px;margin-top:2px">${esc(m.topic)} · ${fmtDateTime(m.created_at)}</div>
              </div>
              <div class="row-actions">
                ${m.is_read ? '<span class="badge off">прочитано</span>' : `<button class="btn btn-ghost btn-sm" data-action="message-read" data-id="${m.id}">Прочитано</button>`}
                <button class="btn btn-danger btn-sm" data-action="message-delete" data-id="${m.id}">Удалить</button>
              </div>
            </div>
            <p style="margin:12px 0 0;font-size:13.5px;color:var(--ink-2);white-space:pre-wrap">${esc(m.message)}</p>
          </div>`).join('') || '<div class="empty-state">Сообщений пока нет</div>'}
      </div>`;
  }

  /* ================= почта ================= */
  async function renderMail() {
    view.innerHTML = '<div class="skeleton" style="height:300px"></div>';
    const data = await api('/bmgla63/api/admin/mail');
    cache.mail = data.items || [];
    const t = data.transport || {};
    const pending = data.pending || [];
    const badge = (status) => status === 'sent'
      ? '<span class="badge on">отправлено</span>'
      : status === 'failed'
        ? '<span class="badge off">ошибка</span>'
        : '<span class="badge warn">только в журнале</span>';

    view.innerHTML = `
      <div class="admin-head">
        <div>
          <span class="eyebrow">Письма и подтверждения</span>
          <h1 class="section-title mt-1" style="font-size:1.6rem">Почта</h1>
          <p class="section-sub mt-1">Пользователи меняют адрес в личном кабинете: новый адрес вступает в силу только после ввода кода из письма. Здесь — журнал отправленных писем и активные запросы.</p>
        </div>
        <div class="flex gap-1 wrap">
          <button class="btn btn-emerald btn-sm" data-action="mail-test">Проверить отправку</button>
          ${cache.mail.length ? '<button class="btn btn-danger btn-sm" data-action="mail-clear">Очистить журнал</button>' : ''}
        </div>
      </div>

      <div class="notice ${t.configured ? 'emerald' : ''} mb-3">
        ${t.configured
          ? `SMTP настроен: <b>${esc(t.host)}:${esc(String(t.port))}</b> ${t.secure ? '(SSL)' : '(STARTTLS)'}, отправитель <b>${esc(t.from)}</b>.`
          : `SMTP не настроен — письма не уходят. Коды сохраняются в журнале ниже, а пользователю показываются прямо на странице.<br>
             Задайте <code>SMTP_HOST</code>, <code>SMTP_PORT</code>, <code>SMTP_USER</code>, <code>SMTP_PASS</code>, <code>SMTP_FROM</code>
             и перезапустите сервер (для mail.ru и Яндекса нужен пароль приложения, порт 465 + <code>SMTP_SECURE=1</code>).`}
      </div>

      ${pending.length ? `
        <div class="contact-card mb-3" style="padding:18px">
          <h3 style="font-size:1rem;margin-bottom:12px">Ожидают подтверждения</h3>
          <div class="table-wrap" style="border:0">
            <table>
              <thead><tr><th>Пользователь</th><th>Текущая почта</th><th>Новая почта</th><th>Попытки</th><th>Действует до</th></tr></thead>
              <tbody>${pending.map((p) => `
                <tr>
                  <td><div class="t">${esc(p.display_name || p.username)}</div><div class="s">@${esc(p.username)}</div></td>
                  <td class="dim" style="font-size:12px">${esc(p.current_email)}</td>
                  <td style="font-size:12.5px">${esc(p.new_email)}</td>
                  <td>${p.attempts} / 5</td>
                  <td class="dim" style="font-size:12px">${fmtDateTime(p.expires_at)}</td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>` : ''}

      <div class="table-wrap">
        <table>
          <thead><tr><th>Дата</th><th>Кому</th><th>Тема</th><th>Статус</th><th>Текст</th><th></th></tr></thead>
          <tbody>${cache.mail.length ? cache.mail.map((m) => `
            <tr>
              <td class="dim" style="font-size:12px;white-space:nowrap">${fmtDateTime(m.created_at)}</td>
              <td style="font-size:12.5px">${esc(m.to_email)}</td>
              <td style="font-size:12.5px">${esc(m.subject)}${m.error ? `<div class="s" style="color:#ffb4a8;font-size:11px">${esc(m.error)}</div>` : ''}</td>
              <td>${badge(m.status)}</td>
              <td><details><summary class="dim" style="cursor:pointer;font-size:12px">показать</summary>
                <pre style="white-space:pre-wrap;font-size:12px;max-width:420px;margin:8px 0 0;color:var(--ink-2)">${esc(m.body)}</pre>
              </details></td>
              <td><button class="btn btn-danger btn-sm" data-action="mail-delete" data-id="${m.id}">Удалить</button></td>
            </tr>`).join('') : '<tr><td colspan="6"><div class="empty-state" style="border:0">Писем пока нет</div></td></tr>'}
          </tbody>
        </table>
      </div>`;
  }

  /* ================= пользователи и модерация ================= */
  async function renderUsers() {
    view.innerHTML = '<div class="skeleton" style="height:300px"></div>';
    const data = await api('/bmgla63/api/admin/users');
    cache.users = data.users;
    const roleLabel = { admin: 'Администратор', moderator: 'Модератор', user: 'Пользователь' };

    view.innerHTML = `
      <div class="admin-head">
        <div>
          <span class="eyebrow">Доступ и порядок</span>
          <h1 class="section-title mt-1" style="font-size:1.6rem">Пользователи</h1>
          <p class="section-sub mt-1">Всего ${data.users.length}. Модератор может блокировать нарушителей и чистить чат; роли меняет только владелец.</p>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Пользователь</th><th>E-mail</th><th>Роль</th><th>Избранное</th><th>Играл</th><th>Сообщений</th><th>Статус</th><th>Действия</th></tr></thead>
          <tbody>${data.users.map((u) => `
            <tr class="${u.blocked ? 'row-blocked' : ''}">
              <td><div class="table-game">${u.avatar ? `<img src="${esc(u.avatar)}" style="width:34px;height:34px;border-radius:50%;object-fit:cover" alt="">` : '<div style="width:34px;height:34px;border-radius:50%;background:linear-gradient(135deg,#3ee0a5,#1b8f66)"></div>'}<div><div class="t">${esc(u.display_name || u.username)}</div><div class="s">@${esc(u.username)}</div></div></div></td>
              <td class="dim" style="font-size:12px">${esc(u.email)}</td>
              <td>${isOwner && u.id !== state.user.id
                ? `<select class="select" data-user-role="${u.id}" style="min-width:150px">
                     ${['user', 'moderator', 'admin'].map((r) => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${roleLabel[r]}</option>`).join('')}
                   </select>`
                : `<span class="badge ${u.role === 'admin' ? 'warn' : u.role === 'moderator' ? 'on' : ''}">${roleLabel[u.role] || u.role}</span>`}</td>
              <td>${u.favorites} / ${u.favorite_guides}</td>
              <td>${u.played}</td>
              <td>${u.messages}</td>
              <td>${u.blocked
                ? `<span class="badge off">заблокирован</span>${u.blocked_reason ? `<div class="s" style="font-size:11px;color:var(--dim);max-width:180px">${esc(u.blocked_reason)}</div>` : ''}`
                : '<span class="badge on">активен</span>'}</td>
              <td>${u.id === state.user.id
                ? '<span class="dim" style="font-size:11.5px">это вы</span>'
                : (u.blocked
                    ? `<button class="btn btn-ghost btn-sm" data-action="user-unblock" data-id="${u.id}">Разблокировать</button>`
                    : `<button class="btn btn-danger btn-sm" data-action="user-block" data-id="${u.id}">Заблокировать</button>`)}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
  }

  /* ================= чат ================= */
  async function renderChat() {
    view.innerHTML = '<div class="skeleton" style="height:300px"></div>';
    const data = await api('/bmgla63/api/admin/chat');
    cache.chat = data.messages || [];
    view.innerHTML = `
      <div class="admin-head">
        <div>
          <span class="eyebrow">Модерация</span>
          <h1 class="section-title mt-1" style="font-size:1.6rem">Чат станции</h1>
          <p class="section-sub mt-1">Последние ${cache.chat.length} сообщений. Удаляйте спам и оскорбления — на главной сообщение исчезнет сразу.</p>
        </div>
        <a class="btn btn-ghost btn-sm" href="/#chat" target="_blank" rel="noopener">Открыть чат</a>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Автор</th><th>Сообщение</th><th>Дата</th><th></th></tr></thead>
          <tbody>${cache.chat.length ? cache.chat.map((m) => `
            <tr>
              <td><div class="table-game">${m.avatar ? `<img src="${esc(m.avatar)}" style="width:30px;height:30px;border-radius:50%;object-fit:cover" alt="">` : '<div style="width:30px;height:30px;border-radius:50%;background:linear-gradient(135deg,#3ee0a5,#1b8f66)"></div>'}<div><div class="t">${esc(m.display_name || m.username)}</div><div class="s">@${esc(m.username)} · ${esc(m.role)}</div></div></div></td>
              <td style="max-width:520px;font-size:13px;white-space:pre-wrap">${esc(m.text)}</td>
              <td class="dim" style="font-size:11.5px">${fmtDateTime(m.created_at)}</td>
              <td><button class="btn btn-danger btn-sm" data-action="chat-delete" data-id="${m.id}">Удалить</button></td>
            </tr>`).join('') : '<tr><td colspan="4" class="dim">Сообщений пока нет</td></tr>'}
          </tbody>
        </table>
      </div>`;
  }

  /* ================= контакты и FAQ ================= */
  async function renderContacts() {
    view.innerHTML = '<div class="skeleton" style="height:320px"></div>';
    const data = await api('/bmgla63/api/admin/contacts');
    cache.faq = data.faq || [];
    const fields = (data.fields || []).map((f) => ({
      key: f.key,
      label: f.label,
      type: f.type,
      value: data.info[f.key.replace('contact.', '')] || ''
    }));

    view.innerHTML = `
      <div class="admin-head">
        <div>
          <span class="eyebrow">Страница «Контакты»</span>
          <h1 class="section-title mt-1" style="font-size:1.6rem">Контакты, правила и FAQ</h1>
          <p class="section-sub mt-1">Эти данные сразу видят посетители на странице «Контакты».</p>
        </div>
        <button class="btn btn-emerald" data-action="contacts-save">Сохранить контакты</button>
      </div>

      <div class="contact-card mb-3">
        <div class="form-grid">
          ${fields.map((f) => f.type === 'textarea'
            ? `<div class="field full"><label for="ct-${f.key}">${esc(f.label)}</label>
                 <textarea class="textarea" id="ct-${f.key}" data-contact="${f.key}" rows="9" style="min-height:200px">${esc(f.value)}</textarea></div>`
            : `<div class="field"><label for="ct-${f.key}">${esc(f.label)}</label>
                 <input class="input" id="ct-${f.key}" data-contact="${f.key}" value="${esc(f.value)}"></div>`).join('')}
        </div>
      </div>

      <div class="flex between center mb-2 wrap gap-2">
        <h2 style="font-size:1.1rem">Частые вопросы</h2>
        <button class="btn btn-ghost btn-sm" data-action="faq-new">+ Добавить вопрос</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Вопрос</th><th>Ответ</th><th>Порядок</th><th>Действия</th></tr></thead>
          <tbody>${cache.faq.map((f) => `
            <tr>
              <td style="max-width:240px"><b>${esc(f.question)}</b></td>
              <td style="max-width:420px;font-size:12.5px;color:var(--muted)">${esc(f.answer)}</td>
              <td class="dim">${f.sortOrder}</td>
              <td><div class="row-actions">
                <button class="btn btn-ghost btn-sm" data-action="faq-edit" data-id="${f.id}">Изменить</button>
                <button class="btn btn-danger btn-sm" data-action="faq-delete" data-id="${f.id}">Удалить</button>
              </div></td>
            </tr>`).join('') || '<tr><td colspan="4" class="dim">Вопросов пока нет</td></tr>'}
          </tbody>
        </table>
      </div>`;
  }

  function openFaqEditor(item) {
    openEditor({
      title: item ? 'Изменить вопрос' : 'Новый вопрос',
      values: item || { sortOrder: (cache.faq.at(-1)?.sortOrder || 0) + 10 },
      fields: [
        { name: 'question', label: 'Вопрос', required: true, full: true },
        { name: 'answer', label: 'Ответ', type: 'textarea', rows: 5, required: true, full: true },
        { name: 'sortOrder', label: 'Порядок', type: 'number' }
      ],
      onSubmit: async (v) => {
        if (item) await api(`/bmgla63/api/admin/faq/${item.id}`, { method: 'PUT', body: v });
        else await api('/bmgla63/api/admin/faq', { method: 'POST', body: v });
        BM.toast('FAQ обновлён');
        renderContacts();
      }
    });
  }

  /* ================= роутер разделов ================= */
  async function showSection(name) {
    section = name;
    nav.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.section === name));
    try {
      if (name === 'overview') await renderOverview();
      if (name === 'site') await renderSite();
      if (name === 'games') await renderGames();
      if (name === 'news') await renderNews();
      if (name === 'guides') await renderGuides();
      if (name === 'heroes') await renderHeroes();
      if (name === 'team') await renderTeam();
      if (name === 'radio') await renderRadio();
      if (name === 'mail') await renderMail();
      if (name === 'messages') await renderMessages();
      if (name === 'chat') await renderChat();
      if (name === 'contacts') await renderContacts();
      if (name === 'users') await renderUsers();
    } catch (err) {
      view.innerHTML = `<div class="empty-state">Ошибка загрузки: ${esc(err.message)}</div>`;
    }
  }

  async function refreshCounts() {
    try {
      const data = await api('/bmgla63/api/admin/overview');
      updateCounts(data.stats);
    } catch {}
  }

  nav.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-section]');
    if (btn) showSection(btn.dataset.section);
  });

  /* ================= делегированные действия ================= */
  async function handleSiteAction(action, btn) {
    const id = Number(btn.dataset.id);
    const section = (siteCache?.sections || []).find((s) => s.id === id);
    const button = (siteCache?.buttons || []).find((b) => b.id === id);
    const text = (siteCache?.texts || []).find((t) => t.key === btn.dataset.key);

    switch (action) {
      case 'section-new': openSectionEditor(null, btn.dataset.kind || 'nav'); return;
      case 'section-edit': openSectionEditor(section); return;
      case 'section-up': await siteMutation(async () => { 
        await api(`/bmgla63/api/admin/site/sections/${id}/move`, { method: 'POST', body: { direction: 'up' } });
        return api('/bmgla63/api/admin/site');
      }); return;
      case 'section-down': await siteMutation(async () => {
        await api(`/bmgla63/api/admin/site/sections/${id}/move`, { method: 'POST', body: { direction: 'down' } });
        return api('/bmgla63/api/admin/site');
      }); return;
      case 'section-toggle':
        await siteMutation(async () => {
          await api(`/bmgla63/api/admin/site/sections/${id}`, { method: 'PUT', body: { visible: !section.visible } });
          return api('/bmgla63/api/admin/site');
        });
        BM.toast(section.visible ? 'Раздел скрыт' : 'Раздел показан');
        return;
      case 'section-delete':
        if (!confirm(`Удалить «${section.title}»? ${section.kind === 'nav' ? 'Пункт исчезнет из меню и подвала.' : 'Блок исчезнет с главной страницы.'}`)) return;
        await siteMutation(async () => {
          await api(`/bmgla63/api/admin/site/sections/${id}`, { method: 'DELETE' });
          return api('/bmgla63/api/admin/site');
        });
        BM.toast('Раздел удалён');
        return;

      case 'button-new': openButtonEditor(null, btn.dataset.slot); return;
      case 'button-edit': openButtonEditor(button); return;
      case 'button-up': await siteMutation(async () => {
        await api(`/bmgla63/api/admin/site/buttons/${id}/move`, { method: 'POST', body: { direction: 'up' } });
        return api('/bmgla63/api/admin/site');
      }); return;
      case 'button-down': await siteMutation(async () => {
        await api(`/bmgla63/api/admin/site/buttons/${id}/move`, { method: 'POST', body: { direction: 'down' } });
        return api('/bmgla63/api/admin/site');
      }); return;
      case 'button-toggle':
        await siteMutation(async () => {
          await api(`/bmgla63/api/admin/site/buttons/${id}`, { method: 'PUT', body: { visible: !button.visible } });
          return api('/bmgla63/api/admin/site');
        });
        BM.toast(button.visible ? 'Кнопка скрыта' : 'Кнопка показана');
        return;
      case 'button-delete':
        if (!confirm(`Удалить кнопку «${button.label}»?`)) return;
        await siteMutation(async () => {
          await api(`/bmgla63/api/admin/site/buttons/${id}`, { method: 'DELETE' });
          return api('/bmgla63/api/admin/site');
        });
        BM.toast('Кнопка удалена');
        return;

      case 'text-new': openTextCreate(); return;
      case 'text-edit': openTextMetaEditor(text); return;
      case 'text-delete':
        if (!confirm(`Удалить текст «${text.label}»? На сайте вернётся значение по умолчанию.`)) return;
        await siteMutation(async () => {
          await api(`/bmgla63/api/admin/site/texts/${encodeURIComponent(text.key)}`, { method: 'DELETE' });
          return api('/bmgla63/api/admin/site');
        });
        BM.toast('Текст удалён');
        return;
      case 'site-save-texts': await saveTexts(); return;
      case 'site-reset': {
        const target = btn.dataset.target;
        const names = { sections: 'разделы', texts: 'тексты', buttons: 'кнопки' };
        if (!confirm(`Восстановить ${names[target]} по умолчанию? Ваши изменения в этой части будут потеряны.`)) return;
        await siteMutation(async () => {
          await api('/bmgla63/api/admin/site/reset', { method: 'POST', body: { target } });
          return api('/bmgla63/api/admin/site');
        });
        BM.toast('Значения по умолчанию восстановлены');
        return;
      }
      default: return;
    }
  }

  view.addEventListener('click', async (e) => {
    const goto = e.target.closest('[data-goto]');
    if (goto) { showSection(goto.dataset.goto); return; }

    const tabBtn = e.target.closest('[data-site-tab]');
    if (tabBtn) { siteTab = tabBtn.dataset.siteTab; drawSite(); return; }

    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const { action } = btn.dataset;

    if (action.startsWith('section-') || action.startsWith('button-') || action.startsWith('text-') || action.startsWith('site-')) {
      try {
        await handleSiteAction(action, btn);
      } catch (err) {
        BM.toast(err.message, 'err');
      }
      return;
    }
    const id = Number(btn.dataset.id);
    const game = cache.games.find((g) => g.id === id);
    const newsItem = cache.news.find((n) => n.id === id);
    const guide = cache.guides.find((g) => g.id === id);
    const hero = cache.heroes.find((h) => h.id === id);
    const member = cache.team.find((m) => m.id === id);
    const station = cache.radio.find((s) => s.id === id);
    const faq = cache.faq.find((f) => f.id === id);

    try {
      switch (action) {
        case 'game-new': openGameEditor(null); break;
        case 'game-edit': openGameEditor(game); break;
        case 'game-publish':
          await api(`/bmgla63/api/admin/games/${id}/flags`, { method: 'PUT', body: { published: !game.published } });
          BM.toast(game.published ? 'Игра скрыта из каталога' : 'Игра опубликована');
          renderGames(); refreshCounts(); break;
        case 'game-featured':
          await api(`/bmgla63/api/admin/games/${id}/flags`, { method: 'PUT', body: { featured: !game.featured } });
          BM.toast(game.featured ? 'Игра больше не рекомендуется' : 'Игра добавлена в рекомендации');
          renderGames(); break;
        case 'game-popular':
          await api(`/bmgla63/api/admin/games/${id}/flags`, { method: 'PUT', body: { popular: !game.popular } });
          BM.toast('Настройка сохранена');
          renderGames(); break;
        case 'game-up':
        case 'game-down': {
          const sorted = [...cache.games].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
          const index = sorted.findIndex((g) => g.id === id);
          const swapWith = action === 'game-up' ? index - 1 : index + 1;
          if (swapWith < 0 || swapWith >= sorted.length) return;
          const a = sorted[index], b = sorted[swapWith];
          await api(`/bmgla63/api/admin/games/${a.id}/flags`, { method: 'PUT', body: { sortOrder: b.sortOrder } });
          await api(`/bmgla63/api/admin/games/${b.id}/flags`, { method: 'PUT', body: { sortOrder: a.sortOrder } });
          BM.toast('Порядок обновлён');
          renderGames(); break;
        }
        case 'game-delete':
          if (!confirm(`Удалить игру «${game.title}»? Файлы и обложка будут удалены безвозвратно.`)) return;
          await api(`/bmgla63/api/admin/games/${id}`, { method: 'DELETE' });
          BM.toast('Игра удалена'); renderGames(); refreshCounts(); break;

        case 'news-new': openNewsEditor(null); break;
        case 'news-edit': openNewsEditor(newsItem); break;
        case 'news-delete':
          if (!confirm('Удалить новость?')) return;
          await api(`/bmgla63/api/admin/news/${id}`, { method: 'DELETE' });
          BM.toast('Новость удалена'); renderNews(); break;

        case 'guide-new': openGuideEditor(null); break;
        case 'guide-edit': openGuideEditor(guide); break;
        case 'guide-delete':
          if (!confirm('Удалить материал?')) return;
          await api(`/bmgla63/api/admin/guides/${id}`, { method: 'DELETE' });
          BM.toast('Материал удалён'); renderGuides(); break;

        case 'hero-new': openHeroEditor(null); break;
        case 'hero-edit': openHeroEditor(hero); break;
        case 'hero-delete':
          if (!confirm(`Удалить героя «${hero.name}»?`)) return;
          await api(`/bmgla63/api/admin/heroes/${id}`, { method: 'DELETE' });
          BM.toast('Герой удалён'); renderHeroes(); break;

        case 'team-new': openTeamEditor(null); break;
        case 'team-edit': openTeamEditor(member); break;
        case 'team-delete':
          if (!confirm('Удалить участника?')) return;
          await api(`/bmgla63/api/admin/team/${id}`, { method: 'DELETE' });
          BM.toast('Участник удалён'); renderTeam(); break;

        case 'radio-new': openRadioEditor(null); break;
        case 'radio-edit': openRadioEditor(station); break;
        case 'radio-delete':
          if (!confirm('Удалить станцию?')) return;
          await api(`/bmgla63/api/admin/radio/${id}`, { method: 'DELETE' });
          BM.toast('Станция удалена'); renderRadio(); break;

        case 'mail-test': {
          openEditor({
            title: 'Проверка отправки почты',
            wide: false,
            values: { to: state.user.email || '' },
            fields: [{ name: 'to', label: 'Куда отправить тестовое письмо', type: 'email', full: true, required: true }],
            submitText: 'Отправить',
            onSubmit: async (v) => {
              const data = await api('/bmgla63/api/admin/mail/test', { method: 'POST', body: { to: v.to.trim() } });
              closeEditor();
              BM.toast(`Письмо отправлено на ${data.to}`);
              renderMail();
            }
          });
          break;
        }
        case 'mail-delete':
          if (!confirm('Удалить письмо из журнала?')) return;
          await api(`/bmgla63/api/admin/mail/${id}`, { method: 'DELETE' });
          BM.toast('Письмо удалено');
          renderMail();
          break;
        case 'mail-clear':
          if (!confirm('Очистить весь журнал писем?')) return;
          await api('/bmgla63/api/admin/mail', { method: 'DELETE' });
          BM.toast('Журнал очищен');
          renderMail();
          break;

        case 'message-read':
          await api(`/bmgla63/api/admin/messages/${id}/read`, { method: 'PUT' });
          renderMessages(); refreshCounts(); break;
        case 'message-delete':
          if (!confirm('Удалить сообщение?')) return;
          await api(`/bmgla63/api/admin/messages/${id}`, { method: 'DELETE' });
          BM.toast('Сообщение удалено'); renderMessages(); refreshCounts(); break;

        case 'user-block': {
          const user = cache.users.find((u) => u.id === id);
          openEditor({
            title: `Блокировка: ${user?.display_name || user?.username || id}`,
            values: { reason: '' },
            fields: [
              { name: 'reason', label: 'Причина блокировки', type: 'textarea', rows: 3, full: true, required: true },
              { name: 'until', label: 'Срок', type: 'select', options: [
                { value: '7', label: '7 дней' }, { value: '30', label: '30 дней' }, { value: 'forever', label: 'Навсегда' }
              ] }
            ],
            onSubmit: async (v) => {
              const reason = `${v.reason}${v.until === 'forever' ? ' (навсегда)' : v.until === '30' ? ' (30 дней)' : ' (7 дней)'}`;
              await api(`/bmgla63/api/admin/users/${id}/block`, { method: 'PUT', body: { blocked: true, reason } });
              BM.toast('Пользователь заблокирован');
              renderUsers();
            }
          });
          break;
        }
        case 'backup': {
          const res = await fetch('/bmgla63/api/admin/backup', { credentials: 'same-origin' });
          if (!res.ok) throw new Error('Не удалось скачать базу');
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `belaya-mgla-${new Date().toISOString().slice(0, 10)}.db`;
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 5000);
          BM.toast('Резервная копия базы скачана');
          break;
        }
        case 'user-unblock':
          if (!confirm('Снять блокировку с пользователя?')) return;
          await api(`/bmgla63/api/admin/users/${id}/block`, { method: 'PUT', body: { blocked: false } });
          BM.toast('Блокировка снята'); renderUsers(); break;

        case 'chat-delete':
          if (!confirm('Удалить сообщение из чата?')) return;
          await api(`/bmgla63/api/admin/chat/${id}`, { method: 'DELETE' });
          BM.toast('Сообщение удалено'); renderChat(); break;

        case 'faq-new': openFaqEditor(null); break;
        case 'faq-edit': openFaqEditor(faq); break;
        case 'faq-delete':
          if (!confirm('Удалить вопрос?')) return;
          await api(`/bmgla63/api/admin/faq/${id}`, { method: 'DELETE' });
          BM.toast('Вопрос удалён'); renderContacts(); break;

        case 'contacts-save': {
          const info = {};
          view.querySelectorAll('[data-contact]').forEach((input) => {
            info[input.dataset.contact] = input.value;
          });
          await api('/bmgla63/api/admin/contacts', { method: 'PUT', body: { info } });
          BM.toast('Контакты сохранены');
          break;
        }
        default: break;
      }
    } catch (err) {
      BM.toast(err.message, 'err');
    }
  });

  view.addEventListener('change', async (e) => {
    const select = e.target.closest('[data-user-role]');
    if (!select) return;
    const id = Number(select.dataset.userRole);
    const role = select.value;
    const label = { admin: 'администратора', moderator: 'модератора', user: 'пользователя' }[role] || role;
    if (!confirm(`Выдать роль ${label}?`)) { renderUsers(); return; }
    try {
      await api(`/bmgla63/api/admin/users/${id}/role`, { method: 'PUT', body: { role } });
      BM.toast('Роль обновлена');
    } catch (err) {
      BM.toast(err.message, 'err');
    }
    renderUsers();
  });

  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeEditor(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && overlay.classList.contains('open')) closeEditor(); });

  showSection('overview');
})();
