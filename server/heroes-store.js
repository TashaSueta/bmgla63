/**
 * Герои: хранение и синхронизация со справочником поколений.
 * Данные лежат в server/heroes-data.js, здесь — запись в базу.
 */
import { get, run } from './db.js';
import { heroes } from './heroes-data.js';

/* Состав, который был до перехода на поколения 1–5 (выдуманные герои станции). */
export const LEGACY_HEROES = ['Вера Стужа', 'Илья Морозов', 'Дана Ветрова', 'Кир Ледов', 'Таша'];

/* Игры Таши, которые заменяются новыми (см. README / задачу). */
export const LEGACY_TASHA_GAMES = ['snezhki-s-tashey', 'pingvin-pryzhok'];

function insertHero(h, index) {
  run(
    `INSERT INTO heroes (name, generation, role, description, quote, image, power,
      skills, expedition, useful, fragments, rarity, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    h.name, h.generation, h.role, h.description, h.quote || null,
    h.image || null, h.power || 50,
    JSON.stringify(h.skills || []), JSON.stringify(h.expedition || []),
    h.useful || '', h.fragments || '', h.rarity || 'Обычный',
    (index + 1) * 10
  );
}

/* Обновить навыки и портреты у уже существующих героев (после правок справочника) */
export function refreshHeroes() {
  for (const hero of heroes) {
    const row = get('SELECT id FROM heroes WHERE name = ?', hero.name);
    if (!row) continue;
    run(
      'UPDATE heroes SET skills = ?, expedition = ?, image = COALESCE(?, image) WHERE id = ?',
      JSON.stringify(hero.skills || []), JSON.stringify(hero.expedition || []),
      hero.image || null, row.id
    );
  }
}

/* Удаление выдуманного состава — разово, через миграцию. */
export function removeLegacyHeroes() {
  for (const name of LEGACY_HEROES) run('DELETE FROM heroes WHERE name = ?', name);
}

export function syncHeroes() {
  heroes.forEach((hero, index) => {
    if (get('SELECT id FROM heroes WHERE name = ?', hero.name)) return;
    insertHero(hero, index);
  });
}
