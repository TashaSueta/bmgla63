/* Мини-игры от Таши */
(async function () {
  await BM.ready;
  const grid = document.getElementById('tashaGrid');
  const teaser = document.getElementById('tashaTeaser');

  try {
    const data = await BM.api('/api/games?author=' + encodeURIComponent('Таша') + '&limit=24');
    const games = data.games || [];
    if (!games.length) {
      grid.innerHTML = '<div class="empty-state">Мини-игры скоро появятся</div>';
      teaser.innerHTML = '';
      return;
    }
    grid.innerHTML = games.map((g) => BM.gameCard(g)).join('');
    teaser.innerHTML = games.slice(0, 2).map((g) => `
      <a class="mini-card reveal" href="/game/${encodeURIComponent(g.slug)}">
        ${g.cover ? `<img src="${BM.esc(g.cover)}" alt="${BM.esc(g.title)}" loading="lazy">` : ''}
        <div class="mini-card-body">
          <h3>${BM.esc(g.title)}</h3>
          <p>${BM.esc(g.shortDesc)}</p>
          <span class="section-link">Играть →</span>
        </div>
      </a>`).join('');
    BM.reveal();
  } catch (err) {
    grid.innerHTML = `<div class="empty-state">Не удалось загрузить мини-игры: ${BM.esc(err.message)}</div>`;
  }
})();
