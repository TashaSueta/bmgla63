/** Чтение ICY-метаданных интернет-радио («сейчас играет»). */
import http from 'node:http';
import https from 'node:https';

const cache = new Map();
const TTL = 20_000;

function fetchIcy(url, redirects = 0) {
  return new Promise((resolve) => {
    let target;
    try {
      target = new URL(url);
    } catch {
      return resolve(null);
    }
    const client = target.protocol === 'http:' ? http : https;
    const req = client.request(
      {
        hostname: target.hostname,
        port: target.port || (target.protocol === 'http:' ? 80 : 443),
        path: `${target.pathname}${target.search}`,
        method: 'GET',
        headers: {
          'Icy-MetaData': '1',
          'User-Agent': 'BelayaMglaPlatform/1.0',
          Accept: '*/*'
        }
      },
      (res) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects < 3) {
          res.destroy();
          return resolve(fetchIcy(new URL(res.headers.location, target).toString(), redirects + 1));
        }
        if (res.statusCode !== 200) {
          res.destroy();
          return resolve(null);
        }
        const metaInt = parseInt(res.headers['icy-metaint'], 10);
        if (!metaInt) {
          res.destroy();
          return resolve(null);
        }
        let received = 0;
        let settled = false;
        const done = (value) => {
          if (settled) return;
          settled = true;
          res.destroy();
          resolve(value);
        };
        res.on('data', (chunk) => {
          const blockStart = received + metaInt;
          const chunkStart = received;
          received += chunk.length;
          if (received < metaInt) return;
          if (chunkStart + chunk.length <= metaInt) return;
          const offsetInChunk = metaInt - chunkStart;
          const lengthByte = chunk[offsetInChunk];
          if (lengthByte === undefined) return;
          const metaLength = lengthByte * 16;
          if (!metaLength) return done(null);
          const metaSlice = chunk.subarray(offsetInChunk + 1, offsetInChunk + 1 + metaLength).toString('utf8');
          const match = /StreamTitle='(.*?)';/.exec(metaSlice);
          done(match ? match[1].trim() : null);
          void blockStart;
        });
        res.on('error', () => done(null));
        res.on('end', () => done(null));
      }
    );
    req.setTimeout(4000, () => {
      req.destroy();
      resolve(null);
    });
    req.on('error', () => resolve(null));
    req.end();
  });
}

export async function nowPlaying(url) {
  const cached = cache.get(url);
  if (cached && Date.now() - cached.at < TTL) return cached.title;
  const title = await fetchIcy(url);
  cache.set(url, { title, at: Date.now() });
  return title;
}
