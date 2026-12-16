// isoMap.js — แผนที่ 2.5D ช่องหกเหลี่ยม 48×48 แบบโลโพลีโค้งมน (Canvas 2D) : ค่าคงที่ภาพทั้งหมด · การฉาย · สร้างแผนที่ · วาดพื้น
// หมอก (จาก snapshot.vis) · Viewport Culling · แคชพื้น · กล้อง · createIsoView(canvas)
// import จาก src/sim ได้เฉพาะ map.js (เรขาคณิตและการสร้างแผนที่) กับ gameDb.js · อ่านแค่ snapshot (buildRenderSnapshot) · ห้ามแตะ document ตอน import
// ช่องเรียงแบบแถวเหลื่อม (odd-r) : ช่อง (x,y) ในแถวคี่เลื่อนขวาครึ่งช่อง
// พิกัดต่อเนื่อง plan (px,py) : 1 หน่วย = ระยะระหว่างจุดกลางช่องที่ติดกัน · ใช้กับชาวบ้านและของบนแผนที่
import { createEntities, setPlaceOverlay } from './entities.js';
import { START, WEAR } from '../sim/gameDb.js';
import {
  MAP, BIOME_SHAPE, BIOME_RIVERBANK, TILE_TYPE, S3, ROW, HEX_DIRS,
  tileHash, tileAt, planOf, neighbor, hexDist, tileAtPoint, mapKey, edgeIndex, buildMap as buildSimMap,
} from '../sim/map.js';

// แผนที่ย้ายไป src/sim/map.js แล้ว : re-export ชื่อเดิมไว้ให้ entities.js และเครื่องมือ
export { MAP, BIOME_SHAPE, BIOME_RIVERBANK, TILE_TYPE, tileHash, tileAt, planOf, neighbor, hexDist, tileAtPoint, mapKey };

// ====================== ค่าคงที่ภาพ (ที่เดียวของโปรเจกต์) ======================
/** r = รัศมีช่อง (px) · squash = ความเอียงกล้อง · heightStep = px ต่อ 1 ระดับ · waterDrop = ผิวน้ำต่ำกว่าพื้น (ระดับ) */
export const HEX = Object.freeze({ r: 35, squash: 0.62, heightStep: 15, slabLevels: 3, waterDrop: 0.25, lipPx: 4, maxLevel: 7 });
/** มุมโค้ง : frac = ระยะตัดจากมุมตามขอบ (0.5 = โค้งชนกันกลางขอบ) · segs = จำนวนเหลี่ยมต่อมุม · handle = ความป่อง · shades = เฉดผนังตามทิศ */
export const ROUND = Object.freeze({ frac: 0.5, segs: 6, handle: 0.55, shades: 5, light: 0.05 });
/** แคชพื้น : วาดภูมิประเทศลงภาพเดียวแล้วใช้ซ้ำทุกเฟรม · scales = ความละเอียดที่เลือกได้ · ใหญ่เกิน maxPixels = วาดสดเฉพาะช่องในจอ */
export const CACHE = Object.freeze({ maxPixels: 14e6, scales: Object.freeze([0.5, 0.75, 1, 1.5, 2]), pad: 16 });

export const VIEW = Object.freeze({
  zoomMin: 0.35, zoomMax: 2.5, wheelStep: 1.12, dragThreshold: 5, touchThreshold: 16, cullMargin: 96,
  spriteScale: 1.15, spriteAnchor: Object.freeze({ x: 32, y: 54 }), fitPad: Object.freeze({ x: 160, y: 200 }),
  portraitBoost: 1.8,   // จอแนวตั้ง : ยอมตัดขอบซ้ายขวาให้ค่ายใหญ่ขึ้น (ไม่เกินพอดีแนวตั้ง)
});
/** หมอก : ช่องที่ยังไม่เห็นเป็นแผ่นแบนสองโทน · edgeAlpha = ความทึบของช่องขอบหมอก (snapshot.vis = 2) */
export const FOG = Object.freeze({ edgeAlpha: 0.5, plane: Object.freeze(['#2A3640', '#2E3A45']), planeLevel: 0.4 });
/** ขนาดเงาใต้เท้าเทียบผู้ใหญ่ · เฟรมเดินต่อวินาที · spread = ระยะเยื้องข้างตาม hash ของ id (หน่วย plan) */
export const FOLK = Object.freeze({ childK: 0.7, elderK: 0.92, stepFps: 8, spread: 0.3 });
/** ต้นไม้ หิน ภูเขา : ระยะกระจายจากกลางช่อง (หน่วย plan) และขนาด */
export const SCATTER = Object.freeze({ treeSpread: 0.32, treeScaleMin: 0.9, treeScaleMax: 1.2, rockScale: 0.8, peakScale: 1.25 });
/** สไปรต์ของอาคารตามชนิดใน gameDb (DESIGN 11) : key = ไฟล์ใน assets/sprites · scale = ขนาดเทียบสไปรต์ 64 */
export const SITE_SPRITE = Object.freeze({
  campfire: { key: 'campfire', scale: 0.95 }, kiln: { key: 'kiln', scale: 0.9 },
  tent: { key: 'house0', scale: 0.85 }, gable_house: { key: 'house3', scale: 0.85 }, family_house: { key: 'house3', scale: 0.95 },
  storehouse: { key: 'granary', scale: 0.9 }, pen: { key: 'pen', scale: 0.9 },
});
export const SITE_SPRITE_DEFAULT = Object.freeze({ key: 'invention', scale: 0.85 });
/** ช่องที่ถางแล้ว (cover = ดินเปล่า) : ค่าของ w.cover · สีดินถาง · ขนาดเทียบหกเหลี่ยม · จุดดินหยาบต่อช่อง */
export const GROUND_VIEW = Object.freeze({ coverBare: 1, soil: 'rgba(122,92,62,0.82)', soilDark: 'rgba(86,62,40,0.55)', inset: 0.84, specks: 4, speckRx: 3.4, speckRy: 1.4 });
/** แปลงปลูก (วาดด้วยโค้ด) : ร่องดิน 5 แถวตามแกนนอน · ระยะ crop 0 ดินไถ · 1 หว่าน · 2 โต · 3 สุก · ความสูงต้น (px บนแผน) */
export const FARM_VIEW = Object.freeze({
  mud: '#6E5A3C', radius: 0.52, points: 28, waves: Object.freeze([[3, 0.16], [5, 0.09]]), salt: 71,
  sprout: '#8FBF6A', ripe: '#E8C55A', ripeCrop: 3, sowMinScale: 0.4, sowDot: 1.5,
});
/** สัตว์ในคอก : แถวในแผ่น animals.png (0 หมู · 1 แพะ) · คอลัมน์ยืนหน้า 8 · ช่อง 160×144 เท้า (80,104) · จุดยืนในคอก (หน่วย plan จากกลางช่อง) */
export const HERD_VIEW = Object.freeze({
  path: './assets/sprites/animals.png', cell: Object.freeze([160, 144]), foot: Object.freeze([80, 104]), standCol: 8, rows: Object.freeze([0, 1]), scale: 0.3,
  spots: Object.freeze([[-0.17, 0.02], [0.17, -0.04], [0.0, 0.2], [-0.04, -0.17], [0.24, 0.17], [-0.26, -0.12]]), bobPx: 0.7, bobHz: 1.3,
});
/** สัตว์ป่า (แผ่น animals.png แถว 4 หมาป่า 5 หมูป่า · คอลัมน์ 0–3 เดินหน้า(ซ้ายล่าง) 4–7 เดินหลัง(ขวาบน) 8 ยืนหน้า 9 ยืนหลัง) และคนนอก (แผ่น outsiders.png แถว 0–1 คนป่า 2–3 โจร · คอลัมน์หน้า 0–3 เดิน 4 ยืน 5–6 ฟัน · หลัง 7–13 ชุดเดียวกัน · หันไปทางขวา)
 *  ช่อง animals 160×144 เท้า (80,104) · outsiders 64×96 เท้า (32,80) · rows = แถวแรกของแต่ละชนิด (คนนอกบวก look % 2) · fps = ความเร็วเฟรมเดิน · shadow = เงาที่เท้า [rx, ry] */
export const CREATURE_VIEW = Object.freeze({
  sheetOf: Object.freeze({ wolf: 'animals', boar: 'animals', tribe: 'outsiders', bandit: 'outsiders' }),
  animals: Object.freeze({ path: './assets/sprites/animals.png', cell: Object.freeze([160, 144]), foot: Object.freeze([80, 104]), scale: 0.3, rows: Object.freeze({ wolf: 4, boar: 5 }), walk: Object.freeze([0, 4]), standCol: Object.freeze([8, 9]), frames: 4, fps: 7, shadow: Object.freeze([6, 2.4]) }),
  outsiders: Object.freeze({
    path: './assets/sprites/outsiders.png', cell: Object.freeze([64, 96]), foot: Object.freeze([32, 80]), scale: 0.25, rows: Object.freeze({ tribe: 0, bandit: 2 }), looks: 2, shadow: Object.freeze([4, 1.8]),
    front: Object.freeze({ walk: 0, stand: 4, fight: 5 }), back: Object.freeze({ walk: 7, stand: 11, fight: 12 }), frames: Object.freeze({ walk: 4, stand: 1, fight: 2 }), fps: Object.freeze({ walk: 8, stand: 1, fight: 2.5 }),
  }),
  shadowColor: 'rgba(0,0,0,0.22)',
  /** วงปรปักษ์ใต้เท้า (หมาป่า หมูป่า โจร และคนป่าเมื่อเป็นศัตรู) */
  hostileRing: Object.freeze({ rx: 12, ry: 5, fill: 'rgba(214,40,30,0.32)', edge: 'rgba(240,60,46,0.8)' }),
});
/** ควันกองไฟ : ก้อนควันลอยขึ้นเป็นวง (ต่อกอง) · ขนาด/ความสูงเป็น px บนแผน */
export const SMOKE = Object.freeze({ puffs: 5, rise: 38, drift: 7, sway: 4, rMin: 2.6, rMax: 8, alpha: 0.34, rgb: '206,202,196', hz: 0.3, lift: 14 });
/** กองไฟดับ : รูปหลายเหลี่ยมในภาพ 256×256 ที่เปลวไฟอยู่ (ตัดทิ้ง) แล้ววาดกองเถ้าแทน · [[x, y], ...] */
export const DEAD_FIRE = Object.freeze({ flame: Object.freeze([[128, 74], [150, 118], [172, 150], [172, 196], [84, 196], [84, 150], [106, 118]]), haze: 'rgba(40,46,60,0.22)', ash: '#4A423B', ashEdge: '#6A6057', char: '#2A2320', cx: 128, cy: 164, rx: 40, ry: 17 });
export const DETAIL = Object.freeze({
  puddlesMin: 1, puddlesMax: 2, puddleRx: 8, puddleRy: 3.6, reeds: 5, reedH: 9, reedSpread: 18, reedWidth: 1.3,
  saltPatches: 3, saltRx: 6, saltRy: 2.6, shallowWidth: 3, shallowAlpha: 0.55, waveCount: 2, waveAlpha: 0.5,
});
export const WEATHER = Object.freeze({
  fireRadius: 120, fireRadiusWinter: 200, flicker: 0.06, snowCount: 90, snowSpeed: 38, snowSize: 2.2, snowDrift: 18,
  rainCount: 130, rainSpeed: 520, rainLen: 12, rainSlant: 4, rainColor: 'rgba(200,220,235,0.45)',
});

/** จานสี SVG ตามสเปก 08 (ห้ามเพิ่ม) · SVG_SHADOW ใช้ได้เฉพาะ ellipse เงาฐานที่ (32,54) */
export const SVG_PALETTE = Object.freeze({
  soil: '#8B5A2B', clay: '#B85D3B', clayDark: '#8F4529', wood: '#6E4B32', woodDark: '#4F3522',
  leaf: '#4F7742', leafDark: '#38592E', stone: '#7D848B', stoneDark: '#4B5259',
  greenOre: '#3B8C75', copper: '#C87D4B', redOre: '#8C3B3B', iron: '#5A626A', fire: '#F08A24', gold: '#E8C55A',
});
export const SVG_SHADOW = '#000';
export const SVG_VIEWBOX = '0 0 64 64';

export const SEASON_GROUP = Object.freeze({ spring: 'base', summer: 'base', rain: 'base', winter: 'winter' });
const by = (base, autumn, winter) => Object.freeze({ base, autumn, winter });
/** จานสีภูมิประเทศ 4 ฤดู (สเปก 08 ข้อ 3) : top = สีหน้าบน 1–2 โทน · dark = ด้านเงาเข้มขึ้นกี่ส่วน · accent = สีเสริม */
export const TERRAIN = Object.freeze({
  rock: { top: by(['#7D848B'], ['#73787E'], ['#9AA6B2']), dark: 0.22, accent: by('#E8EEF2', '#E8EEF2', '#E8EEF2') },
  forest: { top: by(['#3F6636'], ['#7A6A34'], ['#5B737A']), dark: 0.25, accent: by('#4F7742', '#9E5E32', '#5B737A') },
  plain: { top: by(['#6B8E4E', '#7C9658'], ['#A88B4A'], ['#C7D3DC']), dark: 0.2, accent: by('#7C9658', '#A88B4A', '#C7D3DC') },
  clay: { top: by(['#8B6B4A', '#7A5C3E'], ['#75583B'], ['#7A8691']), dark: 0.22, accent: by('#7A5C3E', '#75583B', '#7A8691') },
  water: { top: by(['#3B8B99'], ['#357885'], ['#9EC6D4']), dark: 0.18, accent: by('#64B1BC', '#5A9FAB', '#C4DDE6') },
  marsh: { top: by(['#4D664B'], ['#5C5E42'], ['#728582']), dark: 0.25, accent: by('#3E5C54', '#4E5238', '#5E726F') },
  salt: { top: by(['#C2A878'], ['#B59868'], ['#B8B4A6']), dark: 0.2, accent: by('#E8E4D8', '#DCD6C6', '#D6D6CC') },
});
/** ชนิดช่อง → แถวในตารางจานสี */
export const TILE_ROW = Object.freeze({
  stream: 'water', lowland: 'clay', plain: 'plain', upland: 'plain', forest: 'forest', cave: 'rock', peak: 'rock', salt_flat: 'salt', marsh: 'marsh',
});
export const STRATA = Object.freeze({ upper: '#6E4B32', lower: '#4A3222', winterTint: '#1E3C6E', winterAlpha: 0.18, dark: 0.3 });
export const WATER_WALL = Object.freeze({ k: 0.72 });
export const BRIDGE = Object.freeze({ plank: ['#B98A55', '#A5763F'], rail: '#5E4630', shadow: 'rgba(20,28,34,0.35)', planks: 6, lift: 2, scale: 0.92 });
/** ทางเดิน (DESIGN 11) : color/alpha/width = สามจุดยึด faint dirt packed ไล่ต่อเนื่องตามค่า W (ไม่กระโดดเป็นขั้น) · width = px บนโลก
 *  jitter = ระยะเยื้องจุดกลางช่อง (หน่วย plan) ตาม tileHash · tipWidth/tipAlpha = ปลายทางที่ลากเข้าจุดกลางแล้วจาง · maxScale = ความละเอียดชั้นทางสูงสุด · fadeSec = เฟดชั้นเก่า→ใหม่ (วินาทีจริง) */
export const ROAD = Object.freeze({
  color: Object.freeze(['#C2C58A', '#9A7347', '#5E4129']), alpha: Object.freeze([0.5, 0.8, 0.95]), width: Object.freeze([3.5, 7, 12]),
  jitter: 0.08, tipWidth: 0.7, tipAlpha: 0.55, samples: 10, maxScale: 1, fadeSec: 2, salt: 160,
});
export const BACKGROUND = Object.freeze({ spring: '#3F5A66', summer: '#3D5B6A', rain: '#38505C', winter: '#47586A' });
/** ชั้นสีทับทั้งฉากตามฤดู (ฤดูแล้งอุ่น ฤดูฝนหม่นเย็น) และตามอากาศที่ sim ส่งมา (weather.flood / drought / rain) */
export const SEASON_TINT = Object.freeze({ spring: null, summer: ['#E8B65A', 0.07], rain: ['#3E5A6A', 0.16], winter: ['#9DB8DD', 0.08] });
export const WEATHER_TINT = Object.freeze({ flood: ['#4A6670', 0.18], drought: ['#C8963C', 0.1], rain: ['#2B3440', 0.14] });
/** เฟดข้ามฤดู : วินาทีจริง (ไม่ขึ้นกับความเร็วเกม) · สีทับ/พื้น/ฝน/หิมะค่อย ๆ เปลี่ยนตลอดช่วงนี้ */
export const SEASON_FADE = Object.freeze({ sec: 3 });
/** น้ำท่วมช่อง (weather.flooded) : สีน้ำทับพื้นช่อง · inset 1 = เต็มช่อง · คลื่นเล็กขยับตามเวลา */
export const FLOOD_VIEW = Object.freeze({ fill: 'rgba(112,96,76,0.82)', edge: 'rgba(78,66,52,0.7)', wave: 'rgba(170,150,120,0.55)', inset: 1, waves: 3, waveW: 9, waveHz: 0.6, shimmer: 0.08 });
/** กลางวันกลางคืน : สีทับสองโทนไล่ตาม clock.light (1 = สว่าง) · maxAlpha = ความเข้มตอนมืดสุด */
export const NIGHT = Object.freeze({ dusk: '#3A2A4A', dark: '#0A1230', maxAlpha: 0.6, curve: 0.85 });
export const FIRE_GLOW = Object.freeze({
  rgb: '240,138,36', alpha: Object.freeze({ spring: 0.35, summer: 0.35, rain: 0.4, winter: 0.55 }), nightBoost: 0.6,
  mid: 'rgba(232,197,90,0.18)', edge: 'rgba(240,138,36,0)',
});
export const SNOW = '#F2F6FA';
export const VILLAGER = Object.freeze({
  skin: ['#E3B48C', '#C98F64', '#A8744F'], cloth: ['#6E4B32', '#8C3B3B', '#3B8C75', '#7D848B', '#C87D4B'], shadow: 'rgba(0,0,0,0.22)',
  hair: '#3B2A20', grey: '#B9B4AA',
  /** แผ่นภาพจาก raea (tools/art/sprites.tsx · composition "villagers") : แถว = ผิว × เสื้อ · คอลัมน์ = villagerColumns()
   *  ช่อง 64×96 (4 เท่าของขนาดบนจอ) · เท้าอยู่ที่ (32, 80) · หันไปทางขวา (เดินซ้าย = กลับด้าน) */
  sheet: Object.freeze({ path: './assets/sprites/villagers.png', cell: Object.freeze([64, 96]), foot: Object.freeze([32, 80]), scale: 0.25 }),
});
/** ท่าในแผ่นชาวบ้านตามวัยและทิศ (front = หันเข้ากล้อง · back = หันหลังเดินขึ้นจอ) · ลำดับนี้คือลำดับคอลัมน์ */
const POSE_SET = (front, back) => Object.freeze({ front: Object.freeze(front), back: Object.freeze(back) });
export const VILLAGER_POSES = Object.freeze({
  adult: POSE_SET(['stand', 'walk', 'log', 'pot', 'sit', 'scoop', 'chop'], ['stand', 'walk', 'log', 'pot']),
  elder: POSE_SET(['stand', 'walk', 'sit'], ['stand', 'walk']),
  child: POSE_SET(['stand', 'walk', 'sit'], ['stand', 'walk']),
});
/** จำนวนเฟรมต่อท่า (ไม่อยู่ในตาราง = 1) · walk/log/pot = รอบก้าว · chop = ยกขวาน/ฟันลง */
export const POSE_FRAMES = Object.freeze({ walk: 4, log: 4, pot: 4, chop: 2 });
/** คอลัมน์ทั้งแผ่นเรียงซ้ายไปขวา : [{ age, facing, pose, frame }] · ใช้ทั้งตอนเรนเดอร์ (tools/art) และตอนวาด (entities.js) */
export function villagerColumns() {
  const cols = [];
  for (const [age, set] of Object.entries(VILLAGER_POSES)) {
    for (const facing of ['front', 'back']) {
      for (const pose of set[facing]) for (let frame = 0; frame < (POSE_FRAMES[pose] || 1); frame++) cols.push({ age, facing, pose, frame });
    }
  }
  return cols;
}

// ====================== สี + ตัวช่วย ======================
const toRgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toHex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export const mixHex = (a, b, k) => { const cb = toRgb(b); return toHex(toRgb(a).map((v, i) => v + (cb[i] - v) * k)); };
/** ปรับความสว่างสี hex (k<1 เข้มขึ้น) */
export const darken = (hex, k) => toHex(toRgb(hex).map((v) => v * k));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ====================== เรขาคณิตหกเหลี่ยม ======================
const PITCH = S3 * HEX.r;                                      // px บนแผน ต่อ 1 หน่วย plan
const LV = HEX.heightStep;
/** มุม 0..5 ของหกเหลี่ยมยอดแหลม (px บนแผน) : ขวาบน ขวาล่าง ล่าง ซ้ายล่าง ซ้ายบน บน */
const VERT = Array.from({ length: 6 }, (_, i) => {
  const a = ((60 * i - 30) * Math.PI) / 180;
  return [Math.cos(a) * HEX.r, Math.sin(a) * HEX.r];
});

export const surfaceLevel = (t) => t.h - (t.type === 'stream' ? HEX.waterDrop : 0);
/** plan → จอ (หน่วยโลก) ที่ระดับความสูง level */
export const project = (px, py, level = 0) => ({ sx: px * PITCH, sy: py * PITCH * HEX.squash - level * LV });

/** เติมฟิลด์ของชั้นวาดลงช่องจาก sim : sx sy (พิกัดจอ) · bottom (ขอบล่างของแท่ง) */
export function decorateMap(map) {
  for (const t of map.tiles) {
    const p = project(t.px, t.py, surfaceLevel(t));
    t.sx = p.sx;
    t.sy = p.sy;
    t.bottom = p.sy + HEX.r * HEX.squash + (surfaceLevel(t) + HEX.slabLevels) * LV;
  }
  return map;
}
/** สร้างแผนที่จาก sim แล้วเติมพิกัดจอ : { w, h, tiles, order, camp, river, sites, key } */
export const buildMap = (seed, opts) => decorateMap(buildSimMap(seed, opts));

/** สำเนาของช่องสำหรับเก็บพิกัดจอและเส้นโค้ง โดยไม่เขียนลงแผนที่ซิม */
function displayMap(map) {
  const tiles = map.tiles.map((t) => ({ ...t }));
  const order = map.order && map.order !== map.tiles ? map.order.map((t) => tiles[t.idx]) : tiles;
  return decorateMap({ ...map, tiles, order });
}

// ====================== สไตล์สีต่อฤดู (คำนวณครั้งเดียวต่อฤดู) ======================
const styleCache = new Map();

function seasonStyle(season) {
  if (styleCache.has(season)) return styleCache.get(season);
  const g = SEASON_GROUP[season] || 'base', n = ROUND.shades, facet = {}, lip = {}, accent = {};
  const ramp = (light, dark) => Array.from({ length: n }, (_, i) => mixHex(light, dark, i / (n - 1)));
  for (const [type, rowKey] of Object.entries(TILE_ROW)) {
    const row = TERRAIN[rowKey], top = row.top[g], b0 = type === 'salt_flat' ? row.accent[g] : top[0];
    const b1 = top[1] && type !== 'salt_flat' ? top[1] : darken(b0, 0.93);
    // หน้าตัด 4 โทนต่อชนิดช่อง : สว่างขึ้นเล็กน้อย · สีหลัก · กลาง · สีรอง
    facet[type] = [mixHex(b0, '#ffffff', ROUND.light), b0, mixHex(b0, b1, 0.5), b1];
    lip[type] = ramp(b0, darken(b0, 1 - row.dark));
    accent[type] = row.accent[g];
  }
  const tint = (c) => (g === 'winter' ? mixHex(c, STRATA.winterTint, STRATA.winterAlpha) : c);
  const soil = [STRATA.upper, STRATA.lower].map((c) => ramp(tint(c), darken(tint(c), 1 - STRATA.dark)));
  const water = darken(TERRAIN.water.top[g][0], WATER_WALL.k);
  const style = { facet, lip, accent, soil, water: ramp(water, darken(water, 1 - TERRAIN.water.dark)) };
  styleCache.set(season, style);
  return style;
}

// ====================== รูปทรงช่อง (คำนวณครั้งเดียวต่อช่อง → t.geo) ======================
// มุมหกเหลี่ยมแต่ละมุมมีเพื่อนบ้านแค่ 2 ช่อง (ขอบ i-1 และ i) : ต่ำกว่าทั้งคู่ = ตัดโค้ง · สูงกว่าทั้งคู่ = แผ่นดินโค้งเข้ามาเติม
// ระดับเดียวกันแต่ช่องนี้สีต่างอยู่ช่องเดียว = ทาสีเพื่อนบ้านทับมุม · พิกัดในส่วนนี้เป็น px บนแผน (ก่อนบีบแกนตั้ง)
const SLAB = -HEX.slabLevels * LV;                            // นอกแผนที่ : ผนังลงถึงชั้นดินใต้เกาะ
const FOG_ALPHA = [0, 1, FOG.edgeAlpha];                       // ความทึบตามค่า vis : 0 คลุม · 1 เห็น · 2 ขอบหมอก
const levelOf = (t) => (t ? surfaceLevel(t) * LV : SLAB);
const lerp = (p, q, f) => [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
const centerPx = (t) => [t.px * PITCH, t.py * PITCH];

/** โค้งของมุม i : จากจุดบนขอบก่อนหน้าไปจุดบนขอบถัดไป (Bezier ดึงเข้าหามุม) */
function cornerArc(c, i) {
  const V = VERT[i], q1 = lerp(V, VERT[(i + 5) % 6], ROUND.frac), q2 = lerp(V, VERT[(i + 1) % 6], ROUND.frac);
  const h1 = lerp(q1, V, ROUND.handle), h2 = lerp(q2, V, ROUND.handle), out = [];
  for (let k = 0; k <= ROUND.segs; k++) {
    const s = k / ROUND.segs, m = 1 - s, w = [m * m * m, 3 * m * m * s, 3 * m * s * s, s * s * s];
    const at = (j) => w[0] * q1[j] + w[1] * h1[j] + w[2] * h2[j] + w[3] * q2[j];
    out.push([c[0] + at(0), c[1] + at(1)]);
  }
  return out;
}

function cornerKind(map, t, i) {
  const a = neighbor(map, t, (i + 5) % 6), b = neighbor(map, t, i), la = levelOf(a), lb = levelOf(b), lt = levelOf(t);
  if (la < lt && lb < lt) return { kind: 'drop', level: Math.max(la, lb), src: la >= lb ? a : b };
  if (la > lt && lb > lt) return { kind: 'fill', level: Math.min(la, lb), src: la <= lb ? a : b };
  const row = (n) => TILE_ROW[n.type];
  const lone = la === lt && lb === lt && row(a) === row(b) && row(a) !== row(t);
  return lone ? { kind: 'blend', level: lt, src: a } : null;
}

/** เส้นรอบหน้าบน (outline) + จุดเริ่มของแต่ละมุม (start) + แผ่นเติมก่อน/หลังวาดช่อง (pre/post) */
function tileGeo(map, t) {
  const c = centerPx(t), g = { c, lt: levelOf(t), outline: [], start: [], pre: [], post: [] };
  for (let i = 0; i < 6; i++) {
    const k = cornerKind(map, t, i), arc = cornerArc(c, i), tip = [c[0] + VERT[i][0], c[1] + VERT[i][1]];
    g.start.push(g.outline.length);
    const pts = k && k.kind === 'drop' ? arc : [arc[0], tip, arc[ROUND.segs]];
    g.outline.push(...pts.slice(0, -1));                       // จุดท้าย = จุดแรกของมุมถัดไป
    if (!k || !k.src) continue;
    const patch = { pts: [tip, ...arc], level: k.level, src: k.src };
    if (k.kind === 'drop') g.pre.push(patch);
    else g.post.push({ ...patch, wall: k.kind === 'fill' ? arc : null, bottom: g.lt });
  }
  g.start.push(g.outline.length);
  return g;
}

// ====================== วาดพื้น ======================
const proj = (p, level) => [p[0], p[1] * HEX.squash - level];

/** รูปหลายเหลี่ยมทึบ + เส้นสีเดียวกันปิดรอยต่อบาง ๆ ระหว่างแผ่น */
function poly(ctx, pts, level, fill) {
  ctx.fillStyle = fill;
  ctx.strokeStyle = fill;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1] * HEX.squash - level);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1] * HEX.squash - level);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/** หน้าตัดพัดของหน้าบน : จุดกลาง c แล้วไล่จุดขอบ outline[from..to] (ปิดด้วย outline[0] เมื่อ wrap) · ไม่สร้างอาร์เรย์ชั่วคราว */
function fan(ctx, c, outline, from, to, wrap, level, fill) {
  ctx.fillStyle = fill;
  ctx.strokeStyle = fill;
  ctx.beginPath();
  ctx.moveTo(c[0], c[1] * HEX.squash - level);
  const last = Math.min(to, outline.length - 1);
  for (let i = from; i <= last; i++) ctx.lineTo(outline[i][0], outline[i][1] * HEX.squash - level);
  if (wrap) ctx.lineTo(outline[0][0], outline[0][1] * HEX.squash - level);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function strip(ctx, p, q, lo, hi, fill) {
  const sq = HEX.squash;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(p[0], p[1] * sq - hi);
  ctx.lineTo(q[0], q[1] * sq - hi);
  ctx.lineTo(q[0], q[1] * sq - lo + 0.5);
  ctx.lineTo(p[0], p[1] * sq - lo + 0.5);
  ctx.closePath();
  ctx.fill();
}

/** เฉดตามทิศที่ผนังหัน (เวกเตอร์ปกติบนแผน) : หันซ้าย = สว่าง · หันขวา = เข้ม */
const shadeOf = (n) => Math.round(((n[0] / Math.hypot(n[0], n[1]) + 1) / 2) * (ROUND.shades - 1));

/** ผนัง 1 ท่อน : ขอบหญ้า (lip) + ชั้นดินสลับสีทุกระดับ · ช่องน้ำ = สีน้ำล้วน */
function wallPiece(ctx, seg, top, bottom, type, st) {
  const [p, q, sh] = seg;
  if (type === 'stream') { strip(ctx, p, q, bottom, top, st.water[sh]); return; }
  const lipLo = Math.max(bottom, top - HEX.lipPx);
  strip(ctx, p, q, lipLo, top, st.lip[type][sh]);
  for (let cur = lipLo; cur > bottom + 1e-6;) {
    const next = Math.max(bottom, (Math.ceil(cur / LV) - 1) * LV);
    strip(ctx, p, q, next, cur, st.soil[((Math.round(next / LV) % 2) + 2) % 2][sh]);
    cur = next;
  }
}

/** ผนังรอบช่อง : เฉพาะท่อนที่หันเข้ากล้อง · แต่ละท่อนลงไปถึงระดับของเพื่อนบ้านฝั่งที่ท่อนนั้นอยู่ */
function drawWalls(ctx, map, t, g, st) {
  const pts = g.outline, n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n], nrm = [q[1] - p[1], p[0] - q[0]];
    if (nrm[1] <= 0) continue;
    const ang = (Math.atan2((p[1] + q[1]) / 2 - g.c[1], (p[0] + q[0]) / 2 - g.c[0]) * 180) / Math.PI;
    const bottom = levelOf(neighbor(map, t, Math.floor(((((ang + 30) % 360) + 360) % 360) / 60)));
    if (bottom < g.lt) wallPiece(ctx, [p, q, shadeOf(nrm)], g.lt, bottom, t.type, st);
  }
}

/** หน้าบน : 6 หน้าตัดแบบพัดรอบจุดกลาง (หน้าละมุม) โทนสุ่มคงที่ต่อช่อง */
function drawTop(ctx, t, g, st) {
  const f = st.facet[t.type];
  for (let i = 0; i < 6; i++) fan(ctx, g.c, g.outline, g.start[i], g.start[i + 1], i === 5, g.lt, f[Math.floor(tileHash(t.x, t.y, 20 + i) * f.length)]);
}

/** แผ่นเติมมุม : เป็นพื้นผิวของเพื่อนบ้าน จึงโปร่งตามหมอกของเพื่อนบ้าน · มุมเว้ามีผนังโค้งหันออกจากที่สูง */
function drawPatch(ctx, p, st, vis) {
  const alpha = FOG_ALPHA[vis[p.src.idx]];
  if (!alpha) return;
  ctx.globalAlpha = alpha;
  for (let i = 0; p.wall && i < p.wall.length - 1; i++) {
    const s = p.wall[i], e = p.wall[i + 1], nrm = [s[1] - e[1], e[0] - s[0]];
    if (nrm[1] > 0) wallPiece(ctx, [s, e, shadeOf(nrm)], p.level, p.bottom, p.src.type, st);
  }
  poly(ctx, p.pts, p.level, st.facet[p.src.type][1]);
}

const ellipseAt = (ctx, x, y, rx, ry, fill) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
};

function drawStream(ctx, t, st) {
  ctx.strokeStyle = st.accent.stream;
  ctx.globalAlpha *= DETAIL.waveAlpha;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  for (let i = 0; i < DETAIL.waveCount; i++) {
    const ox = (tileHash(t.x, t.y, i + 1) - 0.5) * 28, oy = (i - 0.5) * 10;
    ctx.beginPath();
    ctx.moveTo(t.sx + ox - 7, t.sy + oy + 1);
    ctx.quadraticCurveTo(t.sx + ox, t.sy + oy - 2, t.sx + ox + 7, t.sy + oy + 1);
    ctx.stroke();
  }
  ctx.globalAlpha /= DETAIL.waveAlpha;
  ctx.lineCap = 'butt';
}

function drawMarsh(ctx, t, st) {
  const n = DETAIL.puddlesMin + Math.floor(tileHash(t.x, t.y, 80) * (DETAIL.puddlesMax - DETAIL.puddlesMin + 1));
  for (let i = 0; i < n; i++) {
    const ox = (tileHash(t.x, t.y, 81 + i) - 0.5) * 22, oy = (tileHash(t.x, t.y, 84 + i) - 0.5) * 8;
    ellipseAt(ctx, t.sx + ox, t.sy + oy, DETAIL.puddleRx, DETAIL.puddleRy, st.accent.marsh);
  }
  const reed = [darken(st.facet.marsh[1], 0.7), mixHex(st.facet.marsh[1], st.accent.plain, 0.5)];
  ctx.lineWidth = DETAIL.reedWidth;
  ctx.lineCap = 'round';
  for (let i = 0; i < DETAIL.reeds; i++) {
    const bx = t.sx + (tileHash(t.x, t.y, 90 + i) - 0.5) * 2 * DETAIL.reedSpread, by2 = t.sy + (tileHash(t.x, t.y, 100 + i) - 0.5) * 9 + 3;
    ctx.strokeStyle = reed[i % 2];
    ctx.beginPath();
    ctx.moveTo(bx, by2);
    ctx.lineTo(bx + (tileHash(t.x, t.y, 110 + i) - 0.5) * 3, by2 - DETAIL.reedH * (0.7 + tileHash(t.x, t.y, 120 + i) * 0.6));
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
}

function drawSalt(ctx, t, st) {
  for (let i = 0; i < DETAIL.saltPatches; i++) {
    const ox = (tileHash(t.x, t.y, 130 + i) - 0.5) * 30, oy = (tileHash(t.x, t.y, 140 + i) - 0.5) * 11;
    ellipseAt(ctx, t.sx + ox, t.sy + oy, DETAIL.saltRx * (0.7 + tileHash(t.x, t.y, 150 + i) * 0.6), DETAIL.saltRy, mixHex(st.accent.salt_flat, st.facet.salt_flat[1], 0.4));
  }
}

/** ลำดับวาดต่อช่อง : พื้นใต้มุมตัด → ผนัง → หน้าบน → ลวดลาย → แผ่นดินที่โค้งเข้ามาทับมุม */
function drawTile(ctx, map, t, st, vis) {
  const g = t.geo || (t.geo = tileGeo(map, t));
  for (const p of g.pre) drawPatch(ctx, p, st, vis);
  ctx.globalAlpha = FOG_ALPHA[vis[t.idx]];
  ctx.lineWidth = 0.6;
  drawWalls(ctx, map, t, g, st);
  drawTop(ctx, t, g, st);
  if (t.type === 'stream') drawStream(ctx, t, st);
  else if (t.type === 'marsh') drawMarsh(ctx, t, st);
  else if (t.type === 'salt_flat') drawSalt(ctx, t, st);
  ctx.lineWidth = 0.6;
  for (const p of g.post) drawPatch(ctx, p, st, vis);
}

/** หมอก : ช่องที่ยังไม่เห็นเป็นแผ่นหกเหลี่ยมแบนระดับเดียว 2 โทน (รวม path เดียวต่อสี) */
function drawFogPlane(ctx, tiles, vis) {
  const lv = -FOG.planeLevel * LV;
  for (let c = 0; c < FOG.plane.length; c++) {
    ctx.fillStyle = FOG.plane[c];
    ctx.beginPath();
    for (const t of tiles) {
      if (vis[t.idx] === 1 || ((t.x ^ t.y) & 1) !== c) continue;
      const cp = centerPx(t);
      VERT.forEach((v, i) => { const [x, y] = proj([cp[0] + v[0], cp[1] + v[1]], lv); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      ctx.closePath();
    }
    ctx.fill();
  }
}

/** ภูมิประเทศทั้งชุด (หมอก + ช่องที่เห็น) ตามลำดับหลัง→หน้า */
function drawTerrain(ctx, map, tiles, vis, style) {
  drawFogPlane(ctx, tiles, vis);
  for (const t of tiles) if (vis[t.idx]) drawTile(ctx, map, t, style, vis);
  ctx.globalAlpha = 1;
}

/** สีพื้นหลังหลังแผนที่ : ระหว่างเฟดข้ามฤดูไล่สีจากฤดูเดิม */
const backgroundOf = (season, fade) => {
  const to = BACKGROUND[season] || BACKGROUND.spring;
  return fade ? mixHex(BACKGROUND[fade.from] || BACKGROUND.spring, to, fade.k) : to;
};

// ====================== แคชพื้น ======================
function worldBounds(map) {
  let y1 = 0;
  for (const t of map.tiles) y1 = Math.max(y1, t.bottom);
  const p = CACHE.pad;
  return { x0: -PITCH - p, x1: (map.w + 1) * PITCH + p, y0: -HEX.r * HEX.squash - HEX.maxLevel * LV - p, y1: y1 + p };
}

/** ความละเอียดแคชที่ใกล้ความคมที่จอต้องการ · null = ใหญ่เกิน ให้วาดสด */
function cacheScale(b, need) {
  const s = CACHE.scales.find((k) => k >= need) || CACHE.scales[CACHE.scales.length - 1];
  return (b.x1 - b.x0) * (b.y1 - b.y0) * s * s <= CACHE.maxPixels ? s : null;
}

function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function buildCache(map, vis, style, b, scale) {
  const cv = makeCanvas(Math.ceil((b.x1 - b.x0) * scale), Math.ceil((b.y1 - b.y0) * scale)), c = cv.getContext('2d');
  c.setTransform(scale, 0, 0, scale, -b.x0 * scale, -b.y0 * scale);
  drawTerrain(c, map, map.tiles, vis, style);
  return cv;
}

// ====================== ทางเดิน (วาดจาก snap.wear รายขอบ) ======================
const ROAD_STOPS = [0, (WEAR.dirt - WEAR.faint) / (WEAR.packed - WEAR.faint), 1];
const rgba = (hex, a) => `rgba(${toRgb(hex).join(',')},${a.toFixed(3)})`;

/** ลักษณะของทางที่ค่า W : ไล่ต่อเนื่องระหว่างจุดยึด faint → dirt → packed */
function roadLook(w, ends = 1) {
  const t = clamp((w - WEAR.faint) / (WEAR.packed - WEAR.faint), 0, 1), i = t < ROAD_STOPS[1] ? 0 : 1;
  const f = (t - ROAD_STOPS[i]) / (ROAD_STOPS[i + 1] - ROAD_STOPS[i]), mix = (a) => a[i] + (a[i + 1] - a[i]) * f;
  return { color: mixHex(ROAD.color[i], ROAD.color[i + 1], f), alpha: mix(ROAD.alpha) * ends, width: mix(ROAD.width) };
}

/** กึ่งกลางขอบ e ของช่อง t (พิกัดโลก) · ระดับความสูงเฉลี่ยของสองช่องเพื่อให้สองฝั่งต่อกันพอดี */
function edgePoint(map, t, e) {
  const nb = neighbor(map, t, e);
  return nb ? project((t.px + nb.px) / 2, (t.py + nb.py) / 2, (surfaceLevel(t) + surfaceLevel(nb)) / 2) : null;
}

/** ขอบของช่องที่สึกถึงเกณฑ์ minW : [{ w, p }] */
function wornEnds(map, t, wear, minW) {
  const out = [];
  for (let e = 0; e < 6; e++) {
    const idx = edgeIndex(map, t.idx, e), p = idx >= 0 && wear[idx] >= minW ? edgePoint(map, t, e) : null;
    if (p) out.push({ w: wear[idx], p });
  }
  return out;
}

/** ริบบิ้นโค้ง quadratic จาก a ไป b (ความกว้างและสีไล่ตามปลายทั้งสอง) เติมทึบทีเดียวเพื่อไม่ให้ความโปร่งซ้อนเป็นเม็ด */
function ribbon(ctx, a, b, ctrl, la, lb) {
  const n = ROAD.samples, left = [], right = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, m = 1 - u;
    const x = m * m * a.sx + 2 * m * u * ctrl.sx + u * u * b.sx, y = m * m * a.sy + 2 * m * u * ctrl.sy + u * u * b.sy;
    const dx = 2 * m * (ctrl.sx - a.sx) + 2 * u * (b.sx - ctrl.sx), dy = 2 * m * (ctrl.sy - a.sy) + 2 * u * (b.sy - ctrl.sy);
    const len = Math.hypot(dx, dy) || 1, hw = (la.width + (lb.width - la.width) * u) / 2;
    left.push([x - (dy / len) * hw, y + (dx / len) * hw]);
    right.push([x + (dy / len) * hw, y - (dx / len) * hw]);
  }
  const grad = ctx.createLinearGradient(a.sx, a.sy, b.sx, b.sy);
  grad.addColorStop(0, rgba(la.color, la.alpha));
  grad.addColorStop(1, rgba(lb.color, lb.alpha));
  ctx.fillStyle = grad;
  ctx.beginPath();
  [...left, ...right.reverse()].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

/** ทางในช่องเดียว : ขอบสึกขอบเดียว = ลากเข้าจุดกลางแล้วจาง · หลายขอบ = จากขอบที่สึกสุดผ่านจุดกลางที่เยื้องไปแต่ละขอบ */
function drawRoadTile(ctx, map, t, wear, minW) {
  const ends = wornEnds(map, t, wear, minW);
  if (!ends.length) return;
  const j = ROAD.jitter, h = (k) => (tileHash(t.x, t.y, ROAD.salt + k) - 0.5) * 2;
  const mid = project(t.px + h(0) * j, t.py + h(1) * j, surfaceLevel(t));
  const main = ends.reduce((m, e) => (e.w > m.w ? e : m));
  if (ends.length === 1) {
    const bend = { sx: (main.p.sx + mid.sx) / 2 + h(2) * 6, sy: (main.p.sy + mid.sy) / 2 + h(3) * 3 };
    const look = roadLook(main.w), tip = { ...look, width: look.width * ROAD.tipWidth, alpha: look.alpha * ROAD.tipAlpha };
    ribbon(ctx, main.p, mid, bend, look, tip);
    return;
  }
  for (const e of ends) if (e !== main) ribbon(ctx, main.p, e.p, mid, roadLook(main.w), roadLook(e.w));
}

/** ชั้นทางทั้งโลกลงภาพเดียว : เฉพาะช่องที่เห็น (โปร่งตามหมอก) · ช่องน้ำข้าม (สะพานวาดเอง) · ฤดูหนาวหิมะกลบ faint */
function buildRoadLayer(map, vis, wear, winter, b, scale) {
  const cv = makeCanvas(Math.ceil((b.x1 - b.x0) * scale), Math.ceil((b.y1 - b.y0) * scale)), c = cv.getContext('2d');
  c.setTransform(scale, 0, 0, scale, -b.x0 * scale, -b.y0 * scale);
  const minW = winter ? WEAR.dirt : WEAR.faint;
  for (const t of map.tiles) {
    if (!vis[t.idx] || t.type === 'stream') continue;
    c.globalAlpha = FOG_ALPHA[vis[t.idx]];
    drawRoadTile(c, map, t, wear, minW);
  }
  return cv;
}

// ====================== สะพาน ======================
/** สะพานไม้ข้ามแม่น้ำ (แม่น้ำไหลตามแถว สะพานจึงพาดตามแกน x) */
function drawBridge(ctx, t) {
  const y = t.sy - BRIDGE.lift, h = 0.5 * BRIDGE.scale;
  const at = (u, v) => [t.sx + u * PITCH, y + v * PITCH * HEX.squash];   // u ขวางแม่น้ำ · v ตามน้ำ
  ellipseAt(ctx, t.sx, t.sy + 3, PITCH * 0.42, PITCH * 0.42 * HEX.squash, BRIDGE.shadow);
  for (let i = 0; i < BRIDGE.planks; i++) {
    const u0 = -h + (2 * h * i) / BRIDGE.planks, u1 = -h + (2 * h * (i + 0.85)) / BRIDGE.planks;
    const q = [at(u0, -h * 0.6), at(u1, -h * 0.6), at(u1, h * 0.6), at(u0, h * 0.6)];
    ctx.fillStyle = BRIDGE.plank[i % 2];
    ctx.beginPath();
    q.forEach(([x, yy], k) => (k ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy)));
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = BRIDGE.rail;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const v of [-h * 0.6, h * 0.6]) {
    ctx.moveTo(...at(-h, v));
    ctx.lineTo(...at(h, v));
  }
  ctx.stroke();
}

// ====================== กล้อง (ลาก · ซูม · หยิก · คลิก) ======================
function zoomAt(o, px, py, factor) {
  const { cam } = o, { w, h } = o.getSize(), z = o.clampZoom(cam.zoom * factor);
  const wx = (px - w / 2) / cam.zoom + cam.x, wy = (py - h / 2) / cam.zoom + cam.y;
  cam.zoom = z;
  cam.x = wx - (px - w / 2) / z;
  cam.y = wy - (py - h / 2) / z;
}

function makeHandlers(canvas, o) {
  const { cam } = o, pointers = new Map(), S = { moved: 0, pinchDist: 0 };
  const posOf = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const pinch = () => {
    const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
    if (S.pinchDist) zoomAt(o, (a.x + b.x) / 2, (a.y + b.y) / 2, d / S.pinchDist);
    S.pinchDist = d;
    S.moved = o.touchThreshold + 1;
  };
  return {
    pointerdown(e) {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, posOf(e));
      S.moved = 0;
      S.pinchDist = 0;
    },
    pointermove(e) {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const cur = posOf(e);
      pointers.set(e.pointerId, cur);
      if (pointers.size > 1) return pinch();
      cam.x -= (cur.x - prev.x) / cam.zoom;
      cam.y -= (cur.y - prev.y) / cam.zoom;
      S.moved += Math.abs(cur.x - prev.x) + Math.abs(cur.y - prev.y);
    },
    pointerup(e) {
      const p = pointers.get(e.pointerId);
      pointers.delete(e.pointerId);
      S.pinchDist = 0;
      if (p && pointers.size === 0 && S.moved < (e.pointerType === 'touch' ? o.touchThreshold : o.dragThreshold) && e.type === 'pointerup') o.onClick(p.x, p.y);
    },
    wheel(e) {
      e.preventDefault();
      const p = posOf(e);
      zoomAt(o, p.x, p.y, e.deltaY < 0 ? o.wheelStep : 1 / o.wheelStep);
    },
  };
}

function attachCameraInput(canvas, o) {
  const h = makeHandlers(canvas, o);
  canvas.style.touchAction = 'none';
  const evs = [['pointerdown', h.pointerdown], ['pointermove', h.pointermove], ['pointerup', h.pointerup], ['pointercancel', h.pointerup]];
  evs.forEach(([n, f]) => canvas.addEventListener(n, f));
  canvas.addEventListener('wheel', h.wheel, { passive: false });
  return () => {
    evs.forEach(([n, f]) => canvas.removeEventListener(n, f));
    canvas.removeEventListener('wheel', h.wheel);
  };
}

// ====================== เลือกช่อง ======================
function inPoly(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** โดนหน้าบนหกเหลี่ยม หรือโดนผนังด้านหน้า (มุม 0..3 ลากลงถึงชั้นดินใต้เกาะ) */
function tileHit(wx, wy, t) {
  const wh = (surfaceLevel(t) + HEX.slabLevels) * LV, top = VERT.map(([vx, vy]) => [t.sx + vx, t.sy + vy * HEX.squash]);
  const front = top.slice(0, 4);
  return inPoly(wx, wy, top) || inPoly(wx, wy, [...front, ...front.slice().reverse().map(([x, y]) => [x, y + wh])]);
}

/** ช่องที่คลิก (ดูเฉพาะช่องที่เห็นในจอ · ช่องหน้าสุดชนะ) */
function pickTile(wx, wy, list) {
  for (let i = list.length - 1; i >= 0; i--) if (tileHit(wx, wy, list[i])) return list[i];
  return null;
}

// ====================== มุมมอง ======================
const clampZoom = (z) => clamp(z, VIEW.zoomMin, VIEW.zoomMax);

/** createIsoView(canvas) → { render(snapshot, frac, dtSec), resize(), onTileClick(cb), recenter(), focusTile(idx), destroy(), stats() }
 *  frac = เศษของ tick ที่ผ่านไปแล้ว 0..1 (คนเกลี่ยตำแหน่งระหว่าง tick) · dtSec = เวลาจริงที่ผ่านไป (ไฟกระพริบ หิมะ ท่าเดิน) */
export function createIsoView(canvas) {
  const ctx = canvas.getContext('2d');
  let ents = createEntities();
  const cam = { x: 0, y: 0, zoom: 1 };
  const st = { w: 1, h: 1, dpr: 1, time: 0, map: null, vis: null, fogKey: '', clickCb: null, fitted: false, list: [], stats: {} };

  function resize() {
    st.dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    st.w = canvas.clientWidth || canvas.width;
    st.h = canvas.clientHeight || canvas.height;
    canvas.width = Math.round(st.w * st.dpr);
    canvas.height = Math.round(st.h * st.dpr);
    if (st.overview && st.fitted) recenter();
  }

  function recenter() {
    if (!st.map) return;
    if (st.overview) {
      const b = st.bounds ?? (st.bounds = worldBounds(st.map));
      cam.zoom = Math.min(st.w / (b.x1 - b.x0), st.h / (b.y1 - b.y0)) * 0.9;
      cam.x = (b.x0 + b.x1) / 2;
      cam.y = (b.y0 + b.y1) / 2;
      return;
    }
    const s = 2 * START.visionRadius + 2;
    const fitW = st.w / (s * PITCH + VIEW.fitPad.x), fitH = st.h / (s * PITCH * ROW * HEX.squash + VIEW.fitPad.y);
    cam.zoom = clampZoom(Math.max(Math.min(fitW, fitH), Math.min(fitH, fitW * VIEW.portraitBoost)));
    const c = tileAt(st.map, st.map.start.x, st.map.start.y);
    cam.x = c.sx;
    cam.y = c.sy;
  }

  const toWorld = (px, py) => ({ x: (px - st.w / 2) / cam.zoom + cam.x, y: (py - st.h / 2) / cam.zoom + cam.y });
  const detach = attachCameraInput(canvas, {
    cam, clampZoom, wheelStep: VIEW.wheelStep, dragThreshold: VIEW.dragThreshold, touchThreshold: VIEW.touchThreshold, getSize: () => ({ w: st.w, h: st.h }),
    onClick: (px, py) => {
      if (!st.clickCb) return;
      const p = toWorld(px, py), tile = pickTile(p.x, p.y, st.list), person = ents.personAt(p.x, p.y);
      if (tile) st.clickCb({ x: tile.x, y: tile.y, idx: tile.idx, type: tile.type, h: tile.h, biome: tile.biome, person });
      else if (person !== null) st.clickCb({ idx: -1, person });
    },
  });

  function sync(snap) {
    const map = snap.map;
    const changed = !st.map || (map ? st.source !== map : st.map.key !== mapKey(snap.seed));
    if (st.map && (changed || st.pickingCamp !== !!snap.pickingCamp)) ents = createEntities();
    st.pickingCamp = !!snap.pickingCamp;
    if (changed) {
      st.source = map;
      st.map = map ? displayMap(map) : buildMap(snap.seed);
      st.fullVis = new Uint8Array(st.map.tiles.length).fill(1);
      st.bounds = null;
      st.fitted = false;
    }
    if (map?.start) st.map.start = map.start;
    st.vis = snap.pickingCamp ? st.fullVis : snap.vis;
    st.fogKey = snap.pickingCamp ? 'overview' : String(snap.rev.vis);
    if (!st.fitted) { resize(); recenter(); st.fitted = true; }
    return snap.pickingCamp ? { ...snap, vis: st.vis } : snap;
  }

  function viewRect() {
    const m = VIEW.cullMargin;
    return { x0: cam.x - st.w / 2 / cam.zoom - m, x1: cam.x + st.w / 2 / cam.zoom + m, y0: cam.y - st.h / 2 / cam.zoom - m, y1: cam.y + st.h / 2 / cam.zoom + m };
  }

  /** Viewport Culling : เลือกเฉพาะช่องที่ทับจอ (เรียงหลัง→หน้า) */
  function cullTiles(rect) {
    const seen = [], all = [];
    for (const t of st.map.order) {
      if (t.sx + PITCH / 2 < rect.x0 || t.sx - PITCH / 2 > rect.x1 || t.bottom < rect.y0 || t.sy - HEX.r * HEX.squash - HEX.maxLevel * LV > rect.y1) continue;
      all.push(t);
      if (st.vis[t.idx]) seen.push(t);
    }
    st.list = seen.filter((t) => st.vis[t.idx] === 1);
    return { seen, all };
  }

  /** พื้นวาดสด (แคชทั้งแผนที่ใหญ่เกิน) : กล้องไม่ขยับจากเฟรมก่อน = วาดลงภาพขนาดจอแล้วใช้ซ้ำจนกล้อง หมอก ฤดู หรือขนาดจอเปลี่ยน · กล้องเลื่อนอยู่ = วาดสดเหมือนเดิม */
  function drawGroundDirect(season, style, all) {
    const cam3 = [cam.x, cam.y, cam.zoom, st.dpr, canvas.width, canvas.height].join('|'), key = [st.map.key, st.fogKey, season, cam3].join('|');
    const still = st.camKey === cam3;
    st.camKey = cam3;
    st.mode = 'direct';
    if (!still) return drawTerrain(ctx, st.map, all, st.vis, style);
    const m = ctx.getTransform();
    if (st.screenKey !== key) {
      const cv = st.screen && st.screen.width === canvas.width && st.screen.height === canvas.height ? st.screen : makeCanvas(canvas.width, canvas.height), c = cv.getContext('2d');
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, cv.width, cv.height);
      c.setTransform(m);
      drawTerrain(c, st.map, all, st.vis, style);
      st.screen = cv;
      st.screenKey = key;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(st.screen, 0, 0);
    ctx.setTransform(m);
  }

  /** พื้น : ใช้แคชถ้าความละเอียดที่ต้องการไม่ใหญ่เกิน (สร้างใหม่เมื่อแผนที่ หมอก ฤดู หรือระดับความคมเปลี่ยน · ไม่ขึ้นกับแสงกลางวันกลางคืน) ไม่งั้นวาดสดเฉพาะช่องในจอ */
  function drawGround(snap, all) {
    const season = snap.clock.season, style = seasonStyle(season), b = st.bounds || (st.bounds = worldBounds(st.map));
    const scale = cacheScale(b, st.dpr * cam.zoom);
    if (!scale) return drawGroundDirect(season, style, all);
    const base = [st.map.key, st.fogKey, scale].join('|'), key = `${base}|${SEASON_GROUP[season]}`;
    if (st.cacheKey !== key) {
      st.prevCache = st.cache && st.cacheBase === base ? st.cache : null;   // เปลี่ยนเฉพาะชุดสีฤดู = เฟดจากพื้นเดิม
      st.cache = buildCache(st.map, st.vis, style, b, scale);
      st.cacheKey = key;
      st.cacheBase = base;
    }
    st.mode = 'cache';
    const w = b.x1 - b.x0, h = b.y1 - b.y0, fade = st.fade;
    if (st.prevCache && fade) { ctx.drawImage(st.prevCache, b.x0, b.y0, w, h); ctx.globalAlpha = fade.k; }
    else st.prevCache = null;
    ctx.drawImage(st.cache, b.x0, b.y0, w, h);
    ctx.globalAlpha = 1;
  }

  /** ติดตามการเปลี่ยนฤดู : คืน { from, k } ระหว่าง SEASON_FADE.sec วินาทีจริงหลังเปลี่ยน (k 0→1) · นอกช่วงนั้น = null · ครั้งแรกที่เห็นฤดูไม่เฟด */
  function trackSeason(season) {
    const now = performance.now() / 1000;
    if (st.season !== undefined && st.season !== season) st.fadeFrom = { from: st.season, t0: now };
    st.season = season;
    const f = st.fadeFrom, k = f ? (now - f.t0) / SEASON_FADE.sec : 1;
    if (k >= 1) st.fadeFrom = null;
    return st.fadeFrom ? { from: f.from, k } : null;
  }

  /** ชั้นทาง : วาดใหม่เฉพาะเมื่อ rev.wear เปลี่ยน (หรือแผนที่ หมอก ซูม ฤดูหนาว) · rev.wear เปลี่ยนอย่างเดียว = เฟดจากชั้นเก่า */
  function drawRoads(snap) {
    const b = st.bounds, r = st.road || (st.road = { draws: 0 }), winter = snap.clock.season === 'winter';
    const scale = cacheScale(b, Math.min(st.dpr * cam.zoom, ROAD.maxScale)) || CACHE.scales[0];
    const base = [st.map.key, st.fogKey, scale, winter].join('|');
    if (r.base !== base || r.rev !== snap.rev.wear) {
      r.prev = r.cur && r.base === base ? r.cur : null;
      r.t0 = st.time;
      r.cur = buildRoadLayer(st.map, st.vis, snap.wear, winter, b, scale);
      r.base = base;
      r.rev = snap.rev.wear;
      r.draws += 1;
    }
    const p = r.prev ? clamp((st.time - r.t0) / ROAD.fadeSec, 0, 1) : 1;
    if (p >= 1) r.prev = null;
    if (r.prev) { ctx.globalAlpha = 1 - p; ctx.drawImage(r.prev, b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); }
    ctx.globalAlpha = p;
    ctx.drawImage(r.cur, b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
    ctx.globalAlpha = 1;
  }

  function drawWorld(snap) {
    const rect = viewRect(), { seen, all } = cullTiles(rect);
    ctx.setTransform(st.dpr * cam.zoom, 0, 0, st.dpr * cam.zoom, st.dpr * (st.w / 2 - cam.x * cam.zoom), st.dpr * (st.h / 2 - cam.y * cam.zoom));
    drawGround(snap, all);
    drawRoads(snap);
    for (const s of snap.sites) if (s.type === 'bridge' && s.stage === 'done' && st.vis[s.tile] === 1) drawBridge(ctx, st.map.tiles[s.tile]);
    const items = ents.collect(snap, st.map, rect);
    ents.paint(ctx, items, snap.clock.season);
    st.stats = { tilesTotal: st.map.tiles.length, tilesDrawn: seen.length, tilesInView: all.length, items: items.length, ground: st.mode, roadDraws: st.road.draws, ...ents.count() };
  }

  function drawScreenFx(snap) {
    ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
    const toScreen = (f) => ({ x: (f.sx - cam.x) * cam.zoom + st.w / 2, y: (f.sy - cam.y) * cam.zoom + st.h / 2 });
    ents.drawWeather(ctx, st.w, st.h, snap, st.time, ents.fires().map(toScreen), cam.zoom, st.fade);
  }

  function render(snap, frac = 0, dtSec = 0) {
    if (!snap) return;
    st.time += dtSec;
    snap = sync(snap);
    st.lastSnap = snap;
    st.fade = trackSeason(snap.clock.season);
    ents.update(snap, st.map, frac, dtSec);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = backgroundOf(snap.clock.season, st.fade);
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawWorld(snap);
    drawScreenFx(snap);
  }

  resize();
  return {
    render,
    resize,
    onTileClick(cb) { st.clickCb = cb; },
    recenter,
    setPlaceOverlay: (o) => setPlaceOverlay(o ?? {}),
    setOverview(on) { st.overview = !!on; recenter(); },
    followPerson() {},
    onFollowChange() {},
    /** พากล้องไปกลางช่อง idx (ไม่เปลี่ยนซูม) · ช่องที่ไม่มี = ไม่ทำอะไร */
    focusTile(idx) {
      const t = st.map && st.map.tiles[idx];
      if (!t) return;
      if (st.overview) { st.overview = false; recenter(); }
      const c = tileAt(st.map, t.x, t.y);
      cam.x = c.sx;
      cam.y = c.sy;
    },
    destroy() { detach(); },
    stats: () => ({ ...st.stats }),
  };
}
