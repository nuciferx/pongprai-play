// configTorch.js — ความมืดตอนกลางคืน คบเพลิง และยางไม้บนต้นสน : ตัวเลข จุด ข้อความ · กติกาอยู่ใน torchRules.js resinRules.js
import { tuned } from '../tune.js';

export const TORCH = 'torch', RESIN = 'resin';
/** คบหนึ่งอันติดได้กี่นาทีเกม · near = ยืนใกล้กองไฟที่ติดอยู่เท่านี้ต่อไฟได้โดยไม่ใช้ไม้ขีด */
export const TORCH_RULE = tuned('TORCH', { minutes: 150, near: 2.2 });
export const TORCH_TEXT = Object.freeze({
  name: 'คบเพลิง', free: 'มือเปล่า', icon: 'icons/torch.png',
  none: 'ยังไม่มีคบเพลิง ทำได้จากกิ่งไม้ ผ้าเก่าหรือหญ้าแห้ง กับยางไม้', noMatch: 'ไม่มีไม้ขีด ต้องต่อไฟจากกองไฟที่ติดอยู่',
  lit: (min, matches) => `จุดคบเพลิงแล้ว ติดได้อีกราว ${Math.round(min)} นาที · ไม้ขีดเหลือ ${matches}`,
  litFire: (min) => `ต่อไฟจากกองไฟแล้ว ติดได้อีกราว ${Math.round(min)} นาที`,
  stowed: (min) => `ดับคบเพลิงเก็บไว้ ยังใช้ได้อีกราว ${Math.round(min)} นาที`, out: 'คบเพลิงมอดหมดแล้ว',
  left: (min) => `เหลือราว ${Math.round(min)} นาที`, spare: (n) => `มีสำรอง ${n} อัน`, burning: 'ติดไฟอยู่',
  note: 'ถือคบเพลิงมือซ้าย กลางคืนจะเห็นรอบตัว · จุดด้วยไม้ขีด หรือต่อไฟจากกองไฟที่ติดอยู่',
});
/** กลางคืนมืดจริง : แสงฟ้าที่เหลือ (เท่าของเดิม) สีฟ้า และระยะหมอกดำ [ใกล้, ไกล] เมื่อมืดสนิท */
export const NIGHT = tuned('NIGHT', { sun: 0.03, sky: 0.09, back: '#03050A', fog: [5, 18], unlit: 0.07, warm: 1.1 });   // unlit = วัสดุไม่รับแสง (หญ้า) เหลือสีเท่านี้ · warm = แรงของแสงไฟบนหญ้า
/** ภาพคบเพลิง : ด้ามในมือซ้าย เปลวกับแสงที่ปลาย · long = ยาวทั้งอัน (0.25 = 54 ซม.) · grip = ปลายด้ามโผล่ใต้มือ · arm fore = ทิศต้นแขนกับปลายแขนตอนชู · lean = ทิศที่ด้ามชี้ (พื้นที่ตัวละคร : ออกข้างซ้าย ขึ้น หน้า) */
export const TORCH_VIEW = Object.freeze({
  long: 0.25, r: 0.0075, head: 0.062, headR: 0.018, grip: 0.045, wood: '#6B4A2C', wrap: '#2B2118',
  size: 0.085, glow: 1.7, light: 11, smoke: 0.12, tip: 0.02, arm: Object.freeze([0.5, -0.72, 0.48]), fore: Object.freeze([0.34, 0.62, 0.7]), lean: Object.freeze([0.16, 1, 0.2]),
  bones: Object.freeze({ arm: 'LeftArm', fore: 'LeftForeArm', hand: 'LeftHand' }),
});

/* ---------- ยางไม้ ---------- */
export const RESIN_KIND = 'resinScrape';
/** n = ได้กี่ก้อนต่อต้น · days = กี่เช้าถึงมียางใหม่ · most = ต้นสนที่มียางต่อแผนที่ (ต้นที่ใกล้ทางเดินที่สุดก่อน) · r = ระยะแตะจากผิวลำต้น */
export const RESIN_RULE = tuned('RESIN', { n: 1, days: 2, ms: 2600, min: 5, most: 8, r: 0.5 });
/** ลำต้นของต้นสนที่แผนที่วางเป็นจุดค้น (S.finds ที่เป็นยางและไม่มีโมเดลกล่อง เช่น ต้นสนในลานหน้าประตู) หนาเท่านี้ */
export const RESIN_TRUNK = 0.19;
export const RESIN_TEXT = Object.freeze({ act: 'ขูดยางไม้', needKnife: 'ต้องมีมีดไว้ขูดยาง', hint: 'ใช้มีดขูด' });
export const RESIN_VIEW = Object.freeze({ part: 'resin', amber: '#E0962A', glint: '#F6C55A', y: 0.42, lump: 0.045 });
