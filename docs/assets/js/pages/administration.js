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
    /* имя «--» — заготовка под будущего участника: не рисуем инициалы «--» */
    const isPlaceholder = (name) => !name || /^[-—–\s]+$/.test(name);
    const avatarHtml = (m) => {
      if (m.avatar) return `<img src="${BM.esc(m.avatar)}" alt="">`;
      return isPlaceholder(m.name) ? '<span class="team-avatar-empty" aria-hidden="true">❄</span>' : BM.esc(BM.initials(m.name));
    };
    grid.innerHTML = team.map((m) => `
      <article class="team-card reveal">
        <div class="team-avatar ${String(m.role || '').includes('Основатель') ? 'team-avatar--founder' : ''}">${avatarHtml(m)}</div>
        <h3 style="font-size:1.05rem">${BM.esc(m.name)}</h3>
        <div class="team-role">${BM.esc(m.role)}</div>
        ${m.description ? `<p class="team-desc">${BM.esc(m.description)}</p>` : ''}
        ${m.contact ? `<div class="team-contact">${BM.esc(m.contact)}</div>` : ''}
      </article>`).join('');
    BM.reveal();
  } catch (err) {
    grid.innerHTML = `<div class="empty-state">Не удалось загрузить команду: ${BM.esc(err.message)}</div>`;
  }
})();
