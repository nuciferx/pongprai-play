// configBody.js — ร่างกายและวันของบทที่ 1 : ความยาววัน อุ่น ง่วง เพดานแรง คำเตือน และการสลบ · กติกาอยู่ใน bodyRules.js timeRules.js faintRules.js
import { FOOD } from '../config.js';
import { tuned } from '../tune.js';

export const BODY = tuned('BODY', {
  dayMin: 30,                                          // 06:00–22:00 ใช้กี่นาทีจริง · กลางคืนอัตราเดียวกัน (22:00–06:00 = ครึ่งหนึ่ง 15 นาที)
  coldFrom: 1200,                                      // เริ่มหนาวกี่โมง (นาทีของวัน) ถึงเช้า RULE.dawn
  /** ชั่วโมงเกมที่หลอดเต็มใช้จนหมด หรือหมดแล้วใช้จนเต็ม : cold กลางคืนไม่มีไฟ · day กลางวัน · fire ใกล้ไฟ · shelter ในที่กำบัง · sleep หลับ (ความตื่น) */
  hours: { cold: 5.5, day: 10, fire: 2, shelter: 3, sleep: 8 },
  /** ความตื่น : เต็มแล้วลดถึง low ใน awake ชั่วโมง (เช้า → 22:00) แล้วฝืนต่อได้อีก last ชั่วโมงจนหมด (เที่ยงวันถัดไป) */
  wake: { low: 30, awake: 16, last: 14 },
  fireR: 2.2,                                          // ห่างไฟไม่เกินนี้ถึงอุ่น (หน่วยเกม)
  cap: { from: 40, least: 40 },                        // หลอดต่ำกว่า from เพดานแรงค่อย ๆ ลดจาก 100 จนเหลือ least เมื่อหลอดหมด
  warn: { food: 10, warm: 25, wake: 10 }, rearm: 10,   // เตือนเมื่อหลอดต่ำกว่านี้ · กลับขึ้นไปเกิน warn + rearm = เตือนใหม่ได้
  grace: 40,                                           // เตือนง่วงแล้วอย่างน้อยกี่นาทีเกมถึงหลับไปเอง
  faint: { hours: 6, lose: 0.25, food: 35, warm: 50, wake: 35 },   // สลบ : เวลาหาย · ของที่เสีย · ค่าพื้นของแต่ละหลอดตอนตื่น
});
/** หลอดร่างกายที่เตือนเมื่อต่ำและกดเพดานแรง (ช่องใน g.vit) · แรงไม่อยู่ในนี้ */
export const BARS = Object.freeze(['food', 'warm', 'wake']);
/** หลอดที่หมดแล้วล้มลงหลับเอง : ง่วงอย่างเดียว · หิวกับหนาวหมด = แรงเต็มได้น้อยจนเดินช้า ไม่สลบ */
export const DOZE_BARS = Object.freeze(['wake']);
/** kind ของกองไฟใน g.placed · ติดอยู่เมื่อ until ยังไม่ถึง */
export const CAMPFIRE = 'campfire';
/** ของที่เสียได้ตอนสลบ แยกเป็นสองกลุ่ม คิดสัดส่วนทีละกลุ่ม · ของทำมีด เชื้อไฟ เครื่องมือ ไม้ขีด เหรียญ ไม่อยู่ในนี้จึงไม่หาย */
export const FAINT_LOSE = Object.freeze({
  food: Object.freeze([...Object.keys(FOOD), 'meat', 'fish'].filter((id, i, all) => all.indexOf(id) === i)),
  sale: Object.freeze(['rubber', 'copper_wire', 'feather', 'hide', 'rabbit']),
});
/** เหตุที่ล้มเพราะสัตว์ (ไม่ใช่หลอดหมด) */
export const HURT = 'hurt';
export const BODY_TEXT = Object.freeze({
  warn: Object.freeze({
    food: 'หิวจนตาลาย ต้องหาอะไรกินก่อน', warm: 'หนาวจนตัวสั่น ต้องหาไฟหรือที่กำบังก่อน', wake: 'ตาจะปิดอยู่แล้ว ต้องหาที่นอนก่อน',
  }),
  fall: 'หน้ามืด… ล้มลงไป', doze: 'ตาปิดลงเอง… หลับไปตรงนั้น',
  woke: Object.freeze({ food: 'หิวจนหมดสติไป', warm: 'หนาวจนหมดสติไป', wake: 'ง่วงจนหลับไปเองตรงนั้น', [HURT]: 'ล้มลงไปพักใหญ่' }),
  since: 'ตื่นมาอีกทีราว', lost: 'ของหายไป', kept: 'ของยังอยู่ครบ',
});
/** ท่าที่บอกว่าหนาวหรือง่วง (ขยับทั้งตัว ไม่เกี่ยวกับความเร็ว) · from = เริ่มเห็นเมื่อหลอดต่ำกว่านี้ */
export const BODY_POSE = Object.freeze({
  shiver: Object.freeze({ from: 45, hz: 46, x: 0.007, lean: 0.07 }),
  drowse: Object.freeze({ from: 35, hz: 1.1, sway: 0.055, nod: 0.09, yawnEvery: 9, yawnSec: 1.8, yawn: 0.17 }),
  stretch: Object.freeze({ sec: 2.6, lean: 0.24, rise: 0.035, sway: 0.09 }),   // บิดตัวครั้งเดียวตอนตื่นสดชื่น
  alarm: Object.freeze({ sec: 1.8, hz: 7, sway: 0.13, lean: 0.2 }),   // เซหนึ่งครั้งพร้อมข้อความเตือน
});
