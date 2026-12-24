/**
 * Отправка писем без внешних зависимостей: небольшой SMTP-клиент на node:net/node:tls.
 *
 * Настройка через переменные окружения:
 *   SMTP_HOST   — сервер, например smtp.mail.ru
 *   SMTP_PORT   — 465 (SSL) или 587 (STARTTLS), по умолчанию 587
 *   SMTP_SECURE — 1 для неявного TLS (порт 465)
 *   SMTP_USER   — логин
 *   SMTP_PASS   — пароль (для mail.ru/яндекса — пароль приложения)
 *   SMTP_FROM   — адрес отправителя, по умолчанию равен SMTP_USER
 *   SMTP_HELO   — имя для приветствия, по умолчанию belaya-mgla.local
 *
 * Если SMTP не настроен, письма не теряются: они попадают в журнал mail_outbox
 * и видны в админ-панели («Почта»), а код подтверждения показывается на странице.
 */
import net from 'node:net';
import tls from 'node:tls';
import crypto from 'node:crypto';

const env = (name, fallback = '') => String(process.env[name] ?? fallback).trim();

function readConfig() {
  const port = Number(env('SMTP_PORT', '587')) || 587;
  return {
    host: env('SMTP_HOST'),
    port,
    secure: env('SMTP_SECURE') === '1' || port === 465,
    user: env('SMTP_USER'),
    pass: env('SMTP_PASS'),
    from: env('SMTP_FROM') || env('SMTP_USER'),
    helo: env('SMTP_HELO') || 'belaya-mgla.local',
    timeout: Number(env('SMTP_TIMEOUT', '15000')) || 15000
  };
}

export function mailConfigured() {
  const cfg = readConfig();
  return Boolean(cfg.host && cfg.from);
}

/** Публичное (безопасное) описание транспорта для админ-панели. */
export function mailStatus() {
  const cfg = readConfig();
  const maskedUser = cfg.user
    ? `${cfg.user.slice(0, 2)}***${cfg.user.includes('@') ? cfg.user.slice(cfg.user.indexOf('@')) : ''}`
    : '';
  return {
    configured: Boolean(cfg.host && cfg.from),
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    from: cfg.from,
    user: maskedUser,
    hint: cfg.host && cfg.from
      ? ''
      : 'SMTP не настроен: письма попадают в журнал и видны ниже, а код подтверждения показывается пользователю на странице.'
  };
}

/* ---------- канал SMTP ---------- */

function createChannel(socket, timeout) {
  let buffer = '';
  let pending = null;
  let timer = null;

  const clearTimer = () => { if (timer) { clearTimeout(timer); timer = null; } };
  const settle = (method, value) => {
    const p = pending;
    pending = null;
    clearTimer();
    if (p) p[method](value);
  };

  const tryFlush = () => {
    if (!pending) return;
    const m = buffer.match(/(?:^|\r\n)(\d{3}) /);
    if (!m) return;
    const start = m.index + (m[0].startsWith('\r\n') ? 2 : 0);
    const end = buffer.indexOf('\r\n', start);
    if (end === -1) return;
    const reply = buffer.slice(0, end);
    buffer = buffer.slice(end + 2);
    settle('resolve', reply);
  };

  const onData = (chunk) => { buffer += chunk.toString('utf8'); tryFlush(); };
  const onError = (err) => settle('reject', err);
  const onClose = () => settle('reject', new Error('SMTP: соединение закрыто'));

  socket.on('data', onData);
  socket.once('error', onError);
  socket.once('close', onClose);

  return {
    read() {
      if (pending) return Promise.reject(new Error('SMTP: одновременное чтение'));
      return new Promise((resolve, reject) => {
        pending = { resolve, reject };
        timer = setTimeout(() => settle('reject', new Error('SMTP: сервер не отвечает')), timeout);
        tryFlush();
      });
    },
    write(line) { socket.write(`${line}\r\n`); },
    async command(line) { this.write(line); return this.read(); },
    raw(text) { socket.write(text); },
    detach() {
      socket.removeListener('data', onData);
      socket.removeListener('error', onError);
      socket.removeListener('close', onClose);
      clearTimer();
    },
    socket
  };
}

function openSocket(cfg) {
  return new Promise((resolve, reject) => {
    const onError = (err) => reject(err);
    const onReady = () => { socket.removeListener('error', onError); resolve(socket); };
    let socket;
    if (cfg.secure) {
      socket = tls.connect({ host: cfg.host, port: cfg.port, servername: cfg.host }, onReady);
    } else {
      socket = net.connect({ host: cfg.host, port: cfg.port }, onReady);
    }
    socket.setTimeout(cfg.timeout, () => socket.destroy(new Error('SMTP: таймаут соединения')));
    socket.once('error', onError);
  });
}

function upgradeSocket(socket, cfg) {
  return new Promise((resolve, reject) => {
    const secureSocket = tls.connect({ socket, servername: cfg.host }, () => resolve(secureSocket));
    secureSocket.once('error', reject);
    secureSocket.setTimeout(cfg.timeout, () => secureSocket.destroy(new Error('SMTP: таймаут TLS')));
  });
}

function expect(reply, code, what) {
  const match = String(reply).match(/(\d{3})[ -]/);
  const got = match ? Number(match[1]) : 0;
  const ok = Array.isArray(code) ? code.includes(got) : got === code;
  if (!ok) {
    const text = String(reply).split('\n').slice(-1)[0] || reply;
    throw new Error(`SMTP ${what}: ожидался код ${code}, получено «${text}»`);
  }
  return String(reply);
}

function encodeHeader(text) {
  const base64 = Buffer.from(String(text), 'utf8').toString('base64');
  const chunks = base64.match(/.{1,60}/g) || [''];
  return chunks.map((chunk) => `=?UTF-8?B?${chunk}?=`).join('\r\n ');
}

function buildMessage(cfg, { to, subject, text }) {
  const domain = (cfg.from.split('@')[1] || 'belaya-mgla.ru').trim();
  const headers = [
    `From: ${encodeHeader('Белая мгла')} <${cfg.from}>`,
    `To: <${to}>`,
    `Subject: ${encodeHeader(subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@${domain}>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="utf-8"',
    'Content-Transfer-Encoding: base64',
    'X-Mailer: Belaya Mgla'
  ].join('\r\n');
  const body = Buffer.from(String(text), 'utf8')
    .toString('base64')
    .replace(/(.{76})/g, '$1\r\n')
    .replace(/\r\n$/, '');
  return `${headers}\r\n\r\n${body}\r\n`;
}

/**
 * Отправить письмо. Бросает Error с понятным текстом при любой проблеме.
 * @param {{to: string, subject: string, text: string}} message
 */
export async function sendMail({ to, subject, text }) {
  const cfg = readConfig();
  if (!cfg.host || !cfg.from) throw new Error('SMTP не настроен');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(to || ''))) throw new Error('Некорректный адрес получателя');

  let socket = await openSocket(cfg);
  let channel = createChannel(socket, cfg.timeout);

  const quit = () => {
    try { channel.detach(); socket.destroy(); } catch { /* уже закрыт */ }
  };

  try {
    expect(await channel.read(), 220, 'приветствие');
    let ehlo = expect(await channel.command(`EHLO ${cfg.helo}`), 250, 'EHLO');
    const caps = ehlo.toUpperCase();

    if (!cfg.secure && caps.includes('STARTTLS')) {
      expect(await channel.command('STARTTLS'), 220, 'STARTTLS');
      channel.detach();
      socket = await upgradeSocket(socket, cfg);
      channel = createChannel(socket, cfg.timeout);
      expect(await channel.command(`EHLO ${cfg.helo}`), 250, 'EHLO после TLS');
    } else if (!cfg.secure && cfg.user) {
      throw new Error('SMTP-сервер не поддерживает STARTTLS — включите SMTP_SECURE=1 (порт 465)');
    }

    if (cfg.user) {
      expect(await channel.command('AUTH LOGIN'), 334, 'AUTH LOGIN');
      expect(await channel.command(Buffer.from(cfg.user, 'utf8').toString('base64')), 334, 'AUTH пользователь');
      expect(await channel.command(Buffer.from(cfg.pass, 'utf8').toString('base64')), 235, 'AUTH пароль');
    }

    expect(await channel.command(`MAIL FROM:<${cfg.from}>`), 250, 'MAIL FROM');
    expect(await channel.command(`RCPT TO:<${to}>`), [250, 251], 'RCPT TO');
    expect(await channel.command('DATA'), 354, 'DATA');
    channel.raw(`${buildMessage(cfg, { to, subject, text })}.\r\n`);
    expect(await channel.read(), 250, 'отправка письма');
    try { expect(await channel.command('QUIT'), 221, 'QUIT'); } catch { /* не критично */ }
    quit();
    return { ok: true, to, subject };
  } catch (err) {
    quit();
    throw err;
  }
}
