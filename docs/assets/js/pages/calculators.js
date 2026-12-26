/* =====================================================================
   Страница «Посчитаем за вас» → «Калькулятор на ловушку медведя».
   Расчёты выполняет bear-calc.js (BMCalcBear), здесь — интерфейс.
   ===================================================================== */
(function () {
  'use strict';

  const M = window.BMCalcBear;
  const $ = (id) => document.getElementById(id);
  const fmt = (n) => Math.round(n).toLocaleString('ru-RU');
  const clampInt = (value, min, max) => {
    const n = Math.floor(Number(value));
    if (!Number.isFinite(n)) return min;
    return Math.min(max, Math.max(min, n));
  };

  /* ---------- данные героев ----------
     gen — поколение, own — комментарий для своего сбора.
     Картинки есть только у части героев: остальным показываем инициалы. */
  const HEROES = [
    { name: 'Клорис', gen: 1, own: 'Ресурсные навыки. Боевого усиления для Мишки нет.' },
    { name: 'Наталия', gen: 1, img: '/bmgla63/assets/img/heroes/gen-1-natalia.webp', own: 'Полезна как пехотный герой собственного сбора благодаря атакующим 2–3 навыкам.' },
    { name: 'Юджин', gen: 1, own: 'Ресурсные навыки. Боевого усиления для Мишки нет.' },
    { name: 'Бахити', gen: 1, own: 'Для собственного сбора используется как стрелок, а не на другой позиции.' },
    { name: 'Со-юн', gen: 1, own: 'Полезнее для вступления первым героем, чем как основной герой собственного сбора.' },
    { name: 'Чарли', gen: 1, own: 'Ресурсные навыки. Боевого усиления для Мишки нет.' },
    { name: 'Джассер', gen: 1, own: 'Сильнее как первый герой при вступлении. Для собственного сбора есть более подходящие герои по позиции.' },
    { name: 'Джесси', gen: 1, own: 'Сильнее как первый герой при вступлении. Для собственного сбора есть более подходящие герои по позиции.' },
    { name: 'Джеронимо', gen: 1, img: '/bmgla63/assets/img/heroes/gen-1-jeronimo.webp', own: 'Сильный пехотный герой собственного сбора.' },
    { name: 'Джина', gen: 1, own: 'Навыки про выносливость и скорость охоты, а не про урон по Мишке.' },
    { name: 'Молли', gen: 1, img: '/bmgla63/assets/img/heroes/gen-1-molly.webp', own: 'Подходит как герой копейщиков собственного сбора.' },
    { name: 'Зинман', gen: 1, img: '/bmgla63/assets/img/heroes/gen-1-zinman.webp', own: 'Для Мишки уступает профильным героям этой позиции.' },
    { name: 'Лин Сюэ', gen: 1, own: 'Экспедиционные навыки не дают нужного набора бонусов для собственного сбора на Мишку.' },
    { name: 'Лумак Бокан', gen: 1, own: 'Защитные и походные бонусы не дают нужного урона по Мишке.' },
    { name: 'Патрик', gen: 1, own: 'Для собственного сбора уступает профильным копейщикам.' },
    { name: 'Сергей', gen: 1, own: 'Защитный герой: может заполнить слот пехоты, если нет Наталии и Джеронимо.' },
    { name: 'Смит', gen: 1, own: 'Ресурсный герой. Боевого усиления для Мишки нет.' },
    { name: 'Флинт', gen: 2, img: '/bmgla63/assets/img/heroes/gen-2-flint.webp', own: 'Сильный пехотный герой собственного сбора.' },
    { name: 'Филли', gen: 2, img: '/bmgla63/assets/img/heroes/gen-2-philly.webp', own: 'Подходит как герой копейщиков собственного сбора.' },
    { name: 'Алонсо', gen: 2, img: '/bmgla63/assets/img/heroes/gen-2-alonso.webp', own: 'Сильный стрелок собственного сбора.' },
    { name: 'Логан', gen: 3, img: '/bmgla63/assets/img/heroes/gen-3-logan.webp', own: 'Защитный пехотный герой. Для урона по Мишке Флинт и Джеронимо полезнее.' },
    { name: 'Миа', gen: 3, img: '/bmgla63/assets/img/heroes/gen-3-mia.webp', own: 'Сильный герой копейщиков собственного сбора.' },
    { name: 'Грег', gen: 3, img: '/bmgla63/assets/img/heroes/gen-3-greg.webp', own: 'Хороший стрелок, но в собственном сборе Алонсо обычно приоритетнее.' },
    { name: 'Ахмос', gen: 4, img: '/bmgla63/assets/img/heroes/gen-4-ahmose.webp', own: 'Ситуативный пехотный герой; сравните с Флинтом и Джеронимо.' },
    { name: 'Рейна', gen: 4, img: '/bmgla63/assets/img/heroes/gen-4-reina.webp', own: 'Подходит для собственного сбора; сравните с Мией.' },
    { name: 'Линн', gen: 4, img: '/bmgla63/assets/img/heroes/gen-4-lynn.webp', own: 'Подходит для собственного сбора с упором на стрелков.' },
    { name: 'Гектор', gen: 5, img: '/bmgla63/assets/img/heroes/gen-5-hector.webp', own: 'Подходит для собственного сбора.' },
    { name: 'Нора', gen: 5, img: '/bmgla63/assets/img/heroes/gen-5-norah.webp', own: 'Тестовый вариант копейщиков в сборе: третий навык периодически усиливает весь отряд.' },
    { name: 'Гвен', gen: 5, img: '/bmgla63/assets/img/heroes/gen-5-gwen.webp', own: 'Сильный стрелок собственного сбора; сравнивайте с Линн и Алонсо по прокачке.' }
  ];

  /* Кто уместен в своём сборе на каждую позицию: [пехота, копейщики, стрелки]. */
  const ROLES = {
    1: [['Джеронимо', 'Наталия', 'Сергей'], ['Молли'], ['Бахити']],
    2: [['Флинт', 'Джеронимо', 'Наталия'], ['Филли', 'Молли'], ['Алонсо', 'Бахити']],
    3: [['Флинт', 'Джеронимо', 'Наталия'], ['Миа', 'Филли', 'Молли'], ['Алонсо', 'Грег', 'Бахити']],
    4: [['Джеронимо', 'Наталия', 'Флинт', 'Ахмос'], ['Миа', 'Рейна', 'Филли', 'Молли'], ['Алонсо', 'Линн', 'Грег', 'Бахити']],
    5: [['Гектор', 'Джеронимо', 'Наталия', 'Флинт', 'Ахмос'], ['Миа', 'Рейна', 'Нора', 'Филли', 'Молли'], ['Гвен', 'Алонсо', 'Линн', 'Грег', 'Бахити']]
  };
  const SLOT_NAMES = ['пехоты', 'копейщиков', 'стрелков'];
  const SLOT_TITLES = ['Пехота', 'Копейщик', 'Стрелок'];

  /* Пропорции: без «тестовых» вариантов, с добавленным 80/10/10. */
  const RATIOS = [
    { value: 'auto', label: 'Авто' },
    { value: '80,10,10', label: '80/10/10' },
    { value: '10,30,60', label: '10/30/60' },
    { value: '20,20,60', label: '20/20/60' },
    { value: '10,20,70', label: '10/20/70' },
    { value: '10,15,75', label: '10/15/75' },
    { value: '10,10,80', label: '10/10/80' },
    { value: '5,5,90', label: '5/5/90' },
    { value: '1,4,95', label: '1/4/95' },
    { value: '0,0,100', label: '100% стрелков' }
  ];

  const DEFAULT_CAP = 125000;

  const state = {
    n: 5,
    capBase: DEFAULT_CAP,
    source: 'actual',
    cyrille: 0,
    caps: Array(8).fill(''),
    ratio: 'auto',
    policy: 'keep',
    gen: 5,
    heroes: ['', '', '']
  };

  const heroByName = (name) => HEROES.find((h) => h.name === name);
  const armyOf = () => [$('tInf'), $('tLan'), $('tMar')].map((el) => clampInt(el.value || 0, 0, 1e9));

  /* ---------- вместимость ---------- */
  function capacityInfo() {
    const base = clampInt($('cap').value || 0, 0, 1e9);
    const bonus = state.source === 'normal' ? state.cyrille * 3000 : 0;
    const cap = base + bonus;
    const valid = base > 0;
    return { base, bonus, cap, valid };
  }

  function marchCaps(capInfo) {
    return Array.from({ length: state.n }, (_, i) => {
      const raw = String(state.caps[i] || '').trim();
      if (!raw) return capInfo.cap;
      const value = clampInt(raw, 0, 1e9);
      if (value <= 0) return capInfo.cap;
      return value + (state.source === 'normal' ? state.cyrille * 3000 : 0);
    });
  }

  /* ---------- отрисовка управления ---------- */

  function renderMarchButtons() {
    const box = $('marchCount');
    if (!box) return;
    box.innerHTML = Array.from({ length: 8 }, (_, i) => i + 1)
      .map((n) => `<button type="button" class="${n === state.n ? 'is-on' : ''}" data-march="${n}" aria-pressed="${n === state.n}">${n}</button>`)
      .join('');
  }

  function renderMarchCaps() {
    const box = $('marchCaps');
    if (!box) return;
    box.innerHTML = Array.from({ length: 8 }, (_, i) => {
      const hidden = i >= state.n;
      return `<label class="calc-field calc-field--tight"${hidden ? ' hidden' : ''}>
        <span>Марш ${i + 1}</span>
        <input class="input calc-input" type="number" inputmode="numeric" min="1" max="1000000000" step="1"
               placeholder="${fmt(clampInt($('cap').value || DEFAULT_CAP, 1, 1e9))}" data-cap="${i}" value="${state.caps[i] || ''}">
      </label>`;
    }).join('');
  }

  function renderChips() {
    const box = $('ratioChips');
    if (!box) return;
    box.innerHTML = RATIOS.map(
      (r) =>
        `<button type="button" class="calc-chip${r.value === state.ratio ? ' is-on' : ''}" data-ratio="${r.value}" aria-pressed="${r.value === state.ratio}">${r.label}</button>`
    ).join('');
  }

  const initials = (name) => name.replace(/[^А-ЯЁа-яё ]/g, '').trim().slice(0, 1).toUpperCase();

  function heroAvatar(hero) {
    if (hero?.img) return `<span class="calc-hero-ava"><img src="${hero.img}" alt="" loading="lazy"></span>`;
    return `<span class="calc-hero-ava calc-hero-ava--empty" aria-hidden="true">${hero ? initials(hero.name) : '?'}</span>`;
  }

  function renderHeroSlots() {
    const box = $('heroSlots');
    if (!box) return;
    const pool = HEROES.filter((h) => h.gen <= state.gen);
    box.innerHTML = SLOT_TITLES.map((title, i) => {
      const current = state.heroes[i];
      const hero = heroByName(current);
      const options = ['<option value="">Выберите героя</option>']
        .concat(pool.map((h) => `<option value="${h.name}"${h.name === current ? ' selected' : ''}>${h.name}</option>`))
        .join('');
      return `<div class="calc-hero" data-slot="${i}">
        ${heroAvatar(hero)}
        <div class="calc-hero-body">
          <b>${title}</b>
          <small>свой сбор</small>
          <select class="select" data-hero="${i}" aria-label="Герой позиции «${title}»">${options}</select>
          <span class="calc-hero-mark" data-mark="${i}"></span>
        </div>
      </div>`;
    }).join('');
    paintHeroes();
  }

  function paintHeroes() {
    const rows = ROLES[state.gen] || ROLES[5];
    state.heroes.forEach((name, i) => {
      const mark = document.querySelector(`[data-mark="${i}"]`);
      if (!mark) return;
      const hero = heroByName(name);
      if (!hero) {
        mark.className = 'calc-hero-mark';
        mark.textContent = '';
        return;
      }
      const good = (rows[i] || []).includes(name);
      mark.className = `calc-hero-mark ${good ? 'is-good' : 'is-bad'}`;
      mark.textContent = good ? '✓ подходит' : '✕ не подходит';
      mark.title = good ? hero.own : `Герой полезен на другой позиции. ${hero.own}`;
    });

    const status = $('heroStatus');
    if (!status) return;
    const chosen = state.heroes.filter(Boolean);
    const dup = new Set(chosen).size !== chosen.length;
    const bad = state.heroes.some((name, i) => name && !(rows[i] || []).includes(name));
    if (dup) {
      status.className = 'calc-note calc-note--warn';
      status.textContent = 'Один и тот же герой выбран дважды — для своего сбора нужны три разных героя.';
    } else if (!chosen.length) {
      status.className = 'calc-note';
      status.textContent = 'Герои не выбраны. На расчёт войск это не влияет — подсказка только для своего сбора.';
    } else if (bad) {
      const wrong = state.heroes.find((name, i) => name && !(rows[i] || []).includes(name));
      const hero = heroByName(wrong);
      status.className = 'calc-note calc-note--warn';
      status.textContent = `${wrong} не лучший выбор на этой позиции. ${hero ? hero.own : ''}`;
    } else {
      status.className = 'calc-note calc-note--ok';
      status.textContent = chosen.length === 3 ? 'Тройка героев собрана по позициям.' : 'Герои на своих позициях.';
    }
  }

  /* ---------- расчёт ---------- */

  function render() {
    const army = armyOf();
    const n = state.n;
    const capInfo = capacityInfo();

    /* шапка вместимости */
    const info = $('capacityInfo');
    if (info) {
      if (!capInfo.valid) {
        info.className = 'calc-note calc-note--warn';
        info.textContent = 'Укажите вместимость одного марша — целое число больше нуля.';
      } else {
        const caps = marchCaps(capInfo);
        const differ = caps.some((c) => c !== capInfo.cap);
        info.className = 'calc-note';
        info.textContent = differ
          ? `Вместимость маршей: ${caps.map((c, i) => `${i + 1} — ${fmt(c)}`).join(' · ')} · всего ${fmt(M.sum(caps))} войск.`
          : `${fmt(capInfo.cap)} войск на марш${capInfo.bonus ? ` (обычная ${fmt(capInfo.base)} + Сирилль ${fmt(capInfo.bonus)})` : ''} · для ${n} полных маршей нужно ${fmt(capInfo.cap * n)} войск.`;
      }
    }

    if (!capInfo.valid) {
      $('ratioPreview').textContent = 'Введите корректную вместимость, чтобы увидеть раскладку.';
      showEmpty(`Введите вместимость марша.`);
      return;
    }

    const caps = marchCaps(capInfo);
    const total = M.sum(army);
    if (!total) {
      const preview = $('ratioPreview');
      if (preview) preview.textContent = 'Введите войска — калькулятор сразу покажет раскладку по маршам.';
      showEmpty('Пока нечего распределять: введите количество войск.');
      return;
    }

    let plan;
    try {
      plan = M.plan(army, caps, state.ratio, state.policy, capInfo.cap);
    } catch (err) {
      $('ratioPreview').textContent = 'Не получилось распределить войска с этими настройками.';
      showEmpty(`Ошибка расчёта: ${err.message}.`);
      return;
    }

    preview(plan, army, caps, capInfo);
    renderResult(plan, army, caps);
  }

  function preview(plan, army, caps, capInfo) {
    const box = $('ratioPreview');
    if (!box) return;
    const scheme = plan.r.join('/');
    const target = M.partsOf(capInfo.cap, plan.r);
    const full = plan.rows.filter((row, i) => M.sum(row) === caps[i]).length;
    const parts = [
      `Схема ${scheme}`,
      `полный марш: ${fmt(target[0])} / ${fmt(target[1])} / ${fmt(target[2])} (п / к / с)`,
      `полных маршей: ${full} из ${plan.rows.length}`,
      `отправляем ${fmt(plan.used)} из ${fmt(M.sum(army))} войск`
    ];
    box.className = 'calc-note';
    box.textContent = parts.join(' · ') + '.';
  }

  function showEmpty(message) {
    ['sumUsed', 'sumAll', 'sumLeft'].forEach((id) => (($(id).textContent = '0')));
    $('sumScheme').textContent = '—';
    $('sumWhy').className = 'calc-note';
    $('sumWhy').textContent = message;
    $('marchesList').innerHTML = '';
  }

  function renderResult(plan, army, caps) {
    $('sumUsed').textContent = fmt(plan.used);
    $('sumAll').textContent = fmt(M.sum(army));
    $('sumLeft').textContent = fmt(plan.left);
    $('sumScheme').textContent = plan.r.join('/');

    const actual = M.realRatio(plan.allocated);
    const diff = actual.split('/').some((v, i) => Math.abs(Number(v) - plan.r[i]) > 1.1);
    const lacking = plan.targets
      .map((need, i) => (need > army[i] ? `${SLOT_TITLES[i].toLowerCase()} не хватает ${fmt(need - army[i])}` : null))
      .filter(Boolean);

    const why = $('sumWhy');
    const lines = [];
    if (state.policy === 'keep') {
      lines.push(`Пропорция ${plan.r.join('/')} сохраняется в каждом марше, поэтому марши могут остаться неполными.`);
    } else if (state.policy === 'priority') {
      lines.push(`Первый марш заполняется первым, остаток делится между остальными по схеме ${plan.r.join('/')}.`);
    } else {
      lines.push(`Марши заполняются максимально; фактическая общая пропорция — ${actual}.`);
    }
    if (diff && state.policy === 'fill') lines.push('Пропорция сдвинулась из-за ограниченного запаса отдельных типов войск.');
    if (plan.variable) lines.push('Учтена разная вместимость маршей.');
    if (lacking.length) lines.push(`Для полного заполнения всех маршей по схеме: ${lacking.join(', ')}.`);
    why.className = 'calc-note';
    why.textContent = lines.join(' ');

    $('marchesList').innerHTML = plan.rows
      .map((row, i) => {
        const used = M.sum(row);
        const rowRatio = M.realRatio(row);
        const full = used === caps[i];
        return `<div class="calc-march${full ? ' is-full' : ''}">
          <div class="calc-march-head">
            <b>Марш ${i + 1}${i === 0 ? '<em class="calc-march-own">свой сбор</em>' : ''}</b>
            <span>${fmt(used)} / ${fmt(caps[i])}</span>
          </div>
          <small class="calc-march-ratio">фактическое соотношение ${rowRatio}</small>
          <div class="calc-troops">
            <div><small>Пехота</small><b>${fmt(row[0])}</b></div>
            <div><small>Копейщики</small><b>${fmt(row[1])}</b></div>
            <div><small>Стрелки</small><b>${fmt(row[2])}</b></div>
          </div>
          <button class="btn btn-ghost btn-sm calc-march-copy" type="button" data-copy="${i}">Копировать марш</button>
        </div>`;
      })
      .join('');
  }

  function planText() {
    return Array.from(document.querySelectorAll('.calc-march'))
      .map((card, i) => {
        const numbers = Array.from(card.querySelectorAll('.calc-troops b')).map((el) => el.textContent);
        const head = card.querySelector('.calc-march-head span').textContent;
        return `Марш ${i + 1}. П/К/С: ${numbers.join('/')} (${head})`;
      })
      .join('\n');
  }

  async function copyText(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      BM.toast(label);
    } catch {
      BM.toast('Не удалось скопировать — выделите текст вручную', 'err');
    }
  }

  /* ---------- события ---------- */

  function bind() {
    renderMarchButtons();
    renderMarchCaps();
    renderChips();
    renderHeroSlots();

    $('marchCount').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-march]');
      if (!btn) return;
      state.n = clampInt(btn.dataset.march, 1, 8);
      renderMarchButtons();
      renderMarchCaps();
      render();
    });

    $('ratioChips').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ratio]');
      if (!btn) return;
      state.ratio = btn.dataset.ratio;
      renderChips();
      render();
    });

    $('policyRow').addEventListener('change', (e) => {
      if (!e.target.name || e.target.name !== 'policy') return;
      state.policy = e.target.value;
      render();
    });

    ['tInf', 'tLan', 'tMar', 'cap'].forEach((id) => $(id).addEventListener('input', () => {
      if (id === 'cap') renderMarchCaps();
      render();
    }));

    $('capSource').addEventListener('change', () => {
      state.source = $('capSource').value;
      $('cyrilleField').hidden = state.source !== 'normal';
      renderMarchCaps();
      render();
    });

    $('cyrilleLevel').addEventListener('change', () => {
      state.cyrille = clampInt($('cyrilleLevel').value, 0, 10);
      render();
    });

    $('marchCaps').addEventListener('input', (e) => {
      const input = e.target.closest('[data-cap]');
      if (!input) return;
      state.caps[Number(input.dataset.cap)] = input.value;
      render();
    });

    $('gen').addEventListener('change', () => {
      state.gen = clampInt($('gen').value, 1, 5);
      /* герой из старшего поколения больше недоступен — снимаем выбор */
      state.heroes = state.heroes.map((name) => {
        const hero = heroByName(name);
        return hero && hero.gen <= state.gen ? name : '';
      });
      renderHeroSlots();
    });

    $('heroSlots').addEventListener('change', (e) => {
      const select = e.target.closest('[data-hero]');
      if (!select) return;
      state.heroes[Number(select.dataset.hero)] = select.value;
      const slot = select.closest('.calc-hero');
      if (slot) {
        const hero = heroByName(select.value);
        slot.querySelector('.calc-hero-ava').outerHTML = heroAvatar(hero);
      }
      paintHeroes();
    });

    $('marchesList').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-copy]');
      if (!btn) return;
      const card = btn.closest('.calc-march');
      const numbers = Array.from(card.querySelectorAll('.calc-troops b')).map((el) => el.textContent);
      const head = card.querySelector('.calc-march-head span').textContent;
      copyText(`Марш ${Number(btn.dataset.copy) + 1}. П/К/С: ${numbers.join('/')} (${head})`, 'Марш скопирован');
    });

    $('calcCopyPlan').addEventListener('click', () => {
      const text = planText();
      if (!text) return BM.toast('Сначала введите войска', 'err');
      copyText(`Медведь. П/К/С = пехота/копейщики/стрелки.\n${text}`, 'План скопирован');
    });

    $('calcReset').addEventListener('click', () => {
      state.n = 5;
      state.ratio = 'auto';
      state.policy = 'keep';
      state.source = 'actual';
      state.cyrille = 0;
      state.caps = Array(8).fill('');
      state.heroes = ['', '', ''];
      ['tInf', 'tLan', 'tMar'].forEach((id) => ($(id).value = '0'));
      $('cap').value = String(DEFAULT_CAP);
      $('capSource').value = 'actual';
      $('cyrilleField').hidden = true;
      document.querySelector('input[name="policy"][value="keep"]').checked = true;
      renderMarchButtons();
      renderMarchCaps();
      renderChips();
      renderHeroSlots();
      render();
    });
  }

  if (document.getElementById('bear-calculator')) {
    bind();
    render();
  }
})();
