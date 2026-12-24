/**
 * Минимальный распаковщик ZIP для загружаемых HTML5-игр.
 * Поддерживает методы без сжатия (0) и deflate (8), защищает от zip-slip.
 */
import zlib from 'node:zlib';

const EOCD_SIG = 0x06054b50;
const CEN_SIG = 0x02014b50;
const LOC_SIG = 0x04034b50;

export class ZipError extends Error {}

export function readZip(buffer) {
  const eocd = findEocd(buffer);
  if (eocd < 0) throw new ZipError('Файл не похож на ZIP-архив (не найден конец каталога)');

  const count = buffer.readUInt16LE(eocd + 10);
  const cdOffset = buffer.readUInt32LE(eocd + 16);
  const entries = [];
  let ptr = cdOffset;

  for (let i = 0; i < count; i++) {
    if (ptr + 46 > buffer.length || buffer.readUInt32LE(ptr) !== CEN_SIG) {
      throw new ZipError('Повреждён центральный каталог архива');
    }
    const method = buffer.readUInt16LE(ptr + 10);
    const compressedSize = buffer.readUInt32LE(ptr + 20);
    const uncompressedSize = buffer.readUInt32LE(ptr + 24);
    const nameLen = buffer.readUInt16LE(ptr + 28);
    const extraLen = buffer.readUInt16LE(ptr + 30);
    const commentLen = buffer.readUInt16LE(ptr + 32);
    const localOffset = buffer.readUInt32LE(ptr + 42);
    const name = buffer.toString('utf8', ptr + 46, ptr + 46 + nameLen);
    ptr += 46 + nameLen + extraLen + commentLen;

    if (name.endsWith('/')) continue;
    if (uncompressedSize > 64 * 1024 * 1024) throw new ZipError('Файл внутри архива слишком большой');

    if (localOffset + 30 > buffer.length || buffer.readUInt32LE(localOffset) !== LOC_SIG) {
      throw new ZipError('Повреждён локальный заголовок файла');
    }
    const lNameLen = buffer.readUInt16LE(localOffset + 26);
    const lExtraLen = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const packed = buffer.subarray(dataStart, dataStart + compressedSize);

    let content;
    if (method === 0) content = Buffer.from(packed);
    else if (method === 8) content = zlib.inflateRawSync(packed);
    else throw new ZipError(`Неподдерживаемый способ сжатия (${method})`);

    entries.push({ name: safeZipName(name), data: content });
  }

  return normalizeRoot(entries);
}

function findEocd(buffer) {
  const min = Math.max(0, buffer.length - 66000);
  for (let i = buffer.length - 22; i >= min; i--) {
    if (buffer.readUInt32LE(i) === EOCD_SIG) return i;
  }
  return -1;
}

function safeZipName(name) {
  const cleaned = String(name).replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = cleaned.split('/').filter((p) => p && p !== '.');
  if (parts.some((p) => p === '..')) throw new ZipError('Архив содержит недопустимые пути');
  if (!parts.length) throw new ZipError('Пустое имя файла в архиве');
  return parts.join('/');
}

/** Если все файлы лежат в одной корневой папке — убираем её. */
function normalizeRoot(entries) {
  if (!entries.length) return entries;
  const first = entries[0].name.split('/')[0];
  const single = entries.every((e) => e.name.startsWith(first + '/'));
  if (!single) return entries;
  return entries.map((e) => ({ name: e.name.slice(first.length + 1), data: e.data }));
}
