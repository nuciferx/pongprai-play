// configMood.js — บรรยากาศต่อแผนที่ : สีแสง หมอก หญ้าแห้ง หิมะทับ ลม เกล็ดหิมะ รอยเท้า เสียงลม พายุ (ที่เดียว) · แผนที่ที่ไม่มีในตาราง = ภาพเดิม
// ลิงก์ ?mood=off ปิดทั้งหมดไว้เทียบภาพเดิม
import { DESERT } from './configDesert.js';
import { TUNDRA_COVER } from '../wild/configTundra.js';

const f = Object.freeze;
export const MOOD_PARAM = 'mood', MOOD_OFF = 'off';

/** พายุหิมะทับบรรยากาศปกติ : warn = ช่วงก่อตัว · full = เต็มแรง (ตัวคูณ 0–1 มาจาก ch1/stormRules.js) */
const SNOW_STORM = f({
  /** dusk = สีฟ้าช่วงก่อตัว · white = สีฟ้าตอนเต็มแรง · fog = [เริ่มจาง เทียบระยะกล้อง, มองเห็นเลยตัวเราไปเท่านี้ (หน่วยเกม 1 ม. = 0.46)] · gust = ลมกระโชกแล้วเห็นใกล้ลงเหลือ · duskHaze = หมอกเข้มกว่าฟ้าช่วงก่อตัว */
  light: f({ dusk: '#69747F', duskK: 0.75, white: '#A3ADB5', whiteK: 0.94, duskFog: f([14, 46]), fog: f([0.62, 13]), gust: 0.72, sun: 0.22, sky: 1.02, duskPower: 0.72, duskHaze: 0.86 }),
  wind: f({ warn: 0.45, full: f([1, 1.5]), speed: 7.5 }),
  /** หิมะคลุมพื้นเพิ่มถึง fall · frost = ปลายหญ้าขาว · bury = รอยเท้าถูกกลบเร็วขึ้นกี่เท่า */
  cover: f({ fall: 0.74, frost: 0.92, bury: 9 }),
  /** เส้นหิมะพุ่งตามลม และก้อนหิมะฟุ้งเรี่ยพื้น : n ตามระดับคุณภาพ · box = กล่องรอบตัว · size = [กว้าง, ยาว] · low = กองอยู่ใกล้พื้นแค่ไหน · fall = ตกเร็ว · idle = วันปกติ [ลมเบา, ลมแรง] ลมกระโชกแล้วเห็นแค่ไหน (0 = ไม่เห็น) */
  streaks: f({ n: f({ high: 2100, mid: 1100, low: 520 }), box: f([24, 10, 24]), size: f([0.03, 0.42]), low: 1, fall: 1.7, alpha: 0.62, color: '#EDF1F4', soft: 0, idle: f([0, 0]) }),
  billows: f({ n: f({ high: 46, mid: 30, low: 16 }), box: f([30, 5, 30]), size: f([3.2, 7.5]), low: 2.4, fall: 0, alpha: 0.13, color: '#D6DDE2', soft: 1, idle: f([0, 0]) }),
});

/** ที่หนาวฝั่งแรกของภูเขา : ฟ้าปิด หญ้าตาย หิมะเก่าเป็นหย่อม */
const COLD = f({
  /** k = ผสมเข้าหาสีนี้แค่ไหนตอนกลางวัน · power = คูณแรงแสงเดิม · fog = [เริ่มจาง, ทึบ] วันลมสงบ · pull = ลมแรงสุดหมอกเข้ามาเหลือสัดส่วนนี้ · haze = หมอกเข้มกว่าฟ้าเท่านี้ (ของไกลเป็นเงาเข้ม ไม่ใช่เงาขาว) */
  light: f({ sun: '#D9E2EA', sunK: 0.72, sunPower: 0.72, air: '#B9C6D2', earth: '#6C665C', skyPower: 1.12, back: '#9AA5AD', backK: 0.86, fog: f([20, 62]), pull: 0.74, haze: 0.86 }),
  /** กลางคืนทับ NIGHT (ch1/configTorch.js) : หิมะสะท้อนแสงจาง ๆ พอเห็นทางใกล้ตัว ไกลออกไปยังมืด */
  night: f({ sun: 0.1, sky: 0.22, back: '#0A1019', fog: f([7, 30]), unlit: 0.17, moon: '#8FA9D8', air: '#7088AE', earth: '#2A2E38' }),
  /** ย้อมของเขียวเป็นฟาง : low high = สีโคนกับปลาย · soil = สีดินเปล่าที่ผสมเข้าไป soilK · fall = หิมะคลุมมากน้อย (0–1) · frost = น้ำค้างแข็งปลายหญ้า · buried = หญ้าเตี้ยจมหิมะแค่ไหน (พงที่ซ่อนตัวได้ไม่จม) */
  cover: f({ straw: 1, low: '#3A332C', high: '#B3A48A', soil: '#544C44', soilK: 0.78, snow: '#D5DDE4', fall: 0.41, frost: 0.5, buried: 0.72 }),
  /** ใบ : keep = สัดส่วนช่อใบที่เหลือ · tone = สีที่ย้อม · k = แรงย้อม (ชนิดต้นใน STAND.species) */
  trees: f({ birch_s: f({ keep: 0, tone: '#A98F68', k: 0.85 }), spruce: f({ keep: 0.4, tone: '#C2AC97', k: 0.96 }) }),
  /** พุ่มไม้กับไม้หนุ่มโกร๋น เหลือแต่กิ่ง · ผักป่าซีดแต่ยังเห็นชัดกว่าหญ้า */
  bare: true, herb: f({ tone: '#94906C', k: 0.8 }),
  water: f({ deep: '#1B2D36', shallow: '#6F858C' }),
  /** ลม : dir = ทิศที่พัดไป (เรเดียน จาก +x ไป +z) · calm gust = ความแรงต่ำสุด/สูงสุด · sway = หญ้าส่าย · lean = หญ้าลู่ */
  wind: f({ dir: 0.5, calm: 0.25, gust: 1, sway: f([0.7, 2.1]), lean: f([0.05, 0.34]), speed: f([0.5, 3.4]) }),
  /** เกล็ดหิมะรอบกล้อง : n ตามระดับคุณภาพ · box = กว้าง สูง ลึก (หน่วยเกม) · fall = ความเร็วตก */
  flakes: f({ n: f({ high: 520, mid: 300, low: 140 }), box: f([26, 11, 26]), fall: 0.55, size: 0.034, color: '#E4EAF0' }),
  /** แนวเขาไกล : r = รัศมี · rows = [สูงต่ำสุด, สูงสุด, เข้มกว่าฟ้า, จำนวนยอด] */
  ridge: f({ r: 74, rows: f([f([5, 15, 0.94, 46]), f([2, 8, 0.9, 64])]) }),
  sound: f({ loud: 0.5, creakEvery: f([9, 22]), creak: 0.35 }),
  storm: SNOW_STORM,
});
/** อากาศที่มี (ลิงก์ ?mood=desert เปลี่ยนทั้งแผนที่ไว้ดู) และแผนที่ไหนใช้อากาศอะไร */
export const MOODS = f({ cold: COLD, desert: DESERT });
/** ตอนนี้ทุกแผนที่ = หน้าร้อนแห้งแล้ง มีพายุฝุ่น (เจ้าของกำหนด 2027-01-01) · หนาวหิมะเก็บไว้ใช้ภายหลัง ดูได้ที่ ?mood=cold · ชนิดพายุต้องตรงกับ g.dry (boot.js) */
export const MOOD = f({ valley: MOODS.desert, market: MOODS.desert, gate: MOODS.desert, hunting: MOODS.desert, wild: f({ ...DESERT, cover: f({ ...DESERT.cover, ...TUNDRA_COVER }) }) });
/** แผนที่ที่ต้องเห็นไกล : ทับเฉพาะช่องนี้ · ridge: null = มีเนินจริงของแผนที่แล้ว */
const WIDE = f({ light: f({ fog: f([26, 230]), pull: 0.72 }), night: f({ fog: f([9, 90]) }), ridge: null });
/** แผนที่สุ่มกว้างสามเท่า : หมอกบางลงให้เห็นเขาเหมืองแต่ไกล */
const VAST = f({ light: f({ fog: f([45, 430]), pull: 0.72 }), night: f({ fog: f([12, 130]) }), ridge: null });
export const MOOD_OPEN = f({ valley: WIDE, wild: VAST });

/** รอยเท้า (หน่วยเกม 1 ม. = 0.46) : step = ระยะต่อก้าว · wide = ห่างจากแนวกลาง · size = [กว้าง, ยาว] · shape = 0 รองเท้า 1 กีบคู่ 2 อุ้งเท้า 3 กีบม้า */
export const TRACKS = f({
  hero: f({ step: 0.3, wide: 0.055, size: f([0.066, 0.17]), shape: 0 }),
  kinds: f({
    rabbit: f({ step: 0.2, wide: 0.03, size: f([0.04, 0.075]), shape: 2 }), pheasant: f({ step: 0.14, wide: 0.02, size: f([0.045, 0.05]), shape: 2 }),
    deer: f({ step: 0.26, wide: 0.05, size: f([0.055, 0.085]), shape: 1 }), boar: f({ step: 0.22, wide: 0.055, size: f([0.065, 0.08]), shape: 1 }),
    wolf: f({ step: 0.26, wide: 0.045, size: f([0.07, 0.09]), shape: 2 }), horse: f({ step: 0.34, wide: 0.07, size: f([0.095, 0.1]), shape: 3 }),
  }),
  max: 900, life: 260, lift: 0.014, jump: 3, old: 0.55,   // life = วินาทีจริงที่รอยค่อย ๆ ถูกกลบ · jump = ขยับเกินนี้ใน 1 เฟรม = ย้ายที่ ไม่ใช่เดิน · old = ความจางของรอยเก่าที่มีตั้งแต่เปิดแผนที่
});
