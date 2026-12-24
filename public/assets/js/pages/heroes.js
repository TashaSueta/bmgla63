/* Герои по поколениям */
(async function () {
  await BM.ready;

  const grid = document.getElementById('heroGrid');
  const tabs = document.getElementById('genTabs');
  const genDesktop = document.getElementById('genDesktop');
  let heroes = [];
  let filter = BM.param('gen') || '';

  const GEN_INFO = {
    I: 'Первое поколение. Застали первую метель, построили станцию и научились считать уголь точнее, чем календарь.',
    II: 'Второе поколение. Выросли под вой ветра: держат связь, чинят обшивку и верят, что южный выход существует.',
    III: 'Третье поколение. Не видели мира без снега. Слышат то, чего не слышат приборы, и придумывают игры, чтобы не сойти с ума.'
  };

  function card(h) {
    return `<article class="hero-card reveal">
      <div class="hero-photo">
        ${h.image
          ? `<img src="${BM.esc(h.image)}" alt="${BM.esc(h.name)}" loading="lazy" onerror="this.remove()">`
          : ''}
        <span class="hero-element">${BM.esc(h.element)}</span>
      </div>
      <div class="hero-content">
        <div class="hero-name">${BM.esc(h.name)}</div>
        <div class="hero-role">${BM.esc(h.role)} · Поколение ${BM.esc(h.generation)}</div>
        ${h.quote ? `<div class="hero-quote">«${BM.esc(h.quote)}»</div>` : ''}
        <p class="hero-desc">${BM.esc(h.description)}</p>
        <div class="power">
          <div class="power-label"><span>Полезность на морозе</span><span>${h.power}/100</span></div>
          <div class="power-bar"><div class="power-fill" style="width:${Math.max(0, Math.min(100, h.power))}%"></div></div>
        </div>
      </div>
    </article>`;
  }

  function render() {
    const gens = filter ? [filter] : ['I', 'II', 'III'];
    genDesktop.innerHTML = gens.map((gen) => {
      const list = heroes.filter((h) => h.generation === gen);
      if (!list.length) return '';
      return `<div class="mb-4">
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
    grid.innerHTML = '';
    BM.reveal();
  }

  tabs.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-gen]');
    if (!btn) return;
    filter = btn.dataset.gen;
    tabs.querySelectorAll('.gen-tab').forEach((el) => el.classList.toggle('active', el === btn));
    history.replaceState(null, '', filter ? `/heroes?gen=${filter}` : '/heroes');
    render();
  });

  try {
    const data = await BM.api('/api/heroes');
    heroes = data.heroes || [];
    tabs.querySelectorAll('.gen-tab').forEach((el) => el.classList.toggle('active', el.dataset.gen === filter));
    render();
  } catch (err) {
    genDesktop.innerHTML = `<div class="empty-state">Не удалось загрузить героев: ${BM.esc(err.message)}</div>`;
  }
})();
