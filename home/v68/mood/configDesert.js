// configDesert.js — บรรยากาศทะเลทรายฝั่งข้ามภูเขา และพายุฝุ่น · ช่องเดียวกับ COLD และ SNOW_STORM ใน configMood.js (คำอธิบายช่องอยู่ที่นั่น) · "หิมะ" ในชื่อช่อง = ทรายที่นี่
const f = Object.freeze;

/** พายุฝุ่น : กำแพงฝุ่นโผล่ที่ขอบฟ้าด้านต้นลม เคลื่อนเข้ามา แล้วกลืนทุกอย่างเป็นสีน้ำตาล */
const DUST_STORM = f({
  light: f({ dusk: '#9C8461', duskK: 0.8, white: '#94744E', whiteK: 0.96, duskFog: f([14, 52]), fog: f([0.5, 11]), gust: 0.66, sun: 0.3, sky: 0.86, duskPower: 0.78, duskHaze: 0.62 }),
  wind: f({ warn: 0.45, full: f([1, 1.5]), speed: 8.5 }),
  cover: f({ fall: 0.86, frost: 0.5, bury: 9 }),
  streaks: f({ n: f({ high: 1500, mid: 800, low: 400 }), box: f([24, 9, 24]), size: f([0.02, 0.5]), low: 1.5, fall: 0.15, alpha: 0.42, color: '#D9BC8E', soft: 0, idle: f([0.5, 0.85]) }),
  billows: f({ n: f({ high: 60, mid: 36, low: 18 }), box: f([30, 6, 30]), size: f([3.6, 8.5]), low: 2, fall: 0, alpha: 0.2, color: '#B08A5C', soft: 1, idle: f([0.42, 0.8]) }),
  /** ผ้าฝุ่นสีอ่อนเลื้อยเรี่ยพื้นตามลม เห็นตลอดเวลาแม้ไม่มีพายุ */
  sand: f({ n: f({ high: 110, mid: 70, low: 40 }), box: f([26, 3.4, 26]), size: f([0.55, 5.2]), low: 3, fall: 0, alpha: 0.42, color: '#CFC4AE', soft: 1, idle: f([0.6, 1]) }),
  /** กำแพงฝุ่น : far near = ระยะจากกล้องตอนเริ่มเห็นและตอนถึงตัว · high = สูง · arc = กว้างกี่เรเดียน */
  wall: f({ far: 72, near: 15, high: 34, arc: 3.4, low: '#6E5338', top: '#B28D60' }),
});

/** ใบไม้แห้งที่ยังค้างกิ่ง : keep = คูณช่อที่เหลือ (ป่าใหญ่ valleyTrees.js) */
const LEAF = f({
  broad: f({ keep: 0.3, base: '#463C2C', mid: f(['#6E5E43', '#7C6B4E']), tip: f(['#958364', '#A39274']) }),
  bough: f({ keep: 0.62, base: '#2F3026', mid: f(['#484936', '#54533D']), tip: f(['#6E6A50', '#7D775B']) }),
});
export const DESERT = f({
  dry: true, leaves: LEAF, fern: '#80704F',
  /** ฟ้า เนินไกล และน้ำของแผนที่ใหญ่ · river = แม่น้ำข้างตลาด */
  sky: f({ top: '#777A76', cloud: '#A09889', hills: '#6E6251' }), lake: f({ deep: '#2E3632', bed: '#75684E', murk: '#5C5543', hill: '#665B49', sky: '#8A8A80' }), river: f({ color: '#5F5C4C', foam: '#A39A86' }),
  light: f({ sun: '#DDD6C8', sunK: 0.85, sunPower: 0.55, air: '#B3B0A8', earth: '#62594D', skyPower: 1.05, back: '#8F897D', backK: 0.94, fog: f([15, 50]), pull: 0.66, haze: 0.86 }),
  night: f({ sun: 0.1, sky: 0.22, back: '#0D0F16', fog: f([7, 30]), unlit: 0.17, moon: '#9FA9C8', air: '#7C84A0', earth: '#332C28' }),
  cover: f({ straw: 1, low: '#40372A', high: '#A08F6E', soil: '#5E5346', soilK: 0.88, snow: '#93866F', fall: 0.64, frost: 0.18, buried: 0.97, ripple: 0.3 }),
  trees: f({ birch_m: f({ keep: 0.45, tone: '#B08A45', k: 0.9, bark: '#C8AE8C', barkK: 0.6 }), birch_l: f({ keep: 0.45, tone: '#B08A45', k: 0.9, bark: '#C8AE8C', barkK: 0.6 }), oak_s: f({ keep: 0.35, tone: '#9C7A42', k: 0.9, bark: '#C8AE8C', barkK: 0.6 }), oak_m: f({ keep: 0.35, tone: '#9C7A42', k: 0.9, bark: '#C8AE8C', barkK: 0.6 }), pine: f({ keep: 0.5, tone: '#9A8A55', k: 0.85 }), sheoak: f({ keep: 0.4, tone: '#A08A55', k: 0.85 }),
    birch_s: f({ keep: 0, tone: '#A98F68', k: 0.85, bark: '#C8AE8C', barkK: 0.6 }), spruce: f({ keep: 0, tone: '#8A7357', k: 0.96, bark: '#D8BD98', barkK: 0.7 }) }),
  bare: true, herb: f({ tone: '#A39664', k: 0.7 }),
  water: f({ deep: '#3A3020', shallow: '#8A7350' }),
  wind: f({ dir: 0.5, calm: 0.4, gust: 0.95, sway: f([0.6, 2]), lean: f([0.04, 0.3]), speed: f([1.2, 4.4]) }),
  flakes: f({ n: f({ high: 380, mid: 220, low: 110 }), box: f([26, 9, 26]), fall: 0.05, size: 0.022, color: '#CFC2A8' }),
  ridge: f({ r: 74, rows: f([f([7, 13, 0.9, 22]), f([2, 7, 0.84, 34])]) }),
  sound: f({ loud: 0.45, creakEvery: f([14, 30]), creak: 0.25 }),
  storm: DUST_STORM,
});
