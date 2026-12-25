/**
 * Контакты, правила сайта и частые вопросы.
 * Данные хранятся в таблице settings (поля) и faq (вопросы) и редактируются в админ-панели.
 */
import { all, get, run } from './db.js';
import { seedOnce } from './seed-log.js';

const RULES = `Правила станции короткие: уважайте друг друга и не мешайте играть.

Что запрещено:
— оскорбления, угрозы, травля и разжигание конфликтов в чате и заявках;
— спам, реклама сторонних сайтов, каналов и «заработка»;
— публикация чужих персональных данных и ссылок на вредоносные файлы;
— материалы 18+, шок-контент и всё, что нарушает закон;
— выдача себя за администрацию или модерацию платформы;
— попытки обхода блокировки и регистрация новых аккаунтов после блокировки.

За что могут заблокировать:
1. Первое мелкое нарушение — предупреждение в чате.
2. Повторное нарушение или спам — блокировка на 7 дней.
3. Оскорбления, угрозы, вредоносные ссылки, обход блокировки — блокировка без предупреждения (до 30 дней или навсегда).

Блокировка лишает возможности писать в чат, оставлять заявки и добавлять материалы в избранное.
Если вы считаете блокировку ошибкой — напишите через форму ниже, укажите логин и объясните ситуацию: апелляцию рассматривает владелец платформы.`;

/* Значения до обновления контактов — нужны миграции, чтобы заменить только неотредактированное */
export const OLD_CONTACT_DEFAULTS = {
  'contact.email': 'support@belaya-mgla.ru',
  'contact.tech_email': 'tech@belaya-mgla.ru',
  'contact.telegram': '@belaya_mgla',
  'contact.discord': 'discord.gg/belaya-mgla'
};

export const CONTACT_FIELDS = [
  { key: 'contact.email', label: 'Почта поддержки', value: '-' },
  { key: 'contact.tech_email', label: 'Техническая поддержка', value: '-' },
  { key: 'contact.telegram', label: 'Telegram', value: '@kyaksn' },
  { key: 'contact.discord', label: 'Discord', value: '-' },
  { key: 'contact.hours', label: 'Время ответа', value: 'до 24 часов (до 48 в выходные)' },
  { key: 'contact.platform', label: 'Название платформы', value: 'Белая мгла: Выживание' },
  { key: 'contact.rules', label: 'Правила сайта и причины блокировки', type: 'textarea', value: RULES }
];

export const DEFAULT_FAQ = [
  {
    question: 'Как добавить свою игру?',
    answer: 'Каталог наполняет только владелец платформы. Пришлите ссылку на игру и её описание через форму — мы посмотрим и свяжемся.'
  },
  {
    question: 'Где хранится прогресс?',
    answer: 'История запусков и избранное только в вашем профиле.'
  },
  {
    question: 'Как добавить гайд в избранное?',
    answer: 'Войдите в аккаунт, откройте гайд или ивент и нажмите «В избранное». Всё сохранится в личном кабинете, на вкладке «Избранное».'
  },
  {
    question: 'Почему не играет звук?',
    answer: 'Браузеры блокируют автозапуск звука. Включите радио или музыку кнопкой в мини-плеере слева, либо нажмите на игровое поле один раз.'
  },
  {
    question: 'За что могут заблокировать?',
    answer: 'Спам, оскорбления, угрозы, вредоносные ссылки, обход блокировки. Полный список случаев — в правилах сайта выше.'
  },
  {
    question: 'Как сменить аватар?',
    answer: 'В личном кабинете, раздел «Настройки профиля»: выберите один из пяти готовых аватаров или загрузите своё изображение до 2 МБ.'
  }
];

export function seedContacts() {
  /* контактные поля добавляются, только если их ещё нет — правки сохраняются */
  for (const field of CONTACT_FIELDS) {
    run('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', field.key, field.value);
  }
  /* каждый заводской вопрос добавляется один раз: изменённые и удалённые не возвращаются */
  DEFAULT_FAQ.forEach((item, i) => {
    seedOnce('faq', item.question, () => {
      if (get('SELECT id FROM faq WHERE question = ?', item.question)) return;
      run('INSERT INTO faq (question, answer, sort_order) VALUES (?, ?, ?)', item.question, item.answer, (i + 1) * 10);
    });
  });
}

export function readContacts() {
  const info = {};
  for (const field of CONTACT_FIELDS) {
    const row = get('SELECT value FROM settings WHERE key = ?', field.key);
    info[field.key.replace('contact.', '')] = row ? row.value : field.value;
  }
  return {
    fields: CONTACT_FIELDS.map((f) => ({ key: f.key, label: f.label, type: f.type || 'text' })),
    info,
    faq: all('SELECT * FROM faq ORDER BY sort_order ASC, id ASC').map((row) => ({
      id: row.id, question: row.question, answer: row.answer, sortOrder: row.sort_order
    }))
  };
}

export function saveContacts(info) {
  for (const field of CONTACT_FIELDS) {
    if (info[field.key] === undefined) continue;
    run(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      field.key, String(info[field.key]).slice(0, 4000)
    );
  }
}
