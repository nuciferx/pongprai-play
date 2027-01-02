// configJunk.js — กองขยะและซากในทุ่ง : ที่ตั้ง จำนวนครั้งต่อวัน ของที่คุ้ยได้ และข้อความ · กติกาอยู่ใน junkRules.js
import { tuned } from '../tune.js';
import { SLEEPBAG } from './configHang.js';
import { VALLEY_PILES } from './configValleySpots.js';

/** กองขยะแต่ละกอง (คีย์ = ช่องใน g.junk) · พิกัดของแผนที่นั้น · solid = รัศมีกันเดินทะลุ · r = ขอบกองที่ใช้คิดระยะเอื้อม
 *  ของยาว (รถ) ใส่ along = ระยะของวงกันชนแต่ละวงจากกลาง ตามแกนยาว · loot = ของที่ถอดได้ทีละครั้ง ครบแล้วหมดเลยไม่เติม (ไม่ใส่ = กองที่คนมาทิ้งเพิ่มทุกคืน)
 *  text view = คำบนปุ่มและโมเดลของกองนั้น (ไม่ใส่ = กองขยะในลาน) */
/** tool = ของใช้ติดตัวที่เจอพร้อมกัน (คีย์ใน g.tools) มีแล้วไม่ได้ซ้ำ */
/** wear = เสื้อผ้าที่เจอพร้อมของครั้งนั้น (คีย์ใน configClothes.js) · มีแล้วไม่ได้ซ้ำ · ซากที่ค้นผ่านครั้งนั้นไปก่อนมีเสื้อผ้า ค้นต่อได้จนครบ */
const found = (items, lights = 0, wear = null, tool = null) => Object.freeze({ items: Object.freeze(items), lights, wear, tool });
const PILES = Object.freeze({
  gate: Object.freeze({ map: 'gate', x: 10.8, z: 9.8, yaw: -0.5, solid: 0.56, r: 0.5 }),
  /** รถเก่าตกข้างทาง : แหนบอยู่ในของชิ้นแรกเสมอ (วัตถุดิบหลักของมีดยาว) */
  car: Object.freeze({
    map: 'hunting', x: -31, z: 3.2, yaw: 0.95, solid: 0.4, r: 0.62, along: Object.freeze([-0.58, -0.2, 0.2, 0.58]),
    loot: Object.freeze([found({ blade: 1, scrap: 1 }), found({ cloth: 2 }, 0, 'hoodie'), found({ rubber: 1, copper_wire: 1 }, 0, null, SLEEPBAG), found({ scrap: 2 }, 0, 'cap'), found({ rubber: 1, scrap: 1 }, 0, 'denim')]),
    text: Object.freeze({ dig: 'ค้นซากรถ', hint: (left, min) => `ยังมีของให้ถอดอีก ${left} ครั้ง · ครั้งละราว ${min} นาที`, gone: 'ถอดหมดคันแล้ว เหลือแต่โครงสนิม' }),
    view: Object.freeze({ file: './models/car_wreck.glb', full: 'wreck_full', dug: 'wreck_dug' }),
  }),
  heap: Object.freeze({
    map: 'hunting', x: -21, z: 3, yaw: 0.35, solid: 0.56, r: 0.5,
    loot: Object.freeze([found({ rope: 1, scrap: 1 }, 0, 'beanie'), found({ cloth: 1, fiber: 2 }, 0, 'jeans'), found({ scrap: 1, copper_wire: 1 }, 2, 'brim'), found({ rope: 1, rubber: 1 }, 0, 'army')]),
    text: Object.freeze({ dig: 'คุ้ยกองของทิ้ง', hint: (left, min) => `ยังคุ้ยได้อีก ${left} ครั้ง · ครั้งละราว ${min} นาที`, gone: 'คุ้ยจนหมดแล้ว ตรงนี้ไม่มีใครมาทิ้งเพิ่ม' }),
    view: Object.freeze({ file: './models/field_heap.glb', full: 'heap_full', dug: 'heap_dug' }),
  }),
});
/** กองบนแผนที่ใหญ่ : ของและหน้าตาเหมือนกองเดิม ต่างแค่ที่ตั้ง (configValleySpots.js) และช่องในเซฟ */
const onValley = (id, from) => (VALLEY_PILES[id] ? { [`valley_${id}`]: Object.freeze({ ...PILES[from], ...VALLEY_PILES[id], map: 'valley' }) } : {});
export const JUNK_PILES = Object.freeze({ ...PILES, ...onValley('yard', 'gate'), ...onValley('car', 'car'), ...onValley('heap', 'heap') });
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
  clear: 0.3,   // หญ้าเว้นรอบวงกันชน
  sounds: Object.freeze(['dig', 'clank']), every: 0.6, loud: 0.5,   // เสียงระหว่างคุ้ย สลับกันทุก every วินาที
});
