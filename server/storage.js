/** Хранение загруженных обложек, скриншотов и игровых архивов. */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { DATA_DIR } from './db.js';
import { HttpError, randomName, IMAGE_TYPES } from './http.js';
import { readZip, ZipError } from './zip.js';

export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
export const GAMES_DIR = path.join(DATA_DIR, 'games');
export const AVATAR_MAX = 2 * 1024 * 1024;
export const COVER_MAX = 6 * 1024 * 1024;
export const ZIP_MAX = 40 * 1024 * 1024;

for (const dir of [UPLOADS_DIR, GAMES_DIR]) fs.mkdirSync(dir, { recursive: true });

const SIGNATURES = {
  'image/jpeg': (buf) => buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  'image/png': (buf) => buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/gif': (buf) => buf.slice(0, 4).toString('ascii') === 'GIF8',
  'image/webp': (buf) => buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP'
};

/** Проверяет и сохраняет изображение, возвращает публичный URL. */
export async function saveImage(file, subdir, { maxBytes = COVER_MAX } = {}) {
  if (!file || !file.data?.length) throw new HttpError(400, 'Файл не получен');
  if (file.data.length > maxBytes) {
    throw new HttpError(413, `Файл больше ${Math.round(maxBytes / 1024 / 1024)} МБ`);
  }
  const ext = IMAGE_TYPES[file.contentType];
  const check = SIGNATURES[file.contentType];
  if (!ext || !check) throw new HttpError(415, 'Поддерживаются JPG, PNG, WEBP и GIF');
  if (!check(file.data)) throw new HttpError(415, 'Файл не похож на изображение');

  const dir = path.join(UPLOADS_DIR, subdir);
  await fsp.mkdir(dir, { recursive: true });
  const name = randomName(ext);
  await fsp.writeFile(path.join(dir, name), file.data);
  return `/uploads/${subdir}/${name}`;
}

/** Распаковывает ZIP с HTML5-игрой в data/games/<key>. */
export async function unpackGame(file, key) {
  if (!file || !file.data?.length) throw new HttpError(400, 'Файл не получен');
  if (file.data.length > ZIP_MAX) throw new HttpError(413, 'Архив больше 40 МБ');

  let entries;
  try {
    entries = readZip(file.data);
  } catch (err) {
    if (err instanceof ZipError) throw new HttpError(400, `Не удалось прочитать архив: ${err.message}`);
    throw err;
  }
  if (!entries.length) throw new HttpError(400, 'Архив пуст');

  const indexEntry = entries.find((e) => /^index\.html?$/i.test(e.name))
    || entries.find((e) => /(^|\/)(index|main|game)\.html?$/i.test(e.name));
  if (!indexEntry) throw new HttpError(400, 'В архиве нет index.html — HTML5-игра должна содержать точку входа');

  const dir = path.join(GAMES_DIR, key);
  await fsp.rm(dir, { recursive: true, force: true });
  await fsp.mkdir(dir, { recursive: true });

  for (const entry of entries) {
    const target = path.resolve(dir, entry.name);
    if (target !== dir && !target.startsWith(dir + path.sep)) {
      throw new HttpError(400, 'Архив содержит недопустимые пути');
    }
    await fsp.mkdir(path.dirname(target), { recursive: true });
    await fsp.writeFile(target, entry.data);
  }

  return { dir: key, entry: indexEntry.name, files: entries.length };
}

export async function removeGameDir(key) {
  if (!key) return;
  await fsp.rm(path.join(GAMES_DIR, key), { recursive: true, force: true });
}

export async function removeUpload(url) {
  if (!url || !url.startsWith('/uploads/')) return;
  const rel = url.slice('/uploads/'.length).replace(/\.\./g, '');
  await fsp.rm(path.join(UPLOADS_DIR, rel), { force: true });
}
