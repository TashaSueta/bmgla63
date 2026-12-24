/** HTTP-утилиты: тело запроса, JSON, cookies, статика, multipart. */
import fs from 'node:fs';
import path from 'node:path';

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.aac': 'audio/aac',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.zip': 'application/zip'
};

export const mimeFor = (file) => MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';

export function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders
  });
  res.end(body);
}

export function sendText(res, status, text, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', ...headers });
  res.end(text);
}

export function readBody(req, limit = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new HttpError(413, 'Слишком большой запрос'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export async function readJson(req, limit = 1024 * 1024) {
  const body = await readBody(req, limit);
  if (!body.length) return {};
  try {
    const parsed = JSON.parse(body.toString('utf8'));
    if (parsed === null || typeof parsed !== 'object') throw new Error('bad');
    return parsed;
  } catch {
    throw new HttpError(400, 'Некорректный JSON в запросе');
  }
}

export function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const pair of header.split(';')) {
    const idx = pair.indexOf('=');
    if (idx < 0) continue;
    const key = pair.slice(0, idx).trim();
    const value = pair.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(value);
  }
  return out;
}

export function setCookie(res, name, value, { maxAge, httpOnly = true, path: p = '/', sameSite = 'Lax' } = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${p}`, `SameSite=${sameSite}`];
  if (httpOnly) parts.push('HttpOnly');
  if (maxAge !== undefined) parts.push(`Max-Age=${maxAge}`);
  const prev = res.getHeader('Set-Cookie');
  const list = prev ? (Array.isArray(prev) ? prev : [prev]) : [];
  res.setHeader('Set-Cookie', [...list, parts.join('; ')]);
}

export const clearCookie = (res, name) => setCookie(res, name, '', { maxAge: 0 });

export async function serveFile(res, filePath, { headers = {}, req, cache = 'public, max-age=60', status = 200 } = {}) {
  let stat;
  try {
    stat = await fs.promises.stat(filePath);
  } catch {
    return false;
  }
  if (!stat.isFile()) return false;

  const etag = `W/"${stat.size}-${Math.floor(stat.mtimeMs)}"`;
  if (req && req.headers['if-none-match'] === etag) {
    res.writeHead(304, { ETag: etag });
    res.end();
    return true;
  }

  res.writeHead(status, {
    'Content-Type': mimeFor(filePath),
    'Content-Length': stat.size,
    'Cache-Control': cache,
    ETag: etag,
    ...headers
  });
  if (req && req.method === 'HEAD') {
    res.end();
    return true;
  }
  await new Promise((resolve, reject) => {
    const stream = fs.createReadStream(filePath);
    stream.on('error', reject);
    stream.on('end', resolve);
    stream.pipe(res);
  });
  return true;
}

/** Безопасное склеивание пути (защита от path traversal). */
export function safeJoin(base, relative) {
  const target = path.resolve(base, '.' + path.posix.normalize('/' + String(relative)));
  const normalizedBase = path.resolve(base);
  if (target !== normalizedBase && !target.startsWith(normalizedBase + path.sep)) return null;
  return target;
}

/** Разбор multipart/form-data без внешних библиотек. */
export async function readMultipart(req, { maxBytes = 40 * 1024 * 1024 } = {}) {
  const contentType = req.headers['content-type'] || '';
  const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType);
  if (!contentType.startsWith('multipart/form-data') || !match) {
    throw new HttpError(400, 'Ожидается multipart/form-data');
  }
  const boundary = `--${match[1] || match[2]}`;
  const buffer = await readBody(req, maxBytes);
  const delimiter = Buffer.from(`\r\n${boundary}`);
  const parts = [];

  let start = buffer.indexOf(Buffer.from(boundary)) + boundary.length;
  while (start > boundary.length - 1 && start < buffer.length) {
    if (buffer.slice(start, start + 2).toString() === '--') break;
    if (buffer.slice(start, start + 2).toString() === '\r\n') start += 2;

    const nextBoundary = buffer.indexOf(delimiter, start);
    const end = nextBoundary === -1 ? buffer.length : nextBoundary;
    const chunk = buffer.subarray(start, end);
    const headerEnd = chunk.indexOf('\r\n\r\n');
    if (headerEnd === -1) break;

    const rawHeaders = chunk.subarray(0, headerEnd).toString('utf8');
    const data = chunk.subarray(headerEnd + 4);
    const nameMatch = /name="([^"]*)"/i.exec(rawHeaders);
    const fileMatch = /filename="([^"]*)"/i.exec(rawHeaders);
    const typeMatch = /content-type:\s*([^\r\n]+)/i.exec(rawHeaders);

    parts.push({
      name: nameMatch ? nameMatch[1] : '',
      filename: fileMatch ? path.basename(fileMatch[1]) : null,
      contentType: typeMatch ? typeMatch[1].trim().toLowerCase() : null,
      data
    });

    if (nextBoundary === -1) break;
    start = nextBoundary + delimiter.length;
  }

  const fields = {};
  const files = {};
  for (const part of parts) {
    if (part.filename !== null) {
      (files[part.name] ||= []).push(part);
    } else {
      fields[part.name] = part.data.toString('utf8');
    }
  }
  return { fields, files, raw: buffer };
}

export const IMAGE_TYPES = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/svg+xml': '.svg'
};

export function randomName(ext) {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${Date.now().toString(36)}-${rand}${ext}`;
}
