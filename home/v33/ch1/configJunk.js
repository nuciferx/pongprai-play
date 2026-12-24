// configJunk.js — กองขยะ : ที่ตั้ง จำนวนครั้งต่อวัน ของที่คุ้ยได้ และข้อความ · กติกาอยู่ใน junkRules.js
import { tuned } from '../tune.js';

/** กองขยะแต่ละกอง (คีย์ = ช่องใน g.junk) · พิกัดของแผนที่นั้น · solid = รัศมีกันเดินทะลุ · r = ขอบกองที่ใช้คิดระยะเอื้อม */
export const JUNK_PILES = Object.freeze({
  gate: Object.freeze({ map: 'gate', x: 10.8, z: 9.8, yaw: -0.5, solid: 0.56, r: 0.5 }),
});
/** min = นาทีในเกมต่อครั้ง · ms = เวลาจริงของท่า · second third = โอกาสเจอของชิ้นที่สอง/สาม · matches = โอกาสเจอไม้ขีด (ครั้งละ lights ก้าน)
 *  weight = น้ำหนักสุ่มต่อชนิด (มากกว่า = เจอบ่อยกว่า) */
export const JUNK = tuned('JUNK', {
  perDay: 3, min: 25, ms: 2600, second: 0.6, third: 0.2, matches: 0.1, lights: 2,
  weight: { scrap: 5, cloth: 3, fiber: 3, rubber: 2, rope: 1.5, copper_wire: 1.5 },
});
/** ของที่แน่นอนในครั้งแรก ๆ ของเกม เรียงตามครั้งที่คุ้ย : ครบสามครั้งได้ของทำมีดและไม้ขีด */
export const JUNK_FIRST = Object.freeze([
  Object.freeze({ items: Object.freeze({ scrap: 1, fiber: 1 }), lights: 0 }),
  Object.freeze({ items: Object.freeze({ cloth: 1, scrap: 1 }), lights: 0 }),
  Object.freeze({ items: Object.freeze({ rope: 1 }), lights: 2 }),
]);
export const JUNK_TEXT = Object.freeze({
  dig: 'คุ้ยกองขยะ', hint: (left, min) => `วันนี้คุ้ยได้อีก ${left} ครั้ง · ครั้งละราว ${min} นาที`,
  tomorrow: 'วันนี้คุ้ยหมดแล้ว คนในเมืองขนของมาทิ้งตอนกลางคืน พรุ่งนี้ค่อยมาใหม่',
  matches: (n) => `เจอไม้ขีด ${n} ก้าน จุดไฟได้อีก ${n} ครั้ง`,
});
export const JUNK_KIND = 'junkDig';
export const JUNK_VIEW = Object.freeze({
  file: './models/junk_pile.glb', full: 'pile_full', dug: 'pile_dug',
  sounds: Object.freeze(['dig', 'clank']), every: 0.6, loud: 0.5,   // เสียงระหว่างคุ้ย สลับกันทุก every วินาที
});
