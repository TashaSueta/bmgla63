/** Пароли, сессии, проверка прав. */
import crypto from 'node:crypto';
import { get, run, nowIso } from './db.js';

const SESSION_DAYS = 30;
const SCRYPT_KEYLEN = 64;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false;
  const [scheme, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const candidate = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN);
  const expected = Buffer.from(hash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

const tokenHash = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

export function createSession(userId, userAgent = '') {
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString();
  run(
    'INSERT INTO sessions (token_hash, user_id, created_at, expires_at, user_agent) VALUES (?, ?, ?, ?, ?)',
    tokenHash(token), userId, nowIso(), expires, String(userAgent).slice(0, 250)
  );
  return { token, expires };
}

export function destroySession(token) {
  if (!token) return;
  run('DELETE FROM sessions WHERE token_hash = ?', tokenHash(token));
}

export function userFromToken(token) {
  if (!token) return null;
  const row = get(
    `SELECT u.id, u.username, u.email, u.display_name, u.avatar, u.bio, u.role, u.created_at, u.blocked
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ?`,
    tokenHash(token), nowIso()
  );
  /* заблокированный пользователь выкидывается из сессии */
  if (!row || row.blocked) {
    if (row) run('DELETE FROM sessions WHERE user_id = ?', row.id);
    return null;
  }
  return row;
}

export function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    displayName: user.display_name || user.username,
    avatar: user.avatar,
    bio: user.bio || '',
    role: user.role,
    createdAt: user.created_at,
    isAdmin: user.role === 'admin',
    isModerator: user.role === 'moderator',
    isStaff: user.role === 'admin' || user.role === 'moderator',
    blocked: !!user.blocked,
    blockedReason: user.blocked_reason || ''
  };
}

/* ---------- простой лимитер попыток входа ---------- */
const attempts = new Map();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 12;

export function loginAllowed(key) {
  const entry = attempts.get(key);
  if (!entry) return true;
  if (Date.now() - entry.first > WINDOW_MS) {
    attempts.delete(key);
    return true;
  }
  return entry.count < MAX_ATTEMPTS;
}

export function noteLoginFail(key) {
  const entry = attempts.get(key);
  if (!entry || Date.now() - entry.first > WINDOW_MS) {
    attempts.set(key, { count: 1, first: Date.now() });
    return;
  }
  entry.count += 1;
}

export function noteLoginSuccess(key) {
  attempts.delete(key);
}
