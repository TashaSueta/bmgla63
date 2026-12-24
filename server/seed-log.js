/**
 * Журнал стартового наполнения.
 *
 * Идея: заводской контент добавляется в базу ровно один раз. Дальше всё, что
 * администратор изменил или удалил в админ-панели, остаётся как есть — новые
 * версии кода не перезаписывают и не воскрешают записи.
 */
import { get, run, nowIso } from './db.js';

export function wasSeeded(kind, key) {
  return !!get('SELECT 1 AS found FROM seed_log WHERE kind = ? AND key = ?', kind, key);
}

export function markSeeded(kind, key) {
  run(
    'INSERT OR IGNORE INTO seed_log (kind, key, seeded_at) VALUES (?, ?, ?)',
    kind, key, nowIso()
  );
}

/** Выполнить действие один раз за всю жизнь базы. */
export function seedOnce(kind, key, action) {
  if (wasSeeded(kind, key)) return false;
  action();
  markSeeded(kind, key);
  return true;
}

/** Сбросить журнал (например, при `npm run seed -- --force`). */
export function resetSeedLog(kinds = []) {
  if (!kinds.length) {
    run('DELETE FROM seed_log');
    return;
  }
  for (const kind of kinds) run('DELETE FROM seed_log WHERE kind = ?', kind);
}
