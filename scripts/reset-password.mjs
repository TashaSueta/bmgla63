/**
 * Смена пароля или удаление пользователя из консоли сервера.
 *
 *   node scripts/reset-password.mjs <логин>                  — сгенерировать новый пароль
 *   node scripts/reset-password.mjs <логин> --password=новый  — задать свой пароль
 *   node scripts/reset-password.mjs <логин> --delete          — удалить аккаунт
 *   node scripts/reset-password.mjs --list                    — показать всех пользователей
 *
 * Нужен, когда база уже создана старым кодом, где были демо-логины
 * и предсказуемый пароль администратора.
 */
import crypto from 'node:crypto';
import { get, run, all, nowIso } from '../server/db.js';
import { hashPassword } from '../server/auth.js';

const USERNAME_RE = /^[a-zA-Z0-9_.@-]{3,64}$/;

function generatePassword(length = 16) {
  const alphabet = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

const args = process.argv.slice(2);
const flags = args.filter((a) => a.startsWith('--'));
const rest = args.filter((a) => !a.startsWith('--'));

if (args.includes('--list')) {
  const users = all('SELECT id, username, email, role, created_at FROM users ORDER BY id');
  console.log('id | логин | почта | роль | создан');
  for (const u of users) {
    console.log(`${u.id} | ${u.username} | ${u.email} | ${u.role} | ${u.created_at}`);
  }
  process.exit(0);
}

const username = rest[0];
if (!username) {
  console.error('Укажите логин: node scripts/reset-password.mjs <логин> [--password=… | --delete] [--list]');
  process.exit(1);
}
if (!USERNAME_RE.test(username)) {
  console.error('Недопустимый логин. Разрешены буквы, цифры и символы _ . @ - (3–64 знака).');
  process.exit(1);
}

const user = get('SELECT id, username, role FROM users WHERE username = ?', username);
if (!user) {
  console.error(`Пользователь «${username}» не найден. Список: node scripts/reset-password.mjs --list`);
  process.exit(1);
}

if (flags.includes('--delete')) {
  if (user.role === 'admin') {
    console.error('Нельзя удалить администратора — смените ему пароль или сначала понизьте роль в админ-панели.');
    process.exit(1);
  }
  run('DELETE FROM users WHERE id = ?', user.id);
  console.log(`Пользователь «${username}» удалён вместе с избранным, историей и сообщениями в чате.`);
  process.exit(0);
}

const explicit = flags.find((f) => f.startsWith('--password='));
const password = explicit ? explicit.slice('--password='.length) : generatePassword();

if (password.length < 8) {
  console.error('Пароль должен содержать не меньше 8 символов.');
  process.exit(1);
}

run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(password), user.id);
/* старые cookie перестают действовать сразу */
const closed = run('DELETE FROM sessions WHERE user_id = ?', user.id);

console.log(`Пароль для «${username}» обновлён (${nowIso()}).`);
if (!explicit) console.log(`Новый пароль: ${password}`);
if (closed.changes) console.log(`Завершено активных сессий: ${closed.changes}.`);

