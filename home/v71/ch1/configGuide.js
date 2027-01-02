// configGuide.js — เข็มทิศกับแผนที่กระดาษ : ของที่ต้องมีก่อนจึงดูทิศและกางแผนที่ได้ · ซื้อที่ร้านเจฟ เก็บใน g.tools · กติกาซื้ออยู่ใน shopRules.js
export const COMPASS = 'compass', MAP = 'map';
/** price = เหรียญ · why = บอกว่าซื้อไปทำอะไร */
export const GUIDES = Object.freeze({
  [COMPASS]: Object.freeze({ name: 'เข็มทิศ', price: 6, why: 'รู้ว่าทางไหนคือเหนือ', done: 'ได้เข็มทิศแล้ว เข็มชี้เหนืออยู่ด้านบน' }),
  [MAP]: Object.freeze({ name: 'แผนที่', price: 4, why: 'กางดูแล้วรู้ว่าตัวเองอยู่ตรงไหน', done: 'ได้แผนที่แล้ว กางดูได้จากย่าม' }),
});
/** ผืนแผนที่ : ขอบเขตของแต่ละที่ในหน่วยเกม และกรอบบนกระดาษ [x, y, กว้าง, สูง] (กระดาษ 1100 × 619) */
export const MAP_REGIONS = Object.freeze({
  hunting: Object.freeze({ name: 'ทุ่งรอยเท้า', x0: -52, x1: 52, z0: -52, z1: 52, box: Object.freeze([105, 105, 400, 400]) }),
  gate: Object.freeze({ name: 'ลานหน้าประตู', x0: -18, x1: 18, z0: -16, z1: 16.4, box: Object.freeze([565, 218, 176, 160]) }),
  market: Object.freeze({ name: 'Ravenmouth', x0: 0, x1: 29, z0: -21, z1: 14, box: Object.freeze([786, 185, 190, 228]) }),
});
/** จุดที่มีชื่อบนแผนที่ (พิกัดของที่นั้น) */
export const MAP_MARKS = Object.freeze({
  hunting: Object.freeze([{ x: 4, z: -30, name: 'ลำธาร' }, { x: -2.5, z: -2.8, name: 'กองไฟเก่า' }]),
  gate: Object.freeze([]),
  market: Object.freeze([{ x: 7, z: -5, name: 'ร้านเจฟ' }, { x: 19.7, z: -3.5, name: 'ที่พัก' }]),
});
