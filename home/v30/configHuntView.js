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
  files: Object.freeze({ wolf: Object.freeze(['wolf']) }),   // ชื่อไฟล์ที่ไม่ตามแบบ <ชนิด>2
  // คลิปที่ไฟล์ไม่มีใช้ตัวนี้แทน (รวมกับ CLIP_FALLBACK เดิม)
  clipFallback: Object.freeze({ stalk: 'walk', warn: 'alert', charge: 'run', recover: 'idle', hit: 'idle', chase: 'run', rear: 'idle' }),
  once: Object.freeze(['takeoff', 'die', 'hit']),
});

/** สถานะที่นับเป็นคุกคาม (เสียงหอน ม้าตื่น) · ไม่มีป้ายหรือเส้นเตือนบนจอ (เจ้าของเกมสั่ง 2026-12-23) */
export const THREAT_VIEW = Object.freeze({
  states: Object.freeze(['stalk', 'chase', 'warn', 'charge']),
  dust: Object.freeze({ color: '#CDB88E', n: 12 }),
  hear: 14,                                // เสียงสัตว์เบาลงตามระยะ : ถึงระยะนี้เหลือค่าต่ำสุด
  quiet: 0.25,
  howlOff: 25,                             // ไม่มีหมาป่าตื่นนานเท่านี้ = ฝูงเห็นคนครั้งต่อไปหอนใหม่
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
