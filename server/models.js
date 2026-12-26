/** Сериализация записей базы для API. */
import { get, all } from './db.js';

const parseJson = (value, fallback) => {
  try {
    const parsed = JSON.parse(value);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
};

export const GENRES = ['Экшен', 'Гонки', 'Шутеры', 'Аркады', 'Головоломки', 'Симуляторы', 'Стратегии', 'Хорроры', 'Приключения'];

export function slugify(input) {
  const map = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y',
    к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
    х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya'
  };
  return String(input || '')
    .toLowerCase()
    .split('')
    .map((ch) => (ch in map ? map[ch] : ch))
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'game';
}

export function uniqueSlug(base, table, ignoreId = null) {
  let slug = slugify(base);
  let candidate = slug;
  let i = 2;
  while (true) {
    const row = ignoreId
      ? get(`SELECT id FROM ${table} WHERE slug = ? AND id <> ?`, candidate, ignoreId)
      : get(`SELECT id FROM ${table} WHERE slug = ?`, candidate);
    if (!row) return candidate;
    candidate = `${slug}-${i++}`;
  }
}

export function gameRating(row) {
  if (!row.rating_count) return 0;
  return Math.round((row.rating_sum / row.rating_count) * 10) / 10;
}

export function serializeGame(row, { full = false, user = null } = {}) {
  if (!row) return null;
  const game = {
    id: row.id,
    slug: row.slug,
    title: row.title,
    shortDesc: row.short_desc,
    genre: row.genre,
    tags: parseJson(row.tags, []),
    cover: row.cover,
    author: row.author,
    plays: row.plays,
    rating: gameRating(row),
    ratingCount: row.rating_count,
    featured: !!row.featured,
    popular: !!row.popular,
    published: !!row.published,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    gameType: row.game_type,
    gameUrl: row.game_url,
    playUrl: `/play/${row.slug}/`
  };

  if (full) {
    game.description = row.description;
    game.screenshots = parseJson(row.screenshots, []);
    game.controls = parseJson(row.controls, []);
    game.entry = row.entry;
    if (user) {
      game.favorited = !!get('SELECT 1 AS x FROM favorites WHERE user_id = ? AND game_id = ?', user.id, row.id);
      game.myRating = get('SELECT value FROM ratings WHERE user_id = ? AND game_id = ?', user.id, row.id)?.value || 0;
      game.lastPlayed = get('SELECT played_at FROM history WHERE user_id = ? AND game_id = ?', user.id, row.id)?.played_at || null;
    }
  }
  return game;
}

export function serializeNews(row, { full = false } = {}) {
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    tag: row.tag,
    cover: row.cover,
    author: row.author,
    published: !!row.published,
    publishedAt: row.published_at,
    url: `/news/${row.slug}`,
    ...(full ? { body: row.body } : {})
  };
}

export function serializeGuide(row, { full = false, user = null } = {}) {
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    kind: row.kind,
    excerpt: row.excerpt,
    cover: row.cover,
    difficulty: row.difficulty,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    reward: row.reward,
    published: !!row.published,
    publishedAt: row.published_at,
    url: `/guides/${row.slug}`,
    ...(full ? { body: row.body } : {}),
    ...(user ? { favorited: !!get('SELECT 1 AS x FROM guide_favorites WHERE user_id = ? AND guide_id = ?', user.id, row.id) } : {})
  };
}

export const serializeHero = (row) => ({
  id: row.id,
  name: row.name,
  generation: row.generation,
  role: row.role,
  rarity: row.rarity || 'Обычный',
  description: row.description,
  useful: row.useful || '',
  skills: parseJson(row.skills, []),
  expedition: parseJson(row.expedition, []),
  fragments: row.fragments || '',
  quote: row.quote,
  image: row.image,
  power: row.power,
  sortOrder: row.sort_order
});

export const serializeTeam = (row) => ({
  id: row.id,
  name: row.name,
  role: row.role,
  description: row.description,
  avatar: row.avatar,
  contact: row.contact,
  sortOrder: row.sort_order
});

export const serializeRadio = (row) => ({
  id: row.id,
  name: row.name,
  genre: row.genre,
  url: row.stream_url,
  description: row.description,
  sortOrder: row.sort_order
});

export function libraryForUser(userId) {
  const favorites = all(
    `SELECT g.*, f.added_at AS added_at FROM favorites f JOIN games g ON g.id = f.game_id
      WHERE f.user_id = ? AND g.published = 1 ORDER BY f.added_at DESC`,
    userId
  ).map((row) => ({ ...serializeGame(row), addedAt: row.added_at }));

  const history = all(
    `SELECT g.*, h.played_at AS played_at, h.plays AS user_plays FROM history h JOIN games g ON g.id = h.game_id
      WHERE h.user_id = ? AND g.published = 1 ORDER BY h.played_at DESC LIMIT 24`,
    userId
  ).map((row) => ({ ...serializeGame(row), playedAt: row.played_at, userPlays: row.user_plays }));

  const favoriteGuides = all(
    `SELECT g.*, f.added_at AS added_at FROM guide_favorites f JOIN guides g ON g.id = f.guide_id
      WHERE f.user_id = ? AND g.published = 1 ORDER BY f.added_at DESC`,
    userId
  ).map((row) => ({ ...serializeGuide(row), addedAt: row.added_at }));

  return { favorites, favoriteGuides, history };
}
