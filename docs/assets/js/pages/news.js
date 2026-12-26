/* Новости */
(async function () {
  await BM.ready;

  const feature = document.getElementById('newsFeature');
  const side = document.getElementById('newsSide');
  const grid = document.getElementById('newsGrid');

  try {
    const { news } = await BM.api('/bmgla63/api/news?limit=20');
    if (!news.length) {
      feature.innerHTML = '<div class="empty-state">Новостей пока нет</div>';
      side.innerHTML = '';
      grid.innerHTML = '';
      return;
    }

    const [first, second, third, ...rest] = news;

    feature.innerHTML = `
      <a class="news-feature reveal" href="${first.url}">
        ${first.cover ? `<img src="${BM.esc(first.cover)}" alt="">` : ''}
        <span class="news-tag">${BM.esc(first.tag)}</span>
        <h3>${BM.esc(first.title)}</h3>
        <p>${BM.esc(first.excerpt)}</p>
        <div class="flex gap-2 center mt-2 dim" style="font-size:11.5px">
          <span>${BM.fmtDate(first.publishedAt)}</span>${first.author ? `<span>·</span><span>${BM.esc(first.author)}</span>` : ''}
        </div>
      </a>`;

    side.innerHTML = [second, third].filter(Boolean).map((n) => `
      <a class="news-mini reveal" href="${n.url}">
        ${n.cover ? `<img class="news-mini-img" src="${BM.esc(n.cover)}" alt="">` : '<div class="news-mini-img"></div>'}
        <div>
          <div class="news-mini-title">${BM.esc(n.title)}</div>
          <div class="news-mini-meta">${BM.esc(n.tag)} · ${BM.fmtDateShort(n.publishedAt)}</div>
        </div>
      </a>`).join('');

    grid.innerHTML = rest.map((n) => `
      <a class="news-card reveal" href="${n.url}">
        ${n.cover ? `<img class="news-card-img" src="${BM.esc(n.cover)}" alt="" loading="lazy">` : ''}
        <div class="news-card-body">
          <span class="news-tag" style="align-self:flex-start">${BM.esc(n.tag)}</span>
          <h3>${BM.esc(n.title)}</h3>
          <p>${BM.esc(n.excerpt)}</p>
          <div class="meta"><span>${BM.fmtDate(n.publishedAt)}</span>${n.author ? `<span>${BM.esc(n.author)}</span>` : ''}</div>
        </div>
      </a>`).join('') || '<div class="empty-state">Больше материалов пока нет</div>';

    BM.reveal();
  } catch (err) {
    feature.innerHTML = `<div class="empty-state">Не удалось загрузить новости: ${BM.esc(err.message)}</div>`;
  }
})();
