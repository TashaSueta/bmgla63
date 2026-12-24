/* Гайды и ивенты */
(async function () {
  await BM.ready;

  const eventsWrap = document.getElementById('eventsWrap');
  const guidesGrid = document.getElementById('guidesGrid');
  const guidesHead = document.getElementById('guidesHead');
  const tabs = document.getElementById('guideTabs');
  let all = [];
  let kind = BM.param('kind') || '';

  const dayMonth = (iso) => {
    if (!iso) return { d: '—', m: '' };
    const d = new Date(iso);
    return {
      d: d.toLocaleDateString('ru-RU', { day: '2-digit' }),
      m: d.toLocaleDateString('ru-RU', { month: 'short' }).replace('.', '')
    };
  };

  function countdown(iso) {
    if (!iso) return '';
    const diff = new Date(iso).getTime() - Date.now();
    if (diff < 0) return 'Завершено';
    const days = Math.floor(diff / 864e5);
    if (days >= 1) return `через ${days} дн.`;
    const hours = Math.floor(diff / 36e5);
    if (hours >= 1) return `через ${hours} ч.`;
    return 'скоро';
  }

  function render() {
    const events = all.filter((g) => g.kind === 'event');
    const guides = all.filter((g) => g.kind === 'guide');

    eventsWrap.innerHTML = (!kind || kind === 'event') && events.length ? `
      <div class="section-head">
        <div class="section-title-wrap">
          <span class="eyebrow">Расписание</span>
          <h2 class="section-title">Ивенты платформы</h2>
        </div>
      </div>
      <div class="flex" style="flex-direction:column;gap:18px">
        ${events.map((ev) => {
          const s = ev.startsAt ? dayMonth(ev.startsAt) : null;
          return `<a class="event-card reveal" href="${ev.url}">
            <div class="event-img">${ev.cover ? `<img src="${BM.esc(ev.cover)}" alt="">` : ''}</div>
            <div class="event-body">
              <div class="flex center gap-2 wrap">
                ${s ? `<div class="event-date-badge"><span class="d">${s.d}</span><span class="m">${s.m}</span></div>` : ''}
                <div>
                  <span class="news-tag">Ивент · ${ev.endsAt ? countdown(ev.endsAt) : 'постоянный режим'}</span>
                  <h3 style="font-size:1.15rem;margin-top:8px">${BM.esc(ev.title)}</h3>
                </div>
              </div>
              <p class="muted" style="font-size:13.5px">${BM.esc(ev.excerpt)}</p>
              ${ev.reward ? `<span class="reward">Награда: ${BM.esc(ev.reward)}</span>` : ''}
              <span class="section-link" style="margin-top:auto">Подробнее →</span>
            </div>
          </a>`;
        }).join('')}
      </div>` : '';

    const showGuides = !kind || kind === 'guide';
    guidesHead.style.display = showGuides && guides.length ? '' : 'none';
    guidesGrid.style.display = showGuides && guides.length ? 'grid' : 'none';
    guidesGrid.innerHTML = guides.map((g) => `
      <a class="news-card reveal" href="${g.url}">
        ${g.cover ? `<img class="news-card-img" src="${BM.esc(g.cover)}" alt="" loading="lazy">` : ''}
        <div class="news-card-body">
          <div class="flex gap-1 center">
            <span class="news-tag">Гайд</span>
            <span class="tag">${BM.esc(g.difficulty)}</span>
          </div>
          <h3>${BM.esc(g.title)}</h3>
          <p>${BM.esc(g.excerpt)}</p>
          <div class="meta"><span>${BM.fmtDate(g.publishedAt)}</span><span>Читать →</span></div>
        </div>
      </a>`).join('');

    if (!eventsWrap.innerHTML && (!showGuides || !guides.length)) {
      guidesGrid.style.display = 'block';
      guidesGrid.innerHTML = '<div class="empty-state">Материалов пока нет</div>';
    }
    BM.reveal();
  }

  tabs.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-kind]');
    if (!btn) return;
    kind = btn.dataset.kind;
    tabs.querySelectorAll('.gen-tab').forEach((el) => el.classList.toggle('active', el === btn));
    const p = new URLSearchParams();
    if (kind) p.set('kind', kind);
    history.replaceState(null, '', p.toString() ? `/bmgla63/guides?${p}` : '/bmgla63/guides');
    render();
  });

  try {
    const data = await BM.api('/bmgla63/api/guides');
    all = data.guides || [];
    tabs.querySelectorAll('.gen-tab').forEach((el) => el.classList.toggle('active', el.dataset.kind === kind));
    render();
  } catch (err) {
    guidesGrid.innerHTML = `<div class="empty-state">Не удалось загрузить материалы: ${BM.esc(err.message)}</div>`;
  }
})();
