// configGrill.js — ย่างที่กองไฟที่ก่อเองและของกินในบทที่ 1 : สูตร เวลา ข้อความ · กติกาอยู่ใน grillRules.js (จังหวะกดค้างกับพลิกใช้ COOK ของ configCooking.js)
import { COOK_TEXT } from '../configCooking.js';
import { tuned } from '../tune.js';

/** ของที่ใช้ต่อหนึ่งไม้ : meat เนื้อ · mushroom เห็ด · min = นาทีในเกมที่เดินเพิ่มตอนสุก (ระหว่างกดค้างเวลาเดินเองอยู่แล้วราว 3 นาที) · still = ขยับจากจุดที่เริ่มเกินนี้ = เดินหนี */
export const GRILL = tuned('CH1_GRILL', { meat: 1, mushroom: 2, min: 10, still: 0.12 });
/** สูตร (รูปเดียวกับ RECIPES ของ configCooking.js เรียงตามที่เลือกให้ก่อน) : ไม่ต้องใช้ผักป่า · ได้อาหารสุกชนิดเดียวกับเกมเดิม */
export const GRILL_RECIPES = Object.freeze([
  Object.freeze({ id: 'meatGrill', use: Object.freeze({ meat: GRILL.meat }), out: Object.freeze(['meatGrill', 1]) }),
  Object.freeze({ id: 'mushGrill', use: Object.freeze({ mushroom: GRILL.mushroom }), out: Object.freeze(['mushGrill', 1]) }),
]);
/** ไฟติดอยู่แล้ว : ย่างไม่กินเชื้อ */
export const FREE_FUEL = Object.freeze({ id: null, n: 0 });
/** hold = ปุ่มกดค้างที่กองไฟ · serve = ครบเวลาแล้วได้ของ · pick = เลือกเมนูจากการ์ด · more = ย่างต่อโดยไม่กิน · TAG = คำนำหน้าเหตุการณ์ (ไม่ชนกับ cook-* ของกองไฟประจำทุ่ง) */
export const GRILL_ACT = Object.freeze({ hold: 'fireGrill', serve: 'fireServe', pick: 'firePick', more: 'fireMore' });
export const GRILL_TAG = 'grill';
export const GRILL_TEXT = Object.freeze({
  cook: Object.freeze({ ...COOK_TEXT, light: 'วางข้างไฟ…', leave: 'ยังไม่สุก เก็บของคืนแล้ว' }),
  out: 'ไฟดับก่อนสุก ของยังอยู่ครบ', card: 'ดูกองไฟ', dark: 'ย่างของกิน', darkSub: 'จุดไฟก่อนถึงจะย่างได้', low: 'ไฟใกล้ดับแล้ว เติมไม้ก่อนย่าง', near: 'เข้าใกล้ไฟอีกนิดเพื่อย่าง',
});
/** ไม้ย่าง : side = เยื้องจากตัวเราเท่านี้ (มุม) · out = ปักห่างกลางไฟ */
export const GRILL_VIEW = Object.freeze({ side: 1.5, out: 0.4 });

/** ของที่กินดิบไม่ได้ → บอกว่าต้องทำอะไรก่อน */
export const NOT_YET = Object.freeze({
  meat: 'ยังดิบ กินไม่ได้ ย่างที่กองไฟก่อน', fish: 'ยังดิบ กินไม่ได้ ย่างที่กองไฟก่อน', rabbit: 'ชำแหละก่อน แล้วเอาเนื้อไปย่าง',
});
export const EAT_TEXT = Object.freeze({ title: 'กินอะไรดี', none: 'ไม่มีอะไรกินได้ในกระเป๋า', raw: ' (ดิบ)', cooked: ' (สุก)', better: 'ย่างแล้วอิ่มกว่า' });
