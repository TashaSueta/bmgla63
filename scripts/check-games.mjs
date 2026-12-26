/**
 * Прогон игр из content/games в песочнице Node: проверяем, что скрипт
 * инициализируется и отрисовывает кадры без исключений.
 */
import fs from 'node:fs';
import vm from 'node:vm';

const slug = process.argv[2];
const src = fs.readFileSync(`content/games/${slug}/index.html`, 'utf8');
const code = src.match(/<script>([\s\S]*?)<\/script>/)[1];

const errors = [];
const calls = { fillRect: 0, fillText: 0, frames: 0 };

function fakeCtx() {
  const target = {
    canvas: { width: 1280, height: 800 },
    measureText: () => ({ width: 20 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    createPattern: () => null,
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    putImageData: () => {},
    setLineDash: () => {},
    save: () => {},
    restore: () => {}
  };
  return new Proxy(target, {
    get(t, prop) {
      if (prop in t) {
        if (prop === 'fillRect') { calls.fillRect++; }
        if (prop === 'fillText') { calls.fillText++; }
        return t[prop];
      }
      // неизвестное свойство — универсальная заглушка-функция
      return () => {};
    },
    set(t, prop, value) { t[prop] = value; return true; }
  });
}

const listeners = [];
function element(tag = 'canvas') {
  return {
    tagName: tag,
    style: {},
    width: 1280,
    height: 800,
    clientWidth: 1280,
    clientHeight: 800,
    getContext: () => fakeCtx(),
    addEventListener: (type, fn) => listeners.push({ type, fn }),
    removeEventListener: () => {},
    setAttribute: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800, right: 1280, bottom: 800 }),
    requestFullscreen: () => {},
    appendChild: () => {},
    classList: { add() {}, remove() {}, toggle() {} },
    focus: () => {}
  };
}

const canvasEl = element('canvas');
let rafQueue = [];
const sandbox = {
  console,
  Math,
  Date,
  JSON,
  window: null,
  document: {
    getElementById: () => canvasEl,
    querySelector: () => canvasEl,
    querySelectorAll: () => [],
    createElement: () => element('div'),
    addEventListener: (type, fn) => listeners.push({ type, fn }),
    body: element('body'),
    documentElement: element('html'),
    hidden: false
  },
  localStorage: {
    store: {},
    getItem(k) { return this.store[k] ?? null; },
    setItem(k, v) { this.store[k] = String(v); },
    removeItem(k) { delete this.store[k]; }
  },
  requestAnimationFrame: (fn) => { rafQueue.push(fn); return rafQueue.length; },
  cancelAnimationFrame: () => {},
  setTimeout: (fn) => { if (calls.frames < 6) rafQueue.push(fn); return 1; },
  clearTimeout: () => {},
  setInterval: () => 1,
  clearInterval: () => {},
  performance: { now: () => calls.frames * 16.7 },
  devicePixelRatio: 2,
  innerWidth: 1280,
  innerHeight: 800,
  addEventListener: (type, fn) => listeners.push({ type, fn }),
  removeEventListener: () => {},
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  Image: class { constructor() { this.onload = null; } set src(_) { setTimeout(() => this.onload && this.onload(), 0); } },
  navigator: { userAgent: 'node', maxTouchPoints: 0, vibrate: () => {} },
  alert: () => {},
  prompt: () => null
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
sandbox.window.__keys = {};

const ctx = vm.createContext(sandbox);
try {
  vm.runInContext(code, ctx, { timeout: 4000 });
} catch (err) {
  errors.push(`init: ${err.message}`);
  if (process.env.TRACE) errors.push(String(err.stack).split('\n').slice(0, 4).join(' <- '));
}

/* прогоняем кадры */
for (let i = 0; i < 90 && rafQueue.length; i++) {
  const queue = rafQueue;
  rafQueue = [];
  for (const fn of queue) {
    try {
      fn(calls.frames * 16.7);
      calls.frames++;
    } catch (err) {
      errors.push(`frame: ${err.message}`);
      break;
    }
  }
}

/* имитируем нажатия и касания */
const fire = (type, ev = {}) => {
  for (const l of listeners.filter((x) => x.type === type)) {
    try { l.fn({ preventDefault() {}, ...ev }); } catch (err) { errors.push(`${type}: ${err.message}`); }
  }
};
for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', '1', '2', '3', 'r', 'p', 'Enter']) {
  for (const type of ['keydown', 'keyup']) fire(type, { key, clientX: 700, clientY: 400, pointerType: 'mouse', buttons: 1 });
}
for (const type of ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove', 'touchend', 'click']) {
  fire(type, {
    clientX: 700, clientY: 400, pointerType: 'touch', buttons: 1,
    touches: [{ clientX: 700, clientY: 400 }],
    changedTouches: [{ clientX: 760, clientY: 430 }]
  });
}

for (let i = 0; i < 60 && rafQueue.length; i++) {
  const queue = rafQueue;
  rafQueue = [];
  for (const fn of queue) {
    try { fn(calls.frames * 16.7); calls.frames++; } catch (err) { errors.push(`frame2: ${err.message}`); break; }
  }
}

const status = errors.length ? `ОШИБКИ: ${[...new Set(errors)].slice(0, 3).join(' | ')}` : 'ok';
console.log(`${slug.padEnd(16)} кадров ${String(calls.frames).padStart(3)}  ${status}`);
