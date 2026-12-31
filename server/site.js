/**
 * Конструктор сайта: разделы меню, блоки главной, тексты и кнопки.
 * Всё хранится в SQLite и редактируется из админ-панели (раздел «Редактор сайта»).
 */
import { all, get, run, nowIso } from './db.js';
import { seedOnce } from './seed-log.js';

/* ---------- значения по умолчанию ---------- */

export const DEFAULT_SECTIONS = [
  /* меню в шапке */
  { key: 'nav-calculators', kind: 'nav', title: 'Посчитаем за вас', href: '/calculators', inNav: 1, visible: 1, sortOrder: 5, builtin: 1 },
  { key: 'nav-home', kind: 'nav', title: 'Главная', href: '/', inNav: 1, visible: 1, sortOrder: 10, builtin: 1 },
  { key: 'nav-library', kind: 'nav', title: 'Библиотека игр', href: '/library', inNav: 1, visible: 1, sortOrder: 20, builtin: 1 },
  { key: 'nav-news', kind: 'nav', title: 'Новости', href: '/news', inNav: 1, visible: 1, sortOrder: 30, builtin: 1 },
  { key: 'nav-guides', kind: 'nav', title: 'Гайды и ивенты', href: '/guides', inNav: 1, visible: 1, sortOrder: 40, builtin: 1 },
  { key: 'nav-heroes', kind: 'nav', title: 'Герои', href: '/heroes', inNav: 1, visible: 1, sortOrder: 50, builtin: 1 },
  { key: 'nav-administration', kind: 'nav', title: 'Администрация', href: '/administration', inNav: 1, visible: 1, sortOrder: 60, builtin: 1 },
  { key: 'nav-contacts', kind: 'nav', title: 'Контакты', href: '/contacts', inNav: 1, visible: 1, sortOrder: 70, builtin: 1 },

  /* блоки главной страницы */
  {
    key: 'recent', kind: 'block', title: 'Недавно играли', eyebrow: 'Ваша смена',
    linkHref: '/account#history', linkLabel: 'Вся история →',
    visible: 1, sortOrder: 10, builtin: 1
  },
  {
    key: 'news', kind: 'block', title: 'Новости дня', eyebrow: 'Станция жива',
    subtitle: 'Обновления игры, ивенты и заметки команды — коротко и по делу.',
    linkHref: '/news', linkLabel: 'Все новости →',
    visible: 1, sortOrder: 20, builtin: 1
  },
  {
    key: 'guides-new', kind: 'block', title: 'Недавно добавленные гайды', eyebrow: 'Свежие гайды и ивенты',
    subtitle: 'Инструкции и события, которые появились на станции последними. Гайды можно добавлять в избранное.',
    linkHref: '/guides', linkLabel: 'Все гайды →',
    visible: 1, sortOrder: 30, builtin: 1
  },
  {
    key: 'promo', kind: 'block', title: '', eyebrow: '',
    visible: 1, sortOrder: 100, builtin: 1
  },
  {
    key: 'chat', kind: 'block', title: 'Чат станции', eyebrow: 'Живой эфир',
    subtitle: 'Пишут реальные выжившие: можно спросить совета, найти напарника или просто погреться у экрана.',
    visible: 1, sortOrder: 90, builtin: 1
  },
  {
    key: 'collections', kind: 'block', title: 'Подборки', eyebrow: '',
    subtitle: 'Быстрый вход в библиотеку по настроению и жанру.',
    visible: 1, sortOrder: 60, builtin: 1
  },
  {
    key: 'featured', kind: 'block', title: 'Рекомендуем', eyebrow: 'Выбор редакции',
    subtitle: 'Три игры, с которых стоит начать знакомство со станцией.',
    linkHref: '/library?section=featured', linkLabel: 'Все рекомендации →',
    visible: 1, sortOrder: 70, builtin: 1
  },
  {
    key: 'popular', kind: 'block', title: 'Популярные игры', eyebrow: 'Сейчас играют',
    subtitle: 'Самые запускаемые игры платформы. Все работают в браузере — на компьютере и на телефоне.',
    linkHref: '/library?sort=popular', linkLabel: 'Библиотека игр →',
    visible: 1, sortOrder: 80, builtin: 1
  }
];

export const DEFAULT_TEXTS = [
  /* логотип и подвал */
  { key: 'site.title', label: 'Название в логотипе', page: 'Логотип', value: 'Белая мгла' },
  { key: 'site.sub', label: 'Подпись в логотипе', page: 'Логотип', value: 'выживание' },
  { key: 'footer.about', label: 'О платформе (подвал)', page: 'Подвал', kind: 'textarea', value: 'Платформа браузерных игр вселенной «Белой мглы». Играйте без установки — прямо в браузере, на компьютере и телефоне.' },
  { key: 'footer.status1', label: 'Строка статуса 1', page: 'Подвал', value: 'Температура за бортом: −41 °C' },
  { key: 'footer.status2', label: 'Строка статуса 2', page: 'Подвал', value: 'Топка работает: 24/7' },
  { key: 'footer.status3', label: 'Строка статуса 3', page: 'Подвал', value: 'Смена: круглосуточная' },
  { key: 'footer.copy', label: 'Копирайт ({year} — год)', page: 'Подвал', value: '«Белая мгла: Выживание» — игровая платформа и помощь по станции. Все игры запускаются в браузере.' },

  /* главная */
  { key: 'home.eyebrow', label: 'Надзаголовок первого экрана', page: 'Главная', value: 'игровая платформа · библиотека игр · помощь' },
  { key: 'home.title1', label: 'Первое слово названия', page: 'Главная', value: 'Белая' },
  { key: 'home.title2', label: 'Второе слово названия (контур)', page: 'Главная', value: 'мгла' },
  { key: 'home.script', label: 'Название: рукописная часть', page: 'Главная', value: 'выживание' },
  { key: 'home.help', label: 'Название: акцентное слово', page: 'Главная', value: 'помощь' },
  { key: 'home.lead', label: 'Описание на первом экране', page: 'Главная', kind: 'textarea', value: 'Свирепая метель прошлась по планете и оставила после себя руины. Зажгите топку, соберите людей — а мы поможем разобраться: гайды, ответы администрации и игры прямо в браузере, без установки и регистрации.' },
  { key: 'home.recommend', label: 'Строка рекомендации', page: 'Главная', value: 'Загружаем рекомендацию…' },
  { key: 'home.radio.title', label: 'Радио: подпись блока', page: 'Главная', value: 'Радио онлайн' },
  { key: 'home.radio.hint', label: 'Радио: подсказка', page: 'Главная', value: 'Поток может не работать в вашей сети — выберите другую станцию' },
  { key: 'home.stat.games', label: 'Статистика: игры', page: 'Главная', value: 'игр в библиотеке' },
  { key: 'home.stat.users', label: 'Статистика: пользователи', page: 'Главная', value: 'выживших на станции' },
  { key: 'home.stat.temp', label: 'Статистика: температура', page: 'Главная', value: 'средняя температура' },
  { key: 'home.promo.smile', label: 'Промо: смайлик', page: 'Главная', value: '👌' },
  { key: 'home.promo.title', label: 'Промо: заголовок', page: 'Главная', value: 'Зарегистрируйся на данном сайте' },
  { key: 'home.promo.text', label: 'Промо: текст', page: 'Главная', kind: 'textarea', value: 'Зарегистрируйся на данном сайте, чтобы добавлять в избранное гайды (информацию по ивентам и др.) и игры — они сохранятся в личном кабинете.' },
  { key: 'home.promo.cta', label: 'Промо: текст кнопки', page: 'Главная', value: 'Создать аккаунт' },
  { key: 'home.promo.cta2', label: 'Промо: вторая кнопка', page: 'Главная', value: 'Войти' },
  { key: 'home.chat.placeholder', label: 'Чат: поле ввода', page: 'Главная', value: 'Написать в чат станции…' },
  { key: 'home.chat.send', label: 'Чат: кнопка отправки', page: 'Главная', value: 'Отправить' },
  { key: 'home.chat.guest', label: 'Чат: текст для гостей', page: 'Главная', value: 'Писать в чат могут только зарегистрированные выжившие. Войдите или создайте аккаунт — это займёт минуту.' },
  { key: 'home.chat.empty', label: 'Чат: пустой чат', page: 'Главная', value: 'Пока тихо. Напишите первое сообщение — и станция ответит.' },
  { key: 'home.daily.title', label: 'Новости дня: заголовок', page: 'Главная', value: 'Новости дня' },
  { key: 'home.daily.author', label: 'Новости дня: автор', page: 'Главная', value: '[EMP]Sofi' },
  { key: 'home.daily.text', label: 'Новости дня: стихотворение', page: 'Главная', kind: 'textarea',
    value: 'Наступает Новый год,' + '\n' +
      'Что же он нам принесёт?' + '\n' +
      'Ёлку, свечи и хлопушки,' + '\n' +
      'Разноцветные игрушки!' + '\n' +
      'Смех, веселье, кутерьму,' + '\n' +
      'Любовь, сказку, тишину!' + '\n' +
      'Главное же мир в душе,' + '\n' +
      'А не Порше в гараже!' + '\n' +
      'Все, друзья, Вы оглянитесь,' + '\n' +
      'С близкими Вы помиритесь,' + '\n' +
      'И шампусик открывайте,' + '\n' +
      'По бокалам разливайте!' + '\n' +
      'Новый год, встречайте Вы!' + '\n' +
      'Вместе все, без суеты!' + '\n' +
      'Мы желаем только счастья!' + '\n' +
      'Пусть обходят Вас ненастья!' + '\n' +
      'Поздравляем Вас Друзья!' + '\n' +
      'Зефирка, Дерзкий, Нат и Я!' },
  { key: 'home.ny.greet', label: 'Главная: поздравление с Новым годом', page: 'Главная', value: 'С наступающим Новым годом 63 гос!' },

  /* библиотека */
  { key: 'library.eyebrow', label: 'Надзаголовок', page: 'Библиотека игр', value: 'Каталог платформы' },
  { key: 'library.title', label: 'Заголовок страницы', page: 'Библиотека игр', value: 'Библиотека игр' },
  { key: 'library.lead', label: 'Описание страницы', page: 'Библиотека игр', kind: 'textarea', value: 'Здесь собраны все игры станции — включая мини-игры от Таши. Всё запускается прямо в браузере: без установки, регистрации и ожидания загрузки. Выберите жанр, найдите игру по названию или отсортируйте по популярности.' },

  /* новости */
  { key: 'news.eyebrow', label: 'Надзаголовок', page: 'Новости', value: 'Станция жива' },
  { key: 'news.title', label: 'Заголовок страницы', page: 'Новости', value: 'Новости и обновления' },
  { key: 'news.lead', label: 'Описание страницы', page: 'Новости', kind: 'textarea', value: 'Обновления «Белой мглы», ивенты и разборы патчей: коротко о том, что изменилось в игре.' },

  /* гайды */
  { key: 'guides.eyebrow', label: 'Надзаголовок', page: 'Гайды и ивенты', value: 'База знаний' },
  { key: 'guides.title', label: 'Заголовок страницы', page: 'Гайды и ивенты', value: 'Гайды и ивенты' },
  { key: 'guides.lead', label: 'Описание страницы', page: 'Гайды и ивенты', kind: 'textarea', value: 'Гайды по игре и разборы событий: топка, войска, лабиринт, остров и режимы «Белой мглы».' },

  /* герои */
  { key: 'heroes.eyebrow', label: 'Надзаголовок', page: 'Герои', value: 'Лор платформы' },
  { key: 'heroes.title', label: 'Заголовок страницы', page: 'Герои', value: 'Герои по поколениям' },
  { key: 'heroes.lead', label: 'Описание страницы', page: 'Герои', kind: 'textarea', value: 'Каждое поколение станции — свои люди, свои истории. Знакомьтесь с теми, кто держит топку.' },

  /* администрация */
  { key: 'administration.eyebrow', label: 'Надзаголовок', page: 'Администрация', value: 'Кто на смене' },
  { key: 'administration.title', label: 'Заголовок страницы', page: 'Администрация', value: 'Информация об администрации' },
  { key: 'administration.lead', label: 'Описание страницы', page: 'Администрация', kind: 'textarea', value: 'Команда, которая следит за станцией: правила, зоны ответственности и способы связаться.' },

  /* контакты */
  { key: 'contacts.eyebrow', label: 'Надзаголовок', page: 'Контакты', value: 'На связи' },
  { key: 'contacts.title', label: 'Заголовок страницы', page: 'Контакты', value: 'Контакты и поддержка' },
  { key: 'contacts.lead', label: 'Описание страницы', page: 'Контакты', kind: 'textarea', value: 'Вопрос по игре, идея раздела или проблема со входом — напишите нам, сообщение попадёт прямо в админ-панель.' }
];

export const DEFAULT_BUTTONS = [
  { slot: 'hero', label: 'Играть бесплатно', href: '/library', variant: 'primary', visible: 1, sortOrder: 10 },
  { slot: 'hero', label: 'Помощь и гайды', href: '/guides', variant: 'ember', visible: 1, sortOrder: 20 }
];

export const SECTION_KINDS = ['nav', 'page', 'block'];
export const BUTTON_SLOTS = ['hero', 'header'];
export const BUTTON_VARIANTS = ['primary', 'emerald', 'ember', 'outline', 'ghost'];

/* ---------- сериализация ---------- */

export const serializeSection = (row) => ({
  id: row.id,
  key: row.key,
  kind: row.kind,
  title: row.title,
  subtitle: row.subtitle || '',
  eyebrow: row.eyebrow || '',
  body: row.body || '',
  href: row.href || '',
  linkHref: row.link_href || '',
  linkLabel: row.link_label || '',
  visible: !!row.visible,
  inNav: !!row.in_nav,
  sortOrder: row.sort_order,
  builtin: !!row.builtin
});

export const serializeButton = (row) => ({
  id: row.id,
  slot: row.slot,
  label: row.label,
  href: row.href,
  variant: row.variant,
  visible: !!row.visible,
  sortOrder: row.sort_order
});

export const serializeText = (row) => ({
  key: row.key,
  label: row.label,
  page: row.page,
  kind: row.kind,
  value: row.value,
  sortOrder: row.sort_order,
  builtin: !!row.builtin
});

function groupButtons(rows) {
  const out = {};
  for (const slot of BUTTON_SLOTS) out[slot] = [];
  for (const row of rows) {
    const item = serializeButton(row);
    if (!out[item.slot]) out[item.slot] = [];
    out[item.slot].push(item);
  }
  return out;
}

/* ---------- чтение ---------- */

export function readSite({ includeHidden = false } = {}) {
  const sections = all('SELECT * FROM site_sections ORDER BY sort_order ASC, id ASC')
    .map(serializeSection)
    .filter((s) => includeHidden || s.visible);

  const texts = {};
  for (const row of all('SELECT key, value FROM site_texts')) texts[row.key] = row.value;

  const buttons = groupButtons(
    all('SELECT * FROM site_buttons ORDER BY sort_order ASC, id ASC')
      .filter((row) => includeHidden || row.visible)
  );

  return { sections, texts, buttons };
}

export function readSiteForAdmin() {
  return {
    sections: all('SELECT * FROM site_sections ORDER BY sort_order ASC, id ASC').map(serializeSection),
    texts: all('SELECT * FROM site_texts ORDER BY page ASC, sort_order ASC, key ASC').map(serializeText),
    buttons: all('SELECT * FROM site_buttons ORDER BY slot ASC, sort_order ASC, id ASC').map(serializeButton)
  };
}

/* ---------- наполнение по умолчанию ---------- */

const SEED_FLAG = 'site_seed_version';
const SEED_VERSION = '5';

/* старый текст-заглушка «Новостей дня» — по нему понимаем, что админ его ещё не правил */
const DAILY_PLACEHOLDER = 'Стихотворение дня появится здесь совсем скоро — автор уже пишет первую строку.';

/**
 * Разовые миграции конструктора. Каждая выполняется ровно один раз за жизнь базы:
 * дальше её отметка лежит в seed_log, поэтому обновление кода не трогает то,
 * что администратор уже настроил вручную.
 */
const MIGRATIONS = [
  /* добавляйте сюда новые шаги: { id: 'v6-...', run() { ... } } */

  /* новогоднее стихотворение дня от [EMP]Sofi вместо заглушки */
  {
    id: 'ny-poem-2026',
    run() {
      const poem = DEFAULT_TEXTS.find((t) => t.key === 'home.daily.text');
      if (!poem) return;
      const row = get('SELECT value FROM site_texts WHERE key = ?', poem.key);
      if (!row || row.value !== DAILY_PLACEHOLDER) return;
      run('UPDATE site_texts SET value = ?, kind = ? WHERE key = ?', poem.value, poem.kind || 'text', poem.key);
    }
  }
];

let sectionOrder = 100;
function insertSection(section) {
  const exists = get('SELECT id FROM site_sections WHERE key = ?', section.key);
  if (exists) return;
  sectionOrder += 10;
  run(
    `INSERT INTO site_sections (key, kind, title, subtitle, eyebrow, body, href, link_href, link_label,
      visible, in_nav, sort_order, builtin, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    section.key, section.kind || 'nav', section.title,
    section.subtitle || '', section.eyebrow || '', section.body || '',
    section.href || '', section.linkHref || '', section.linkLabel || '',
    section.visible === undefined ? 1 : (section.visible ? 1 : 0),
    section.inNav ? 1 : 0,
    section.sortOrder || sectionOrder, section.builtin ? 1 : 0, nowIso(), nowIso()
  );
}

function insertText(text, sortOrder) {
  if (get('SELECT 1 AS x FROM site_texts WHERE key = ?', text.key)) return;
  run(
    `INSERT INTO site_texts (key, label, page, kind, value, sort_order, builtin)
     VALUES (?, ?, ?, ?, ?, ?, 1)`,
    text.key, text.label, text.page, text.kind || 'text', text.value, sortOrder
  );
}

/**
 * Досеивание конструктора сайта при старте.
 * Добавляет только то, чего в базе ещё нет; изменённые и удалённые элементы
 * администратора не перезаписываются и не возвращаются.
 */
export function seedSite() {
  /* идемпотентные переименования ключей — только структура, без содержимого */
  for (const row of all("SELECT id, key FROM site_sections WHERE kind = 'nav' AND key NOT LIKE 'nav-%'")) {
    const candidate = `nav-${row.key}`;
    if (!get('SELECT id FROM site_sections WHERE key = ?', candidate)) {
      run('UPDATE site_sections SET key = ? WHERE id = ?', candidate, row.id);
    }
  }
  const legacyNew = get("SELECT id FROM site_sections WHERE key = 'new' AND kind = 'block'");
  if (legacyNew && !get("SELECT id FROM site_sections WHERE key = 'guides-new'")) {
    run("UPDATE site_sections SET key = 'guides-new' WHERE id = ?", legacyNew.id);
  }

  /* недостающие разделы и тексты */
  for (const section of DEFAULT_SECTIONS) {
    seedOnce('site_section', section.key, () => insertSection(section));
  }
  for (const [index, text] of DEFAULT_TEXTS.entries()) {
    seedOnce('site_text', text.key, () => insertText(text, (index + 1) * 10));
  }

  /* кнопки: заводской набор, пока таблица пуста */
  if (!get('SELECT COUNT(*) c FROM site_buttons').c) {
    for (const button of DEFAULT_BUTTONS) {
      run(
        'INSERT INTO site_buttons (slot, label, href, variant, visible, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        button.slot, button.label, button.href, button.variant, button.visible ? 1 : 0, button.sortOrder, nowIso()
      );
    }
  }

  /* разовые миграции контента */
  for (const migration of MIGRATIONS) {
    seedOnce('site_migration', migration.id, migration.run);
  }

  run(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    SEED_FLAG, SEED_VERSION
  );
  return true;
}

/** Сброс части конструктора к заводским значениям. */
export function resetSitePart(target) {
  if (target === 'sections') {
    run('DELETE FROM site_sections');
    for (const section of DEFAULT_SECTIONS) insertSection(section);
    run('DELETE FROM settings WHERE key = ?', SEED_FLAG);
    return readSiteForAdmin();
  }
  if (target === 'texts') {
    run('DELETE FROM site_texts');
    for (const [index, text] of DEFAULT_TEXTS.entries()) {
      run(
        `INSERT INTO site_texts (key, label, page, kind, value, sort_order, builtin)
         VALUES (?, ?, ?, ?, ?, ?, 1)`,
        text.key, text.label, text.page, text.kind || 'text', text.value, (index + 1) * 10
      );
    }
    return readSiteForAdmin();
  }
  if (target === 'buttons') {
    run('DELETE FROM site_buttons');
    for (const button of DEFAULT_BUTTONS) {
      run(
        'INSERT INTO site_buttons (slot, label, href, variant, visible, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        button.slot, button.label, button.href, button.variant, button.visible ? 1 : 0, button.sortOrder, nowIso()
      );
    }
    return readSiteForAdmin();
  }
  return readSiteForAdmin();
}

/** Сдвинуть элемент вверх/вниз внутри своего списка. */
export function moveRow(table, id, direction) {
  const row = get(`SELECT * FROM ${table} WHERE id = ?`, id);
  if (!row) return false;

  let siblings;
  if (table === 'site_sections') {
    /* блоки главной и меню двигаются независимо */
    const block = row.kind === 'block';
    siblings = all('SELECT * FROM site_sections ORDER BY sort_order ASC, id ASC')
      .filter((item) => (block ? item.kind === 'block' : item.kind !== 'block'));
  } else {
    siblings = all(`SELECT * FROM ${table} WHERE slot = ? ORDER BY sort_order ASC, id ASC`, row.slot);
  }

  const index = siblings.findIndex((item) => item.id === id);
  const swapWith = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || swapWith < 0 || swapWith >= siblings.length) return false;

  const other = siblings[swapWith];
  run(`UPDATE ${table} SET sort_order = ? WHERE id = ?`, other.sort_order, row.id);
  run(`UPDATE ${table} SET sort_order = ? WHERE id = ?`, row.sort_order, other.id);
  return true;
}

export { groupButtons };
