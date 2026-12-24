/* Библиотека игр: поиск, фильтры, сортировка — на стороне сервера */
(async function () {
  const state = await BM.ready;

  const params = new URLSearchParams(location.search);
  const filters = {
    search: params.get('search') || '',
    genre: params.get('genre') || '',
    sort: params.get('sort') || 'popular',
    section: params.get('section') || '',
    author: params.get('author') || '',
    limit: 24
  };

  const grid = document.getElementById('gamesGrid');
  const resultCount = document.getElementById('resultCount');
  const searchInput = document.getElementById('searchInput');
  const sortSelect = document.getElementById('sortSelect');
  const genreFilters = document.getElementById('genreFilters');
  const activeFilters = document.getElementById('activeFilters');
  const loadMoreWrap = document.getElementById('loadMoreWrap');
  const loadMore = document.getElementById('loadMore');

  searchInput.value = filters.search;
  sortSelect.value = filters.sort;

  /* жанры и количество */
  try {
    const all = await BM.api('/bmgla63/api/games?limit=60');
    const genres = state.genres || [];
    const counts = {};
    for (const g of all.games) counts[g.genre] = (counts[g.genre] || 0) + 1;
    document.getElementById('countAll').textContent = all.games.length;
    genreFilters.innerHTML = `<button class="filter-item ${!filters.genre ? 'active' : ''}" data-genre="">Все игры <span class="count">${all.games.length}</span></button>`
      + genres.map((g) => `<button class="filter-item ${filters.genre === g ? 'active' : ''}" data-genre="${BM.esc(g)}">${BM.esc(g)} <span class="count">${counts[g] || 0}</span></button>`).join('');
  } catch (err) {
    console.warn(err);
  }

  function syncUrl() {
    const p = new URLSearchParams();
    if (filters.search) p.set('search', filters.search);
    if (filters.genre) p.set('genre', filters.genre);
    if (filters.sort !== 'popular') p.set('sort', filters.sort);
    if (filters.section) p.set('section', filters.section);
    if (filters.author) p.set('author', filters.author);
    const qs = p.toString();
    history.replaceState(null, '', qs ? `/bmgla63/library?${qs}` : '/bmgla63/library');
  }

  function renderActive() {
    const chips = [];
    if (filters.search) chips.push(`<button class="chip active" data-clear="search">Поиск: ${BM.esc(filters.search)} ✕</button>`);
    if (filters.genre) chips.push(`<button class="chip active" data-clear="genre">Жанр: ${BM.esc(filters.genre)} ✕</button>`);
    if (filters.section) chips.push(`<button class="chip active" data-clear="section">Подборка: ${BM.esc(filters.section === 'featured' ? 'выбор редакции' : 'популярное')} ✕</button>`);
    if (filters.author) chips.push(`<button class="chip active" data-clear="author">Автор: ${BM.esc(filters.author)} ✕</button>`);
    activeFilters.innerHTML = chips.join('');
  }

  async function load(append = false) {
    if (!append) grid.innerHTML = BM.skeletons(6);
    const query = new URLSearchParams({
      search: filters.search, genre: filters.genre, sort: filters.sort, limit: String(filters.limit)
    });
    if (filters.section) query.set('section', filters.section);
    if (filters.author) query.set('author', filters.author);

    try {
      const data = await BM.api(`/bmgla63/api/games?${query}`);
      const games = data.games || [];
      resultCount.textContent = `Найдено: ${games.length}${games.length === filters.limit ? '+' : ''}`;
      if (!games.length) {
        grid.innerHTML = `<div class="empty-state">
          <div style="font-size:1.1rem;margin-bottom:8px">Ничего не нашлось</div>
          <div>Попробуйте изменить запрос или сбросить фильтры.</div>
          <button class="btn btn-ghost btn-sm mt-2" id="resetFilters">Сбросить фильтры</button>
        </div>`;
        document.getElementById('resetFilters')?.addEventListener('click', () => {
          filters.search = ''; filters.genre = ''; filters.section = ''; filters.author = '';
          filters.sort = 'popular'; searchInput.value = ''; sortSelect.value = 'popular';
          document.querySelectorAll('.filter-item').forEach((el) => el.classList.toggle('active', !el.dataset.genre && !el.dataset.section && !el.dataset.author));
          syncUrl(); renderActive(); load();
        });
        loadMoreWrap.style.display = 'none';
        return;
      }
      const html = games.map((g) => BM.gameCard(g)).join('');
      if (append) grid.insertAdjacentHTML('beforeend', html);
      else grid.innerHTML = html;
      BM.reveal(grid);
      loadMoreWrap.style.display = games.length >= filters.limit ? 'block' : 'none';
    } catch (err) {
      grid.innerHTML = `<div class="empty-state">Не удалось загрузить игры: ${BM.esc(err.message)}</div>`;
    }
  }

  function applyFilters() { syncUrl(); renderActive(); load(); }

  genreFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-genre]');
    if (!btn) return;
    filters.genre = btn.dataset.genre;
    filters.section = ''; filters.author = '';
    genreFilters.querySelectorAll('.filter-item').forEach((el) => el.classList.toggle('active', el === btn));
    document.querySelectorAll('[data-section],[data-author]').forEach((el) => el.classList.remove('active'));
    applyFilters();
  });

  document.querySelector('.filters').addEventListener('click', (e) => {
    const sectionBtn = e.target.closest('[data-section]');
    const authorBtn = e.target.closest('[data-author]');
    if (sectionBtn) {
      filters.section = filters.section === sectionBtn.dataset.section ? '' : sectionBtn.dataset.section;
      filters.genre = ''; filters.author = '';
      document.querySelectorAll('[data-section]').forEach((el) => el.classList.toggle('active', el.dataset.section === filters.section));
      document.querySelectorAll('[data-author]').forEach((el) => el.classList.remove('active'));
      genreFilters.querySelectorAll('.filter-item').forEach((el) => el.classList.toggle('active', !filters.section && !el.dataset.genre));
      applyFilters();
    }
    if (authorBtn) {
      filters.author = filters.author === authorBtn.dataset.author ? '' : authorBtn.dataset.author;
      filters.genre = ''; filters.section = '';
      document.querySelectorAll('[data-author]').forEach((el) => el.classList.toggle('active', el.dataset.author === filters.author));
      document.querySelectorAll('[data-section]').forEach((el) => el.classList.remove('active'));
      genreFilters.querySelectorAll('.filter-item').forEach((el) => el.classList.toggle('active', !filters.author && !el.dataset.genre));
      applyFilters();
    }
  });

  activeFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-clear]');
    if (!btn) return;
    filters[btn.dataset.clear] = '';
    if (btn.dataset.clear === 'search') searchInput.value = '';
    document.querySelectorAll('.filter-item').forEach((el) => {
      const isAll = !el.dataset.genre && !el.dataset.section && !el.dataset.author;
      el.classList.toggle('active', isAll);
    });
    applyFilters();
  });

  let searchTimer = null;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { filters.search = searchInput.value.trim(); applyFilters(); }, 320);
  });

  sortSelect.addEventListener('change', () => { filters.sort = sortSelect.value; applyFilters(); });

  loadMore.addEventListener('click', () => { filters.limit += 24; load(); });

  renderActive();
  load();
})();
