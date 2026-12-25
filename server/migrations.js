/**
 * Разовые миграции данных для уже созданных баз.
 * Каждая выполняется один раз: отметка хранится в seed_log.
 */
import { get, run } from './db.js';
import { seedOnce } from './seed-log.js';
import { team } from './seed-data.js';
import { syncHeroes, removeLegacyHeroes, LEGACY_TASHA_GAMES } from './heroes-store.js';
import { OLD_CONTACT_DEFAULTS } from './contacts.js';
import { tashaGames } from './minigames-tasha.js';
import { searchBlob } from './search.js';
import { heroes } from './heroes-data.js';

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

  /* 6. Мини-игры Таши: две игры во встроенном окне (онлайн + общий рейтинг) */
  seedOnce('migrations', 'tasha-games-v3', () => {
    for (const g of tashaGames) {
      if (get('SELECT id FROM games WHERE slug = ?', g.slug)) continue;
      const stamp = g.created_at || new Date().toISOString();
      run(
        `INSERT INTO games (slug, title, short_desc, description, genre, tags, cover, screenshots,
          game_type, game_path, game_url, entry, controls, author, published, featured, popular,
          sort_order, search_text, plays, rating_sum, rating_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        g.slug, g.title, g.short_desc, g.description, g.genre,
        JSON.stringify(g.tags || []), g.cover || null, JSON.stringify(g.screenshots || []),
        g.game_type || 'external', g.game_url || null, g.entry || 'index.html',
        JSON.stringify(g.controls || []), g.author || 'Таша',
        g.featured ? 1 : 0, g.popular ? 1 : 0, g.sort_order || 100,
        searchBlob({ ...g, tags: JSON.stringify(g.tags || []) }),
        g.plays || 0, g.rating_sum || 0, g.rating_count || 0, stamp, stamp
      );
    }
  });

  /* 7. «Зарегистрируйся на данном сайте» — в самый низ главной */
  seedOnce('migrations', 'promo-block-bottom', () => {
    const promo = get("SELECT sort_order FROM site_sections WHERE key = 'promo'");
    const maxOrder = get("SELECT MAX(sort_order) AS m FROM site_sections WHERE kind = 'block' AND key <> 'promo'");
    if (promo && maxOrder?.m != null && Number(promo.sort_order) < Number(maxOrder.m)) {
      run("UPDATE site_sections SET sort_order = ? WHERE key = 'promo'", Number(maxOrder.m) + 10);
    }
  });

  /* 8. Рекомендуемые — только две мини-игры Таши */
  seedOnce('migrations', 'featured-tasha-only', () => {
    const slugs = tashaGames.map((g) => g.slug);
    const marks = slugs.map(() => '?').join(', ');
    run(`UPDATE games SET featured = CASE WHEN slug IN (${marks}) THEN 1 ELSE 0 END`, ...slugs);
  });

  /* 9. Портреты героев — настоящие картинки героев вместо заглушек */
  seedOnce('migrations', 'hero-portraits-v2', () => {
    for (const h of heroes) {
      if (!h.image) continue;
      run('UPDATE heroes SET image = ? WHERE name = ?', h.image, h.name);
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
