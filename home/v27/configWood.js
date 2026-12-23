// configWood.js — ค่าคงที่ของไม้ทั้งหมด (ที่เดียว · ออกแบบใน DESIGN_wood.md ข้อ 3-5) · ค่าบาลานซ์เป็นค่าตั้งต้นรอลองเล่น
// config.js ส่งต่อด้วย export * · ไฟล์นี้ import แค่ tune.js (ที่ไม่ import config กลับ · กันวงรอบ)
import { tuned } from './tune.js';

/** ของไม้ 8 ชนิด : ชื่อไทย · น้ำหนักกก./ชิ้น (ซุงมีขนาดกำกับ น้ำหนักเป็นหน่วยเล่นเฉลี่ย) */
export const WOOD_ITEM = Object.freeze({
  stick: { name: 'กิ่ง', kg: 0.5 },
  firewood: { name: 'ฟืน', kg: 2 },
  pole: { name: 'เสา', kg: 10 },
  logS: { name: 'ซุงสั้น', kg: 12 },
  logL: { name: 'ซุงยาว', kg: 24 },
  logG: { name: 'ซุงใหญ่', kg: 120 },
  beam: { name: 'คาน', kg: 12 },
  plank: { name: 'กระดาน', kg: 1.5 },
});
/** ของที่ไม่เข้ากระเป๋า : เป็นวัตถุในโลก (ลากหรือกว้านเท่านั้น) */
export const WOOD_WORLD = Object.freeze(['logG']);

/** จังหวะงาน : anim · ms · power (แรงที่ใช้ · ตรงกับ WORK_COST ของท่าเดิม ท่าใหม่ใช้แรงตามค่านี้) · choose = ผู้เล่นต้องเลือก
 *  ท่า saw / wedge / split / hew ยังไม่มีในเกม (ชื่อใหม่ รอทำคีย์เฟรมมือ) */
export const CUT = tuned('CUT', {
  notch: { anim: 'chop', ms: 2000, power: 10 },
  back: { anim: 'chop', ms: 2000, power: 10 },
  limb: { anim: 'chop', ms: 2000, power: 10 },
  buck: { anim: 'chop', ms: 2000, power: 10, choose: ['short', 'long'] },
  sawBack: { anim: 'saw', ms: 4000, power: 8 },
  wedge: { anim: 'wedge', ms: 2500, power: 6 },
  sawBuck: { anim: 'saw', ms: 4000, power: 8 },
});

/** ชั้นขนาดต้นไม้ (จากเล็กไปใหญ่) · from = Ø ซม. ขั้นต่ำของชั้น (ต่ำกว่าถัดไปคือชั้นนี้) · need = เครื่องมือ
 *  steps = ลำดับจังหวะ · fell = ทำกี่จังหวะแล้วต้นล้ม · gain[จังหวะ] = ของที่ได้ (buck ของต้นกลางแยกตาม short/long)
 *  haul = วิธีขน (ใช้ตอนทำรอบ C) · giant ตัดไม่ได้ */
export const TREE_CLASS = tuned('TREE_CLASS', [
  { id: 'sapling', name: 'ต้นอ่อน', from: 0, need: ['axe'], steps: ['notch', 'back'], fell: 2, gain: { back: { stick: 3 } }, haul: 'hand' },
  { id: 'pole', name: 'เสา', from: 8, need: ['axe'], steps: ['notch', 'back', 'limb', 'buck'], fell: 2, gain: { limb: { stick: 2 }, buck: { pole: 1 } }, haul: 'shoulder' },
  { id: 'mid', name: 'ต้นกลาง', from: 15, need: ['axe'], steps: ['notch', 'back', 'limb', 'buck'], fell: 2, choose: 'buck',
    gain: { limb: { stick: 4 }, buck: { short: { logS: 2 }, long: { logL: 1 } } }, haul: 'carry-or-drag' },
  { id: 'big', name: 'ต้นใหญ่', from: 30, need: ['axe', 'saw', 'wedge'], steps: ['notch', 'sawBack', 'wedge', 'limb', 'sawBuck'], fell: 3,
    gain: { limb: { stick: 6 }, sawBuck: { logG: 2 } }, haul: 'cart' },
  { id: 'giant', name: 'ต้นยักษ์', from: 50, need: [], steps: [], fell: 0, gain: {}, haul: null, giant: true },
]);

/** สูตรแปรรูป : tool = ต้องมี · use = ของที่หมด · out = ของที่ได้ · ms/power/anim = จังหวะ (split ใช้ทีละท่อนที่ป่า) */
export const WOOD_RECIPE = tuned('WOOD_RECIPE', {
  split: { tool: 'axe', use: { logS: 1 }, out: { firewood: 5 }, anim: 'split', ms: 2000, power: 10, at: 'forest' },
  hew: { tool: 'axe', use: { logL: 1 }, out: { beam: 1 }, anim: 'hew', ms: 6000, power: 10, at: 'forest' },
  handsaw: { tool: 'saw', use: { logS: 1 }, out: { plank: 2 }, anim: 'saw', ms: 4000, power: 8, at: 'bench' },
});

/** กติการอบนอก : โควตา ระยะห้ามตัด (หน่วยเมตร เทียบกับจุดกลางต้น) ระยะยืนตัด ผังป่าขั้นต่ำ */
export const WOOD_RULE = tuned('WOOD_RULE', {
  quota: 0.4, quotaClasses: ['pole', 'mid', 'big'],   // ตัดได้ไม่เกิน 40% ของต้นที่ตัดได้ในโซน · นับเฉพาะ 3 ชั้นนี้ (ต้นอ่อนไม่นับ)
  noCut: { trail: 2.5, stream: 3, gate: 4 },          // ห่างทาง · ลำธาร · ทางเข้าอย่างน้อยเท่านี้
  standOff: 0.85, minPoles: 18,
});

/** เวลางอก (วัน นับจากวันตัดจบ) : ตอ → กล้า เมื่อครบ sapling วัน · กล้า → ต้นเต็ม เมื่อครบ grown วัน (คืนโควตา) */
export const REGROW = tuned('REGROW', { sapling: 3, grown: 20 });

/** ข้อความเหตุที่ตัดไม่ได้ (คำพูดในใจ) */
export const WOOD_SAY = Object.freeze({
  giant: 'ใหญ่เกินกว่าจะตัดได้ ต้นนี้ยืนอยู่มานานกว่าทุกอย่างแถวนี้',
  axe: 'ต้องมีขวานก่อน', saw: 'ต้นใหญ่ขนาดนี้ต้องใช้เลื่อย', wedge: 'ต้องมีลิ่มไว้กันไม้หนีบเลื่อย',
  stump: 'ตอยังไม่โต รอให้ขึ้นใหม่ก่อน', trail: 'ใกล้ทางเกินไป เก็บต้นนี้ไว้ให้ร่มทาง',
  stream: 'ใกล้ลำธาร ตัดแล้วตลิ่งจะพัง', gate: 'ใกล้ทางเข้า ไม่ควรเปิดโล่ง',
  quota: 'ตัดแถวนี้ไปมากแล้ว เหลือไว้ให้ป่าบ้าง',
});
