/**
 * Генератор заглушек-портретов героев (SVG) в цветах сайта.
 * Запуск: node scripts/gen-hero-avatars.mjs
 * Файлы кладутся в public/assets/img/heroes/<slug>.svg и переиспользуются docs/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { heroes } from '../server/heroes-data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, '..', 'public', 'assets', 'img', 'heroes');

const RARITY = {
  'Легендарный': { ring: '#f2b544', glow: 'rgba(242,181,68,0.35)' },
  'Эпический': { ring: '#b98bff', glow: 'rgba(185,139,255,0.32)' },
  'Редкий': { ring: '#4ea8ff', glow: 'rgba(78,168,255,0.3)' },
  'Обычный': { ring: '#8aa39b', glow: 'rgba(138,163,155,0.25)' }
};

const slugify = (name) => name
  .toLowerCase()
  .replace(/ё/g, 'e')
  .replace(/[^a-zа-я0-9]+/g, '-')
  .replace(/^-|-$/g, '');

const roman = { I: 1, II: 2, III: 3, IV: 4, V: 5 };

function initials(name) {
  const parts = name.trim().split(/\s+/);
  if (parts.length > 1) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.trim().slice(0, 2).toUpperCase();
}

function svg(hero) {
  const r = RARITY[hero.rarity] || RARITY['Обычный'];
  const gen = roman[hero.generation] || 1;
  const marks = initials(hero.name);
  const id = slugify(hero.name);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500" role="img" aria-label="${hero.name} — поколение ${hero.generation}">
  <defs>
    <linearGradient id="bg-${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0d1512"/>
      <stop offset="55%" stop-color="#0a0f0d"/>
      <stop offset="100%" stop-color="#050807"/>
    </linearGradient>
    <radialGradient id="glow-${id}" cx="0.5" cy="0.42" r="0.55">
      <stop offset="0" stop-color="${r.glow}"/>
      <stop offset="70%" stop-color="rgba(8,14,12,0)"/>
    </radialGradient>
    <linearGradient id="rim-${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3ee0a5" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="#3ee0a5" stop-opacity="0"/>
    </linearGradient>
    <pattern id="snow-${id}" width="26" height="26" patternUnits="userSpaceOnUse">
      <circle cx="4" cy="6" r="1" fill="#dff5ec" fill-opacity="0.10"/>
      <circle cx="17" cy="19" r="1.4" fill="#dff5ec" fill-opacity="0.07"/>
    </pattern>
  </defs>

  <rect width="400" height="500" fill="url(#bg-${id})"/>
  <rect width="400" height="500" fill="url(#snow-${id})"/>
  <rect width="400" height="500" fill="url(#glow-${id})"/>

  <!-- силуэт плеч -->
  <path d="M60 500 C70 392 138 340 200 340 C262 340 330 392 340 500 Z" fill="#101b17" stroke="rgba(62,224,165,0.16)" stroke-width="1.5"/>
  <!-- голова -->
  <circle cx="200" cy="232" r="86" fill="#12211c" stroke="${r.ring}" stroke-opacity="0.55" stroke-width="2"/>
  <circle cx="200" cy="232" r="86" fill="url(#glow-${id})"/>

  <text x="200" y="252" text-anchor="middle" font-family="Manrope, Unbounded, system-ui, sans-serif"
        font-size="74" font-weight="800" letter-spacing="2" fill="#e8fff6" fill-opacity="0.92">${marks}</text>

  <text x="200" y="352" text-anchor="middle" font-family="Manrope, system-ui, sans-serif"
        font-size="15" font-weight="600" letter-spacing="3.4" fill="#9fe4cb" fill-opacity="0.75">ПОКОЛЕНИЕ ${hero.generation}</text>

  <!-- нижняя полоса -->
  <rect x="0" y="486" width="400" height="14" fill="url(#rim-${id})"/>
  <rect x="16" y="16" width="64" height="24" rx="12" fill="rgba(62,224,165,0.1)" stroke="${r.ring}" stroke-opacity="0.4"/>
  <text x="48" y="32" text-anchor="middle" font-family="Manrope, system-ui, sans-serif" font-size="11" font-weight="700" fill="${r.ring}">${hero.rarity.toUpperCase()}</text>
</svg>
`;
}

fs.mkdirSync(OUT, { recursive: true });
let count = 0;
for (const hero of heroes) {
  const file = path.join(OUT, `${hero.image.split('/').pop()}`);
  fs.writeFileSync(file, svg(hero));
  count += 1;
}
console.log(`Портретов записано: ${count} → ${path.relative(process.cwd(), OUT)}`);
