/* Администрация */
(async function () {
  await BM.ready;
  const grid = document.getElementById('teamGrid');
  try {
    const data = await BM.api('/bmgla63/api/team');
    const team = data.team || [];
    if (!team.length) {
      grid.innerHTML = '<div class="empty-state">Состав администрации пока не заполнен</div>';
      return;
    }
    grid.innerHTML = team.map((m) => `
      <article class="team-card reveal">
        <div class="team-avatar">${m.avatar ? `<img src="${BM.esc(m.avatar)}" alt="">` : BM.esc(BM.initials(m.name))}</div>
        <h3 style="font-size:1.05rem">${BM.esc(m.name)}</h3>
        <div class="team-role">${BM.esc(m.role)}</div>
        <p class="team-desc">${BM.esc(m.description)}</p>
        ${m.contact ? `<div class="team-contact">${BM.esc(m.contact)}</div>` : ''}
      </article>`).join('');
    BM.reveal();
  } catch (err) {
    grid.innerHTML = `<div class="empty-state">Не удалось загрузить команду: ${BM.esc(err.message)}</div>`;
  }
})();
