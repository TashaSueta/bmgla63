/**
 * Нормализация поискового текста.
 * SQLite сравнивает не-ASCII без учёта регистра только через LIKE с точным совпадением,
 * поэтому храним отдельное поле в нижнем регистре и с заменой «ё» → «е».
 */
export function normalizeSearch(...parts) {
  return parts
    .flat()
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}\s-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function searchBlob(row) {
  let tags = [];
  try {
    tags = JSON.parse(row.tags || '[]');
  } catch {
    tags = [];
  }
  return normalizeSearch(row.title, row.short_desc, row.description, row.author, row.genre, tags);
}
