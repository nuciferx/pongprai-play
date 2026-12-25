// configHuntView.js — ค่าคงที่ฝั่งภาพของหมูป่า/หมาป่า รุ่น 6 : ความสว่างตัว ท่างับ เสียง เซ/ล้ม ม้าตกใจ (ไม่ import อะไร)
// สัญญากับสมองอยู่ที่ design/hunting_v6_contract.md หัวข้อ "เหตุการณ์และสถานะจากกติกา" · หน่วยระยะ = หน่วยเกม เวลา = วินาที

/** ชนิดที่ภาพต้องรู้จักเสมอ (แม้สมองยังไม่ใส่ในตาราง ANIMALS) · stand = ไม่มีไฟล์ของตัวเองใช้โมเดลชนิดอื่นย้อมสีแทน */
export const PRED_VIEW = Object.freeze({
  kinds: Object.freeze(['boar', 'wolf']),
  size: Object.freeze({ boar: Object.freeze({ len: 0.83, h: 0.5 }), wolf: Object.freeze({ len: 0.64, h: 0.44 }) }),
  stand: Object.freeze({ wolf: Object.freeze({ use: 'boar', tint: '#8D9296', scale: 0.77 }) }),
  // ให้เห็นตัวชัดบนพงหญ้ายามเช้ามืด/หัวค่ำ : gain = คูณสีเดิม · glow = สว่างในตัวเล็กน้อย
  lit: Object.freeze({ wolf: Object.freeze({ gain: 1.7, glow: 0.22 }), boar: Object.freeze({ gain: 1.35, glow: 0.12 }) }),
  bite: Object.freeze({ clip: 'fight', sec: 0.8 }),   // ชนโดนคน = เล่นท่างับ/ขวิดระหว่างตั้งหลัก
  files: Object.freeze({ wolf: Object.freeze(['wolf3', 'wolf']) }),   // ชื่อไฟล์ที่ไม่ตามแบบ <ชนิด>3 → <ชนิด>2 → <ชนิด> (รุ่นแรกที่หาเจอใช้เลย ไม่ยิงคำขอรุ่นถัดไป)
  // คลิปที่ไฟล์ไม่มีใช้ตัวนี้แทน (รวมกับ CLIP_FALLBACK เดิม)
  // ตามสัญญารุ่น 7 : drink/root/eat/sniff/scratch→graze · rest→crouch→idle · howl→alert · groom→idle
  clipFallback: Object.freeze({
    stalk: 'walk', warn: 'alert', charge: 'run', recover: 'idle', hit: 'idle', chase: 'run', rear: 'idle',
    drink: 'graze', root: 'graze', eat: 'graze', sniff: 'graze', scratch: 'graze', rest: 'crouch', howl: 'alert', groom: 'idle',
  }),
  once: Object.freeze(['takeoff', 'die', 'hit', 'howl']),
});

/** หมาป่างับ/หมูป่าขวิดสัตว์อื่น (maul) · ซากหมด (eaten) : ตัวโจมตีเล่น fight · ฝุ่นเล็ก ไม่มีเลือด · ซากจางหาย */
export const MAUL_VIEW = Object.freeze({ clip: 'fight', sec: 0.8, dust: Object.freeze({ color: '#CDB88E', n: 5 }), fadeSec: 0.6 });

/** สมรรถนะ : ตัวที่ไกลกล้องเกินระยะนี้ หรืออยู่นอกจอ อัปเดตแอนิเมชัน 1 ใน skip เฟรม (ชดเชย dt) และไม่ทอดเงา */
export const ANIMAL_PERF = Object.freeze({ far: 30, skip: 4, radius: 1.2 });

/** หอน : ได้ยินถึง range หน่วย (เบามาก ๆ ที่ปลายระยะ) · ตัวอื่นหอนตอบเหลื่อมกัน · เสียงเดินไปตามตำแหน่ง (ซ้าย/ขวาของกล้อง) */
export const HOWL_VIEW = Object.freeze({
  range: 70, floor: 0.07, pan: 6,          // pan = ใกล้กว่านี้ เสียงค่อย ๆ เข้ากลาง
  answers: 2, answerAt: 1.3, answerGap: 0.9, answerPitch: Object.freeze([0.9, 1.12]), answerLoud: 0.6,
  // ท่วงทำนอง : ไต่ขึ้น → ค้างสั่นเบา ๆ → ลากลง (f0→f1 Hz · at = เริ่มกี่วินาที · att = เวลาเสียงค่อย ๆ ดังขึ้น)
  notes: Object.freeze([{ f0: 300, f1: 470, at: 0, len: 1.3, att: 0.6 }, { f0: 470, f1: 515, at: 1.0, len: 1.6, att: 0.35 }, { f0: 515, f1: 245, at: 2.45, len: 1.8, att: 0.3 }]),
  parts: Object.freeze([{ mul: 1, gain: 0.1, cents: 0 }, { mul: 1, gain: 0.06, cents: 9 }, { mul: 2, gain: 0.02, cents: -4 }]),
  vib: Object.freeze([5.2, 16]),           // [ความถี่ Hz, ลึก cents]
});

/** เสียงสัตว์ใกล้ตัว : หมูป่าคุ้ยดิน (clip root) เฉพาะ near หน่วย · ไก่ป่ากระพือปีก (takeoff/fly) */
export const CRITTER_SOUND = Object.freeze({ dig: Object.freeze({ near: 7, every: 0.6 }), wing: Object.freeze({ near: 14, every: 0.42 }) });

/** สถานะที่นับเป็นคุกคาม (เสียงหอน ม้าตื่น) · ไม่มีป้ายหรือเส้นเตือนบนจอ (เจ้าของเกมสั่ง 2026-12-23) */
export const THREAT_VIEW = Object.freeze({
  states: Object.freeze(['stalk', 'chase', 'warn', 'charge']),
  dust: Object.freeze({ color: '#CDB88E', n: 12 }),
  hear: 14,                                // เสียงสัตว์เบาลงตามระยะ : ถึงระยะนี้เหลือค่าต่ำสุด
  quiet: 0.25,
  sound: Object.freeze({ warn: Object.freeze({ boar: 'boarGrunt', wolf: 'wolfGrowl' }), charge: Object.freeze({ boar: 'boarCharge', wolf: 'wolfGrowl' }) }),
  horseAlert: 7, horseGap: 8,              // ม้าไม่มีคนขี่ : หมาป่าตื่นใกล้กว่านี้ → ร้อง + ท่า alert (ไม่เกินทุกกี่วินาที)
  camTall: 1.65,                           // จอตั้ง (มือถือ) แคบกว่า ถอยมากกว่า
  camClose: 1.28,                          // กล้องถอยออกเมื่อถูกคุกคาม (ตัวคูณระยะ)
});

/** โดนชน (hurt) : ผลักตาม dir · จอสั่นเบา · ขอบจอวาบอุ่น (ไม่แดงเลือด) · กันโดนซ้ำ = กะพริบ */
export const HURT_VIEW = Object.freeze({
  push: 1.2, pushSec: 0.3, step: 0.1,
  clipFront: 'hurtFront', clipBack: 'hurtBack', control: 0.6,   // ต้องบังคับตัวได้ภายในเท่านี้
  lean: 0.38, leanSec: 0.45,                                   // ไม่มีคลิป : เอนตัวด้วยโค้ด (rad · วินาที)
  shake: Object.freeze({ px: 5, sec: 0.35, hz: 38, scale: 1.02 }),
  flash: Object.freeze({ sec: 0.45, color: '255,170,70', alpha: 0.55, spread: 110 }),
  invuln: 1.5, blinkHz: 8, blinkOn: 0.6,
});

/** แรงหมด (down) : ท่า fall → จอจาง → ตื่นที่บ้านแบบเบา (vitals.faint ตัวเลือก) */
export const DOWN_VIEW = Object.freeze({
  clip: 'fall', fallSec: 1.1, fadeAt: 0.4, fadeSec: 0.75, lean: 1.45,
  faint: Object.freeze({ hours: 4, energy: 60, foodMin: 25, only: Object.freeze(['meat', 'fish']), lose: 0.5 }),
  caption: 'หมดแรงสู้… ลากตัวเองกลับถึงบ้าน',
});

/** ม้าตกใจตอนขี่ : เล่น rear ครั้งเดียว ความเร็วเป็น 0 ไม่เกิน sec · คนไม่หลุดจากอาน (เอนตามท่า) */
export const SPOOK_VIEW = Object.freeze({ sec: 0.7, lean: 0.3, alertSec: 2.5 });
