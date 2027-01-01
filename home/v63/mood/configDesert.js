// configDesert.js — บรรยากาศทะเลทรายฝั่งข้ามภูเขา และพายุฝุ่น · ช่องเดียวกับ COLD และ SNOW_STORM ใน configMood.js (คำอธิบายช่องอยู่ที่นั่น) · "หิมะ" ในชื่อช่อง = ทรายที่นี่
const f = Object.freeze;

/** พายุฝุ่น : กำแพงฝุ่นโผล่ที่ขอบฟ้าด้านต้นลม เคลื่อนเข้ามา แล้วกลืนทุกอย่างเป็นสีน้ำตาล */
const DUST_STORM = f({
  light: f({ dusk: '#9C8461', duskK: 0.8, white: '#94744E', whiteK: 0.96, duskFog: f([14, 52]), fog: f([0.5, 11]), gust: 0.66, sun: 0.3, sky: 0.86, duskPower: 0.78, duskHaze: 0.62 }),
  wind: f({ warn: 0.45, full: f([1, 1.5]), speed: 8.5 }),
  cover: f({ fall: 0.86, frost: 0.5, bury: 9 }),
  streaks: f({ n: f({ high: 1500, mid: 800, low: 400 }), box: f([24, 9, 24]), size: f([0.02, 0.5]), low: 1.5, fall: 0.15, alpha: 0.42, color: '#D9BC8E', soft: 0, idle: 0.16 }),
  billows: f({ n: f({ high: 60, mid: 36, low: 18 }), box: f([30, 6, 30]), size: f([3.6, 8.5]), low: 2, fall: 0, alpha: 0.2, color: '#B08A5C', soft: 1, idle: 0.22 }),
  /** กำแพงฝุ่น : far near = ระยะจากกล้องตอนเริ่มเห็นและตอนถึงตัว · high = สูง · arc = กว้างกี่เรเดียน */
  wall: f({ far: 72, near: 15, high: 34, arc: 3.4, low: '#6E5338', top: '#B28D60' }),
});

export const DESERT = f({
  light: f({ sun: '#F3DDB4', sunK: 0.7, sunPower: 0.95, air: '#CDBFA6', earth: '#8A6D4A', skyPower: 1.05, back: '#BFAE90', backK: 0.9, fog: f([22, 66]), pull: 0.66, haze: 0.95 }),
  night: f({ sun: 0.1, sky: 0.22, back: '#0D0F16', fog: f([7, 30]), unlit: 0.17, moon: '#9FA9C8', air: '#7C84A0', earth: '#332C28' }),
  cover: f({ straw: 1, low: '#58452C', high: '#C4A870', soil: '#7D674E', soilK: 0.85, snow: '#AD987A', fall: 0.64, frost: 0.18, buried: 0.97, ripple: 0.3 }),
  trees: f({ birch_s: f({ keep: 0, tone: '#A98F68', k: 0.85, bark: '#C8AE8C', barkK: 0.6 }), spruce: f({ keep: 0, tone: '#8A7357', k: 0.96, bark: '#D8BD98', barkK: 0.7 }) }),
  bare: true, herb: f({ tone: '#A39664', k: 0.7 }),
  water: f({ deep: '#3A3020', shallow: '#8A7350' }),
  wind: f({ dir: 0.5, calm: 0.15, gust: 0.9, sway: f([0.6, 2]), lean: f([0.04, 0.3]), speed: f([0.4, 4]) }),
  flakes: f({ n: f({ high: 380, mid: 220, low: 110 }), box: f([26, 9, 26]), fall: 0.05, size: 0.022, color: '#E0C69A' }),
  ridge: f({ r: 74, rows: f([f([7, 13, 0.9, 22]), f([2, 7, 0.84, 34])]) }),
  sound: f({ loud: 0.45, creakEvery: f([14, 30]), creak: 0.25 }),
  storm: DUST_STORM,
});
