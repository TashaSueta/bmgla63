/* Герои по поколениям */
(async function () {
  await BM.ready;

  const tabs = document.getElementById('genTabs');
  const genDesktop = document.getElementById('genDesktop');
  const grid = document.getElementById('heroGrid');
  if (grid) grid.innerHTML = '';
  let heroes = [];
  let filter = BM.param('gen') || '';

  const GEN_INFO = {
    I: 'Первое поколение. Застали первую метель, построили станцию и научились считать уголь точнее, чем календарь.',
    II: 'Второе поколение. Выросли под вой ветра: держат связь, чинят обшивку и верят, что южный выход существует.',
    III: 'Третье поколение. Не видели мира без снега. Слышат то, чего не слышат приборы, и расставляют ловушки лучше всех.',
    IV: 'Четвёртое поколение. Инженеры и тактики: изучают механизмы станции и превращают их в ловушки для тех, кто идёт из мглы.',
    V: 'Пятое поколение. Родились уже внутри купола. Играют, смеются и держат станцию живой — потому что иначе не умеют.'
  };

  const RARITY_CLASS = {
    'Обычный': 'common',
    'Редкий': 'rare',
    'Эпический': 'epic',
    'Легендарный': 'legend'
  };

  /* Одна группа навыков (Освоение или Экспедиция) */
  function skillGroup(list, title, hint) {
    const items = (list || []).filter(Boolean);
    if (!items.length) return '';
    return `<div class="hero-skill-group">
      <div class="hero-skill-head">
        <span class="hero-skill-title">${BM.esc(title)}</span>
        ${hint ? `<span class="hero-skill-hint">${BM.esc(hint)}</span>` : ''}
      </div>
      <ul>${items.map((s) => `
        <li class="skill">
          <span class="skill-name">${BM.esc(s.name || s)}${s.type ? `<span class="skill-type">${BM.esc(s.type)}</span>` : ''}</span>
          ${s.desc ? `<span class="skill-desc">${BM.esc(s.desc)}</span>` : ''}
          ${s.values ? `<span class="skill-values">${BM.esc(s.values)}</span>` : ''}
        </li>`).join('')}</ul>
    </div>`;
  }

  function card(h) {
    const skills = [
      skillGroup(h.skills, 'Освоение', 'Арена и Освоение'),
      skillGroup(h.expedition, 'Экспедиция', 'Походы, PvP и рейды')
    ].join('');
    return `<article class="hero-card reveal" tabindex="0">
      <div class="hero-photo">
        ${h.image
          ? `<img src="${BM.esc(h.image)}" alt="${BM.esc(h.name)}" loading="lazy" onerror="this.remove()">`
          : ''}
        <span class="hero-rarity ${RARITY_CLASS[h.rarity] || 'common'}">${BM.esc(h.rarity || 'Обычный')}</span>
        <div class="hero-hover">
          <span class="hero-hover-gen">Поколение ${BM.esc(h.generation)}</span>
          <p>${BM.esc(h.quote || h.description)}</p>
        </div>
      </div>
      <div class="hero-content">
        <div class="hero-name">${BM.esc(h.name)}</div>
        <div class="hero-role">${BM.esc(h.role)} · Поколение ${BM.esc(h.generation)}</div>
        <p class="hero-desc">${BM.esc(h.description)}</p>

        ${h.useful ? `<div class="hero-useful"><span class="label">Где полезен</span><p>${BM.esc(h.useful)}</p></div>` : ''}

        <div class="power">
          <div class="power-label"><span>Полезность на ловушке</span><span>${h.power}/100</span></div>
          <div class="power-bar"><div class="power-fill" style="width:${Math.max(0, Math.min(100, h.power))}%"></div></div>
        </div>

        ${skills ? `<div class="hero-skills"><span class="label">Навыки · 6</span>${skills}</div>` : ''}

        ${h.fragments ? `<details class="hero-frags">
          <summary>Как получить фрагменты</summary>
          <p>${BM.esc(h.fragments)}</p>
        </details>` : ''}
      </div>
    </article>`;
  }

  function render() {
    const order = ['I', 'II', 'III', 'IV', 'V'];
    const gens = filter ? [filter] : order;
    genDesktop.innerHTML = gens.map((gen) => {
      const list = heroes.filter((h) => h.generation === gen);
      if (!list.length) return '';
      return `<div class="gen-block mb-4">
        <div class="gen-intro">
          <div class="gen-letter">${gen}</div>
          <div>
            <h2 style="font-size:1.25rem">Поколение ${gen}</h2>
            <div class="gen-desc">${GEN_INFO[gen] || ''}</div>
          </div>
        </div>
        <div class="hero-grid">${list.map(card).join('')}</div>
      </div>`;
    }).join('');

    if (!genDesktop.innerHTML) {
      genDesktop.innerHTML = '<div class="empty-state">В этом поколении пока нет записей</div>';
    }
    BM.reveal();
  }

  tabs?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-gen]');
    if (!btn) return;
    filter = btn.dataset.gen;
    tabs.querySelectorAll('.gen-tab').forEach((el) => el.classList.toggle('active', el === btn));
    history.replaceState(null, '', filter ? `/bmgla63/heroes?gen=${filter}` : '/bmgla63/heroes');
    render();
  });

  try {
    const data = await BM.api('/bmgla63/api/heroes');
    heroes = data.heroes || [];
    tabs?.querySelectorAll('.gen-tab').forEach((el) => el.classList.toggle('active', el.dataset.gen === filter));
    render();
  } catch (err) {
    genDesktop.innerHTML = `<div class="empty-state">Не удалось загрузить героев: ${BM.esc(err.message)}</div>`;
  }
})();
