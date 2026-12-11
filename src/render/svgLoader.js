// svgLoader.js — โหลดสไปรต์ PNG ตามคีย์ (แคช) + SVG สำรองที่วาดด้วยโค้ด (ใช้ระหว่างรอไฟล์หรือเมื่อไม่มีไฟล์ของคีย์นั้น)
// กฎ SVG : viewBox 0 0 64 64 · ฐาน (32,54) · เงาฐาน ellipse opacity .2 · สีจาก SVG_PALETTE เท่านั้น
// ห้ามแตะ Image/Blob/document ตอน import (Node import ได้) · ค่าสีทุกตัวอ่านจาก isoMap.js (ใช้ตอนเรียกฟังก์ชันเท่านั้น)
import { SVG_PALETTE as P, SVG_VIEWBOX, SVG_SHADOW, SEASON_GROUP, SNOW, TERRAIN, darken } from './isoMap.js';

// ---------- svg → ภาพ (Blob URL · แคช) ----------
/** โหลดครั้งเดียว → Promise<HTMLImageElement|null> (พัง = null ไม่ throw) */
export function svgToImage(svgText) {
  return new Promise((resolve) => {
    let url = null;
    try {
      url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }));
    } catch {
      resolve(null);
      return;
    }
    const img = new Image();
    const done = (v) => { URL.revokeObjectURL(url); resolve(v); };
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = url;
  });
}

/** ภาพแรสเตอร์ที่ทำนอกเกม (tools/art/sprites.tsx เรนเดอร์ด้วย raea) แทน SVG พื้นฐาน · 256×256 = สไปรต์ 64 × 4
 *  คีย์ชุดเดียวกับ artKey() · ไฟล์อยู่ที่ RASTER_DIR/<คีย์>.png · ภาพที่ AI วาด (it.svg) ไม่เกี่ยว */
export const RASTER_KEYS = Object.freeze([
  'house0', 'house1', 'house2', 'house3', 'stilt', 'pen', 'tree-base', 'tree-winter', 'peak-base', 'peak-winter',
  'rock', 'cave', 'campfire', 'kiln', 'granary', 'vessel', 'totem', 'invention',
]);
export const RASTER_DIR = './assets/sprites/';
/** ภาพขั้นก่อสร้าง (ticket C4) : แยกจาก RASTER_KEYS เพราะ tools/art/sprites.tsx วนทำ composition ตาม RASTER_KEYS ทุกคีย์ */
export const STAGE_RASTER_KEYS = Object.freeze([
  'house0-frame', 'house0-roof', 'house1-frame', 'house1-roof', 'house3-frame', 'house3-roof', 'stilt-frame', 'pen-frame',
  'site-stakes', 'site-cleared', 'site-scaffold',
  ...['wood', 'clay', 'stone'].flatMap((r) => [1, 2, 3].map((n) => `pile-${r}-${n}`)),
]);
/** แผ่นชาวบ้านชุดท่าที่ 2 (แบก/ตี/พรวน) : ผังคอลัมน์ดูคอมเมนต์หัว composition villagers2 ใน tools/art/sprites.tsx */
export const VILLAGER_SHEET2_PATH = `${RASTER_DIR}villagers2.png`;
const RASTER_SET = new Set([...RASTER_KEYS, ...STAGE_RASTER_KEYS]);
/** มีไฟล์แรสเตอร์ของคีย์นี้ไหม */
export const hasRaster = (key) => RASTER_SET.has(key);
/** path ของภาพแรสเตอร์ตามคีย์ หรือ null ถ้าไม่มี */
export const rasterPath = (key) => (RASTER_SET.has(key) ? `${RASTER_DIR}${key}.png` : null);

/** โหลดภาพจาก URL (ไฟล์ในโปรเจกต์เท่านั้น) · พัง = null */
function urlToImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/** ตัวแคช : get(svg) / url(path) คืนภาพที่โหลดเสร็จ หรือ null (กำลังโหลด/พัง) และเริ่มโหลดให้เองครั้งแรก */
export function createSvgLoader() {
  const cache = new Map();
  const pending = new Set();
  const load = (key, make) => {
    if (cache.has(key)) return cache.get(key);
    if (!pending.has(key)) {
      pending.add(key);
      make(key).then((img) => { cache.set(key, img); pending.delete(key); });
    }
    return null;
  };
  return {
    get: (svgText) => load(svgText, svgToImage),
    url: (path) => load(path, urlToImage),
    clear() { cache.clear(); },
  };
}

// ---------- SVG ของพื้นฐาน (สร้างครั้งเดียวตอนเรียกครั้งแรก · ไม่แตะจานสีตอน import) ----------
const poly = (pts, fill) => `<polygon points="${pts}" fill="${fill}"/>`;
const path = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
const ell = (cx, cy, rx, ry, fill) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}"/>`;
const line = (a, b, stroke, wd) => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${stroke}" stroke-width="${wd}" stroke-linecap="round"/>`;
const shadow = (rx, ry) => `<ellipse cx="32" cy="54" rx="${rx}" ry="${ry}" fill="${SVG_SHADOW}" opacity="0.2"/>`;
const svg = (...shapes) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${SVG_VIEWBOX}">${shapes.join('')}</svg>`;
const RIGHT = 0.75;
const TREE_TONE = { hi: 1.14, mid: 0.88, low: 0.62 };   // ตัวคูณความสว่างของหน้าตัดเรือนยอด

/** บ้านตามระดับ shelter 0..3 : เพิงหญ้า → กระท่อมไผ่ → บ้านดิน → เรือนซุง (ผนังซ้ายสว่าง ขวาเข้ม) */
function houseSvg(tier) {
  const walls = [[P.wood, P.woodDark], [P.wood, P.woodDark], [P.clay, P.clayDark], [P.wood, P.woodDark]][tier];
  const roof = [[P.gold, P.copper], [P.gold, P.copper], [P.gold, P.copper], [P.woodDark, P.soil]][tier];
  const h = tier === 0 ? 8 : 0;   // เพิงเตี้ย
  return svg(
    shadow(18, 7),
    poly(`14,45 32,54 32,${40 + h} 14,${31 + h}`, walls[0]),
    poly(`32,54 50,45 50,${31 + h} 32,${40 + h}`, walls[1]),
    poly(`10,${32 + h} 32,${43 + h} 32,${12 + h * 1.5}`, roof[0]),
    poly(`32,${43 + h} 54,${32 + h} 32,${12 + h * 1.5}`, roof[1]),
    poly('20,48 26,51 26,43 20,40', P.woodDark),
    tier >= 3 ? poly('42,26 46,24 46,14 42,16', P.stoneDark) : line([32, 12 + h], [20, 37], P.soil, 1.2),
  );
}

const campfire = () => svg(
  shadow(15, 6), ell(32, 51, 14, 6.5, P.stone), ell(32, 51, 10.5, 4.5, P.stoneDark),
  poly('20,52 34,46 36,49 22,55', P.wood), poly('44,52 30,46 28,49 42,55', P.woodDark),
  path('M32 22 C40 32 42 40 38 47 C35 50 29 50 26 47 C23 40 27 32 32 22 Z', P.fire),
  path('M32 33 C36 38 37 43 35 47 C33 49 30 49 29 47 C27 43 29 38 32 33 Z', P.gold),
  poly('12,52 16,48 19,53 14,55', P.stone), poly('48,52 52,48 55,53 50,55', P.stoneDark),
);

const vesselStore = () => svg(
  shadow(20, 7),
  path('M26 28 L20 31 C13 38 14 48 21 53 L26 54 Z', P.clay), path('M26 28 L32 31 C39 38 38 48 31 53 L26 54 Z', P.clayDark),
  ell(26, 28, 6, 2.2, P.soil), ell(26, 28, 4, 1.3, P.woodDark),
  path('M44 38 L40 40 C35 44 36 51 41 54 L44 54 Z', P.clay), path('M44 38 L48 40 C53 44 52 51 47 54 L44 54 Z', P.clayDark),
);

/** ยุ้งฉางยกพื้น */
const granary = () => svg(
  shadow(18, 7),
  poly('20,54 23,54 23,42 20,40', P.woodDark), poly('41,54 44,54 44,40 41,42', P.woodDark),
  poly('18,42 32,48 32,26 18,22', P.wood), poly('32,48 46,42 46,22 32,26', P.woodDark),
  poly('14,24 32,32 32,8', P.gold), poly('32,32 50,24 32,8', P.copper),
  poly('26,44 30,46 30,36 26,34', P.soil),
);

/** เตา/เตาเผาดิน : โดมดินเหนียวมีปากเตาไฟ */
const kiln = () => svg(
  shadow(19, 7),
  path('M12 52 C12 28 22 18 32 18 L32 54 Z', P.clay), path('M52 52 C52 28 42 18 32 18 L32 54 Z', P.clayDark),
  path('M24 54 L24 44 Q32 36 40 44 L40 54 Z', P.woodDark), path('M28 54 L28 48 Q32 44 36 48 L36 54 Z', P.fire),
  poly('29,18 35,18 35,8 29,8', P.stoneDark), poly('8,53 14,49 18,54 12,56', P.stone),
);

const totem = () => svg(
  shadow(13, 5),
  poly('20,52 32,55 32,48 20,45', P.stone), poly('32,55 44,52 44,45 32,48', P.stoneDark),
  poly('28,47 32,48 32,12 28,11', P.wood), poly('32,48 36,47 36,11 32,12', P.woodDark),
  poly('28,22 32,23 32,30 28,29', P.gold), poly('32,23 36,22 36,29 32,30', P.copper),
  path('M32 1 C37 6 38 10 36 13 L28 13 C26 10 27 6 32 1 Z', P.fire),
);

const invention = () => svg(
  shadow(17, 7),
  poly('16,50 19,51 19,26 16,25', P.wood), poly('45,48 48,47 48,24 45,25', P.woodDark),
  poly('12,28 32,39 32,16', P.gold), poly('32,39 52,28 32,16', P.copper),
  poly('20,48 32,54 44,48 32,42', P.soil), poly('20,48 32,54 32,57 20,51', P.clay), poly('32,54 44,48 44,51 32,57', P.clayDark),
);

/** ก้อนหินมน : 3 หน้าตัด (บนสว่าง ซ้ายกลาง ขวาเข้ม) + ก้อนเล็ก */
const rock = () => svg(
  shadow(18, 7),
  poly('14,49 18,41 25,35 28,45 26,55 18,54', P.iron), poly('25,35 36,33 45,38 41,45 28,45', P.stone),
  poly('28,45 41,45 45,38 50,45 47,52 37,56 26,55', P.stoneDark), poly('8,53 11,49 16,48 19,52 14,56', P.stone),
);

const caveMouth = () => svg(
  shadow(22, 7),
  poly('6,54 12,34 26,20 32,54', P.stone), poly('32,54 26,20 46,24 58,40 58,54', P.stoneDark),
  path('M21 54 L21 42 Q32 27 43 42 L43 54 Z', P.woodDark), poly('44,52 50,45 56,50 52,55', P.iron),
);

/** ต้นไม้ทรงหยดน้ำแบบโลโพลีมน : เรือนยอดเหลี่ยมตัดมุม ซ้ายสว่าง ขวาเข้ม มีหน้าตัดไฮไลต์บนซ้ายและเงาล่างขวา */
function treeSvg(g) {
  const leaf = TERRAIN.forest.accent[g], side = darken(leaf, RIGHT);
  const cap = g === 'winter' ? [poly('32,4 27,9 23,17 28,20 32,15 36,20 41,17 37,9', SNOW)] : [];
  return svg(
    shadow(13, 5), poly('30,54 32,54 32,42 30,42', P.wood), poly('32,54 35,54 35,42 32,42', P.woodDark),
    poly('32,4 27,9 22,19 19,31 21,40 26,45 32,47', leaf), poly('32,4 37,9 42,19 45,31 43,40 38,45 32,47', side),
    poly('32,4 27,9 22,19 27,23 32,15', darken(leaf, TREE_TONE.hi)), poly('32,47 38,45 43,40 45,31 38,35 32,39', darken(leaf, TREE_TONE.low)),
    poly('19,31 21,40 26,45 32,47 32,39 26,35', darken(leaf, TREE_TONE.mid)), ...cap,
  );
}

function peakSvg(g) {
  const rockTop = TERRAIN.rock.top[g][0], snow = TERRAIN.rock.accent[g], k = 1 - TERRAIN.rock.dark;
  return svg(
    shadow(24, 9), poly('32,4 20,26 8,50 32,56', rockTop), poly('32,4 44,30 56,50 32,56', darken(rockTop, k)),
    poly('8,50 13,38 21,43 20,52', darken(rockTop, 1.08)), poly('56,50 52,40 45,44 44,52', darken(rockTop, k * 0.9)),
    poly('32,4 23.5,19.5 27,18 29.5,22 32,18', snow), poly('32,4 39,17 36,17.5 34,23 32,18', darken(snow, 0.88)),
  );
}

/** ชุดกลางของไซต์ก่อสร้าง (ใช้ระหว่างรอไฟล์ PNG) : หมุดปักมุม · ดินที่ถางแล้ว · โครงนั่งร้าน */
const siteStakes = () => svg(
  shadow(17, 6), ell(32, 50, 17, 7, P.soil),
  ...[[18, 48], [46, 48], [26, 55], [38, 55]].map(([x, y]) => poly(`${x - 1.5},${y} ${x + 1.5},${y} ${x + 1},${y - 10} ${x - 1},${y - 10}`, P.wood)),
);
const siteCleared = () => svg(shadow(19, 7), ell(32, 50, 19, 8, P.soil), ell(32, 50, 14, 5.5, P.clay), line([14, 51], [50, 51], P.woodDark, 1.2));
const siteScaffold = () => svg(
  shadow(18, 7), ell(32, 50, 17, 7, P.soil),
  poly('18,50 21,51 21,26 18,25', P.wood), poly('43,51 46,50 46,25 43,26', P.woodDark), poly('30,56 34,56 34,30 30,30', P.wood),
  line([18, 27], [46, 27], P.woodDark, 2.2), line([20, 38], [44, 38], P.wood, 2), line([18, 26], [32, 17], P.wood, 2), line([46, 26], [32, 17], P.woodDark, 2),
);
/** สีกอง (คำนวณตอนเรียก เพราะ P มาจาก isoMap.js ที่ import วนกัน) */
const pileColor = (res) => ({ wood: [P.wood, P.woodDark], clay: [P.clay, P.clayDark], stone: [P.stone, P.stoneDark] }[res] || [P.wood, P.woodDark]);
/** กองวัสดุ n = 1..3 : ก้อน/ท่อนมากขึ้นตามระดับ */
function pileSvg(res, n) {
  const [a, b] = pileColor(res), spots = [[32, 50, 9], [24, 47, 7], [40, 47, 7]].slice(0, n);
  return svg(shadow(14, 5), ...spots.map(([x, y, r], i) => (res === 'wood'
    ? poly(`${x - r},${y} ${x + r},${y - 3} ${x + r},${y + 3} ${x - r},${y + 6}`, i % 2 ? b : a)
    : ell(x, y, r, r * 0.65, i % 2 ? b : a))));
}

const memo = new Map();
const once = (key, fn) => { if (!memo.has(key)) memo.set(key, fn()); return memo.get(key); };

const SEASONAL = ['tree', 'peak'];

/** คีย์ภาพตามชนิด : tree/peak ตามฤดู (tree-winter) · อื่น ๆ ใช้ชื่อชนิดเป็นคีย์ตรง ๆ */
export function artKey(kind, season) {
  return SEASONAL.includes(kind) ? `${kind}-${SEASON_GROUP[season] || 'base'}` : kind;
}

const SVG_ART = {
  'site-stakes': siteStakes, 'site-cleared': siteCleared, 'site-scaffold': siteScaffold,
  campfire, rock, cave: caveMouth, kiln, granary, vessel: vesselStore, totem, invention,
  'tree-base': () => treeSvg('base'), 'tree-winter': () => treeSvg('winter'),
  'peak-base': () => peakSvg('base'), 'peak-winter': () => peakSvg('winter'),
};

/** SVG ของพื้นฐานตามคีย์จาก artKey() */
export function baseArt(key) {
  const pile = /^pile-(\w+)-(\d)$/.exec(key);
  if (pile) return once(key, () => pileSvg(pile[1], Number(pile[2])));
  if (/-(frame|roof)$/.test(key)) key = 'site-scaffold';
  if (/^house\d$/.test(key)) return once(key, () => houseSvg(Number(key.slice(5))));
  return once(key, SVG_ART[key] || invention);
}
