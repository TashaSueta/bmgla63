/**
 * Разовые миграции данных для уже созданных баз.
 * Каждая выполняется один раз: отметка хранится в seed_log.
 */
import { get, run } from './db.js';
import { seedOnce } from './seed-log.js';
import { team } from './seed-data.js';
import { syncHeroes, removeLegacyHeroes, LEGACY_TASHA_GAMES } from './heroes-store.js';
import { OLD_CONTACT_DEFAULTS } from './contacts.js';

function insertTeam() {
  team.forEach((t, i) => {
    run(
      'INSERT INTO team (name, role, description, avatar, contact, sort_order) VALUES (?, ?, ?, ?, ?, ?)',
      t.name, t.role, t.description || '', t.avatar || null, t.contact || null, (i + 1) * 10
    );
  });
}

export function runMigrations() {
  /* 1. Герои: поколения 1–5 вместо выдуманного состава */
  seedOnce('migrations', 'heroes-generations-1-5', () => {
    removeLegacyHeroes();
    syncHeroes();
  });

  /* 2. Мини-игры Таши: старые убираем, новые добавляются из админки */
  seedOnce('migrations', 'tasha-games-v2', () => {
    for (const slug of LEGACY_TASHA_GAMES) {
      run('DELETE FROM games WHERE slug = ?', slug);
    }
  });

  /* 3. Администрация: основатель Tasha Sueta, остальные роли — без данных */
  seedOnce('migrations', 'team-v2', () => {
    run('DELETE FROM team');
    insertTeam();
  });

  /* 4. Контакты: почта и техподдержка скрыты, Telegram — новый */
  seedOnce('migrations', 'contacts-v2', () => {
    for (const [key, next] of Object.entries(NEW_CONTACT_VALUES)) {
      const row = get('SELECT value FROM site_texts WHERE key = ?', key);
      if (!row) {
        run('INSERT INTO site_texts (key, label, page, kind, value, sort_order, builtin) VALUES (?, ?, ?, ?, ?, ?, 1)',
          key, CONTACT_LABELS[key] || key, 'Контакты', 'text', next, 900);
      } else if (row.value === OLD_CONTACT_DEFAULTS[key]) {
        run('UPDATE site_texts SET value = ? WHERE key = ?', next, key);
      }
    }
  });

  /* 5. Чат станции — в самый низ главной */
  seedOnce('migrations', 'chat-block-bottom', () => {
    const chat = get("SELECT sort_order FROM site_sections WHERE key = 'chat'");
    const maxOrder = get("SELECT MAX(sort_order) AS m FROM site_sections WHERE kind = 'block' AND key <> 'chat'");
    if (chat && maxOrder?.m != null && Number(chat.sort_order) < Number(maxOrder.m)) {
      run("UPDATE site_sections SET sort_order = ? WHERE key = 'chat'", Number(maxOrder.m) + 10);
    }
  });

  /* всё, что могло остаться от старых сборок, подчищаем без отметки */
  for (const slug of LEGACY_TASHA_GAMES) run('DELETE FROM games WHERE slug = ?', slug);
}

const CONTACT_LABELS = {
  'contact.email': 'Почта поддержки',
  'contact.tech_email': 'Техническая поддержка',
  'contact.telegram': 'Telegram',
  'contact.discord': 'Discord'
};

/* Новые значения контактных полей (см. server/contacts.js) */
const NEW_CONTACT_VALUES = {
  'contact.email': '-',
  'contact.tech_email': '-',
  'contact.telegram': '@kyaksn',
  'contact.discord': '-'
};

export default runMigrations;
