/**
 * Чтение .env из корня проекта — без внешних зависимостей.
 * Загружается первым импортом в server/index.js, чтобы SMTP_* и DB_FILE
 * успели попасть в process.env до инициализации базы и почты.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = process.env.ENV_FILE || path.join(ROOT, '.env');

export function loadEnv(file = FILE) {
  if (!fs.existsSync(file)) return false;
  const text = fs.readFileSync(file, 'utf8');
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    let value = line.slice(eq + 1).trim();
    const quoted = (value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"));
    if (quoted) value = value.slice(1, -1);
    /* переменные окружения Codespace важнее файла */
    if (process.env[key] === undefined) process.env[key] = value;
  }
  return true;
}

export const envFileLoaded = loadEnv();
export const envFilePath = FILE;
