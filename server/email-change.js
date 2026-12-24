/**
 * Смена электронной почты с подтверждением кодом.
 *
 * Схема: пользователь присылает новый адрес и текущий пароль → сервер генерирует
 * шестизначный код, сохраняет только его хеш и отправляет письмо (либо кладёт
 * письмо в журнал, если SMTP не настроен). Код действует 15 минут, даётся
 * 5 попыток, повторный запрос — не чаще раза в минуту.
 */
import crypto from 'node:crypto';
import { all, get, run, nowIso } from './db.js';
import { HttpError } from './http.js';
import { verifyPassword } from './auth.js';
import { sendMail, mailConfigured } from './mailer.js';

export const EMAIL_CODE_TTL_MIN = 15;
export const EMAIL_RESEND_SECONDS = 60;
const MAX_ATTEMPTS = 5;
const emailRe = /^[^\s@]+@[^\s@]+\.[a-zA-Zа-яА-Я]{2,}$/;

const hashCode = (userId, code) => crypto
  .createHash('sha256')
  .update(`bm-email:${userId}:${String(code).trim()}`)
  .digest('hex');

function addOutbox({ to, subject, body, status, error = null }) {
  const res = run(
    'INSERT INTO mail_outbox (to_email, subject, body, status, error, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    to, subject, body, status, error, nowIso()
  );
  return Number(res.lastInsertRowid);
}

function pendingRow(userId) {
  const row = get('SELECT * FROM email_changes WHERE user_id = ?', userId);
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    run('DELETE FROM email_changes WHERE user_id = ?', userId);
    return null;
  }
  return row;
}

function pendingView(row) {
  if (!row) return null;
  return {
    newEmail: row.new_email,
    expiresAt: row.expires_at,
    attemptsLeft: Math.max(0, MAX_ATTEMPTS - row.attempts),
    resendIn: Math.max(0, EMAIL_RESEND_SECONDS - Math.floor((Date.now() - new Date(row.sent_at).getTime()) / 1000))
  };
}

/** Состояние смены почты для личного кабинета. */
export function emailChangeState(userId) {
  return {
    email: get('SELECT email FROM users WHERE id = ?', userId)?.email || '',
    delivery: mailConfigured() ? 'email' : 'manual',
    ttlMinutes: EMAIL_CODE_TTL_MIN,
    pending: pendingView(pendingRow(userId))
  };
}

function codeLetter(user, code) {
  return `Здравствуйте, ${user.display_name || user.username}!

Вы запросили смену почты в аккаунте на платформе «Белая мгла: Выживание».

Код подтверждения: ${code}

Код действует ${EMAIL_CODE_TTL_MIN} минут. Если вы не запрашивали смену адреса,
просто проигнорируйте письмо — почта останется прежней.

— Станция «Белая мгла»`;
}

/** Запросить код на новый адрес. */
export async function requestEmailChange(user, { email, password }) {
  const next = String(email || '').trim().toLowerCase();
  if (!emailRe.test(next)) throw new HttpError(400, 'Некорректный адрес почты');
  if (next.length > 120) throw new HttpError(400, 'Адрес почты слишком длинный');
  if (next === String(user.email || '').toLowerCase()) throw new HttpError(400, 'Это уже ваша почта');
  if (get('SELECT id FROM users WHERE lower(email) = ? AND id <> ?', next, user.id)) {
    throw new HttpError(409, 'Этот адрес уже занят другим аккаунтом');
  }

  const row = get('SELECT password_hash FROM users WHERE id = ?', user.id);
  if (!verifyPassword(String(password || ''), row?.password_hash)) {
    throw new HttpError(400, 'Пароль указан неверно');
  }

  const current = get('SELECT * FROM email_changes WHERE user_id = ?', user.id);
  if (current) {
    const elapsed = (Date.now() - new Date(current.sent_at).getTime()) / 1000;
    if (elapsed < EMAIL_RESEND_SECONDS) {
      throw new HttpError(429, `Новый код можно запросить через ${Math.ceil(EMAIL_RESEND_SECONDS - elapsed)} с`);
    }
  }

  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  const expires = new Date(Date.now() + EMAIL_CODE_TTL_MIN * 60000).toISOString();
  run(
    `INSERT INTO email_changes (user_id, new_email, code_hash, attempts, sent_at, expires_at)
     VALUES (?, ?, ?, 0, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       new_email = excluded.new_email, code_hash = excluded.code_hash,
       attempts = 0, sent_at = excluded.sent_at, expires_at = excluded.expires_at`,
    user.id, next, hashCode(user.id, code), nowIso(), expires
  );

  const subject = 'Код подтверждения для смены почты — Белая мгла';
  const text = codeLetter(user, code);
  let delivery = 'manual';
  let warning = '';

  if (mailConfigured()) {
    try {
      await sendMail({ to: next, subject, text });
      delivery = 'email';
      addOutbox({ to: next, subject, body: text, status: 'sent' });
    } catch (err) {
      addOutbox({ to: next, subject, body: text, status: 'failed', error: String(err.message || err).slice(0, 300) });
      warning = 'Почтовый сервер не ответил. Код сохранён в админ-панели, раздел «Почта»';
    }
  } else {
    addOutbox({ to: next, subject, body: text, status: 'manual' });
  }

  return {
    ok: true,
    delivery,
    warning,
    /* код отдаём только когда письмо физически не уходит — иначе верификации нет смысла */
    code: delivery === 'email' ? null : code,
    pending: pendingView(pendingRow(user.id))
  };
}

/** Подтвердить код и сменить адрес. */
export function confirmEmailChange(user, codeValue) {
  const row = pendingRow(user.id);
  if (!row) throw new HttpError(400, 'Активного запроса нет — запросите код заново');
  const code = String(codeValue || '').trim();
  if (!/^\d{6}$/.test(code)) throw new HttpError(400, 'Код — шесть цифр из письма');
  if (row.attempts >= MAX_ATTEMPTS) {
    run('DELETE FROM email_changes WHERE user_id = ?', user.id);
    throw new HttpError(429, 'Слишком много попыток. Запросите новый код.');
  }

  const expected = Buffer.from(row.code_hash, 'hex');
  const candidate = Buffer.from(hashCode(user.id, code), 'hex');
  if (expected.length !== candidate.length || !crypto.timingSafeEqual(expected, candidate)) {
    run('UPDATE email_changes SET attempts = attempts + 1 WHERE user_id = ?', user.id);
    const left = Math.max(0, MAX_ATTEMPTS - (row.attempts + 1));
    throw new HttpError(400, left ? `Неверный код. Осталось попыток: ${left}` : 'Неверный код. Запросите новый.');
  }

  if (get('SELECT id FROM users WHERE lower(email) = ? AND id <> ?', row.new_email, user.id)) {
    run('DELETE FROM email_changes WHERE user_id = ?', user.id);
    throw new HttpError(409, 'Адрес успели занять — начните заново');
  }

  const oldEmail = user.email;
  run('UPDATE users SET email = ? WHERE id = ?', row.new_email, user.id);
  run('DELETE FROM email_changes WHERE user_id = ?', user.id);

  const subject = 'Почта аккаунта изменена — Белая мгла';
  const text = `Почта вашего аккаунта на платформе «Белая мгла: Выживание» изменена.\n\nБыло: ${oldEmail}\nСтало: ${row.new_email}\n\nЕсли это были не вы — сразу смените пароль в личном кабинете и напишите администрации.`;
  if (mailConfigured()) {
    sendMail({ to: oldEmail, subject, text })
      .then(() => addOutbox({ to: oldEmail, subject, body: text, status: 'sent' }))
      .catch((err) => addOutbox({ to: oldEmail, subject, body: text, status: 'failed', error: String(err.message || err).slice(0, 300) }));
  } else {
    addOutbox({ to: oldEmail, subject, body: text, status: 'manual' });
  }

  const fresh = get(
    `SELECT id, username, email, display_name, avatar, bio, role, created_at, blocked,
            blocked_reason FROM users WHERE id = ?`,
    user.id
  );
  return { user: fresh };
}

/** Отменить начатую смену. */
export function cancelEmailChange(userId) {
  run('DELETE FROM email_changes WHERE user_id = ?', userId);
  return { ok: true };
}

/* ---------- админ-панель ---------- */

/** Журнал писем и активные запросы смены почты. */
export function listOutbox(limit = 100) {
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 300);
  return {
    items: all(
      `SELECT id, to_email, subject, body, status, error, created_at
         FROM mail_outbox ORDER BY id DESC LIMIT ?`,
      safeLimit
    ),
    pending: all(
      `SELECT e.user_id, e.new_email, e.attempts, e.sent_at, e.expires_at,
              u.username, u.display_name, u.email AS current_email
         FROM email_changes e JOIN users u ON u.id = e.user_id
        ORDER BY e.sent_at DESC`
    )
  };
}
