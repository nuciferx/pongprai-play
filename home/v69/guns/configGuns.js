// configGuns.js — อาวุธยิงสี่ชิ้น : ค่าของแต่ละชิ้น ขั้นบรรจุ และข้อความ · แต่ละชิ้นมีระบบเล็งของตัวเอง (gunAim.js) ไม่ใช้การเล็งของหอก
// ระยะ = หน่วยเกม (1 เมตร = 0.46) · เวลา = วินาที · มุม = องศาข้างละเท่านี้ · power เทียบ hp ของสัตว์ (ตัวที่ไม่มี hp โดนแล้วล้ม)
import { tuned } from '../tune.js';

export const PISTOL = 'pistol', SHOTGUN = 'shotgun', BOW = 'bow', CROSSBOW = 'crossbow';
export const GUN_IDS = Object.freeze([PISTOL, SHOTGUN, BOW, CROSSBOW]);
/** กระสุนในกระเป๋า · ลูกธนูกับลูกดอกตกแล้วเก็บคืนได้ */
export const AMMO = Object.freeze({ [PISTOL]: 'ammo_pistol', [SHOTGUN]: 'ammo_shell', [BOW]: 'arrow', [CROSSBOW]: 'bolt' });

/**
 * cap = บรรจุได้ · range · noise = เสียงปืนได้ยินไกลเท่านี้ · slow = เดินได้กี่ส่วนตอนเล็ง · lift = ยิงโดนตัวที่ลอยสูงไม่เกิน
 * ปืนสั้น : มุมกระจาย wide → tight เมื่อยืนนิ่งครบ settle · ยิงแต่ละนัดบวก kick (ไม่เกิน hot) แล้วคลายวินาทีละ cool · walk = นิ่งได้แค่นี้ตอนเดิน
 * ลูกซอง : pellets เม็ด กระจายเต็มมุม cone · โดนกี่เม็ดบวกกัน
 * ธนู : ง้าง draw วินาที · ระยะ near → range ตามการง้าง · ค้างเกิน hold วินาที มือสั่น โตถึง tremble · min = ง้างน้อยกว่านี้ปล่อยแล้วไม่ยิง · arc = โค้งสูงต่อระยะ
 * หน้าไม้ : จุดเล็งส่าย wide → tight เมื่อยืนนิ่งครบ settle
 */
export const GUNS = tuned('GUNS', {
  pistol: { cap: 8, range: 11, power: 1, noise: 16, gap: 0.28, slow: 0.55, lift: 0.9, wide: 8, tight: 1.1, settle: 0.9, walk: 0.3, kick: 3.4, hot: 9, cool: 9 },
  shotgun: { cap: 5, range: 8, power: 0.36, noise: 22, gap: 0.62, slow: 0.45, lift: 1.6, pellets: 8, cone: 7 },
  bow: { cap: 1, range: 12, power: 1, noise: 2.2, gap: 0.2, slow: 0.5, lift: 0.7, draw: 0.95, near: 3.5, hold: 2.6, shake: 1.6, tremble: 5, min: 0.35, arc: 0.085, speed: 15 },
  crossbow: { cap: 1, range: 14, power: 2, noise: 3.6, gap: 0.2, slow: 0.35, lift: 0.7, wide: 4.6, tight: 0.35, settle: 1.5, walk: 0.25, speed: 24 },
});
/**
 * ขั้นบรรจุ : t = วินาที · sound = เสียงตอนเริ่มขั้น · end = เสียงตอนจบ · gives = ผลตอนจบ (fill เต็มเท่าที่มี · one หนึ่งนัด · cock ขึ้นสาย)
 * walk = เดินได้กี่ส่วนระหว่างขั้นนี้ (0 = ต้องยืน)
 */
const step = (id, t, o = {}) => Object.freeze({ id, t, walk: 0.7, ...o });
export const STEPS = Object.freeze({
  [PISTOL]: Object.freeze({ out: step('out', 0.32, { sound: 'gunMagOut' }), fetch: step('fetch', 0.48), in: step('in', 0.36, { end: 'gunMagIn', gives: 'fill' }), rack: step('rack', 0.34, { end: 'gunSlide' }) }),
  [SHOTGUN]: Object.freeze({ tip: step('tip', 0.3), shell: step('shell', 0.62, { end: 'gunShell', gives: 'one' }), level: step('level', 0.22), rack: step('rack', 0.5, { sound: 'gunPump' }) }),
  [BOW]: Object.freeze({ reach: step('reach', 0.42), nock: step('nock', 0.36, { end: 'bowNock', gives: 'one' }) }),
  [CROSSBOW]: Object.freeze({ foot: step('foot', 0.42, { walk: 0 }), pull: step('pull', 1.05, { walk: 0, sound: 'bowCreak', end: 'xbowLatch', gives: 'cock' }), lift: step('lift', 0.4, { walk: 0.3 }), bolt: step('bolt', 0.6, { walk: 0.4, end: 'bowNock', gives: 'one' }) }),
});
/** ยิงเสร็จต้องทำอะไรต่อเองทันที : ลูกซองชักปั๊มทุกนัด */
export const AFTER = Object.freeze({ [SHOTGUN]: 'rack' });

/** การยิง : hand = ความสูงปากกระบอกเหนือพื้น · step = ช่องตรวจแนวยิง · body = เผื่อรอบตัวสัตว์ · aimUp = เล็งสูงเหนือพื้นที่ชี้ · close = ชี้ใกล้ตัวกว่านี้ใช้ทิศที่หัน · edge = ขอบทุ่ง · dry = เว้นหลังไกเปล่า */
export const SHOT = Object.freeze({ hand: 0.58, step: 0.1, body: 0.1, aimUp: 0.2, close: 0.3, edge: 48, dry: 0.3 });
/** ลูกธนูที่ตกอยู่ในทุ่ง : keep = จำไว้ไม่เกิน · beside = ตกข้างซาก · under = อยู่ใต้ซากให้เก็บซากก่อน */
export const SHAFT_KIND = 'shaftPick';
export const SHAFT = Object.freeze({ keep: 24, beside: 0.34, under: 0.2, r: 0.15, anim: 'gather', ms: 420 });

export const GUN_TEXT = Object.freeze({
  names: Object.freeze({ [PISTOL]: 'ปืนสั้น', [SHOTGUN]: 'ลูกซอง', [BOW]: 'ธนู', [CROSSBOW]: 'หน้าไม้' }),
  none: Object.freeze({ [PISTOL]: 'กระสุนปืนสั้นหมดแล้ว', [SHOTGUN]: 'ลูกซองหมดแล้ว', [BOW]: 'ลูกธนูหมดแล้ว', [CROSSBOW]: 'ลูกดอกหมดแล้ว' }),
  mouse: Object.freeze({
    [PISTOL]: 'ขวาค้างยกปืนเล็ง ยืนนิ่งให้วงเล็ก แล้วคลิกซ้ายยิง · R บรรจุ', [SHOTGUN]: 'ขวาค้างเล็ง คลิกซ้ายยิง ใกล้ยิ่งแรง · R ใส่ทีละนัด',
    [BOW]: 'ซ้ายค้างง้างสาย ปล่อยเพื่อยิง · ง้างนานไปมือจะสั่น', [CROSSBOW]: 'ขวาค้างเล็ง รอจุดนิ่งแล้วคลิกซ้าย · R ขึ้นสาย ต้องยืนอยู่กับที่',
  }),
  touch: Object.freeze({
    [PISTOL]: 'ลากจากปุ่มเพื่อเล็ง ปล่อยเพื่อยิง · แตะปุ่มเพื่อบรรจุ', [SHOTGUN]: 'ลากจากปุ่มเพื่อเล็ง ปล่อยเพื่อยิง · แตะปุ่มเพื่อใส่ลูก',
    [BOW]: 'ลากจากปุ่มเพื่อง้าง ปล่อยเพื่อยิง · ง้างนานไปมือจะสั่น', [CROSSBOW]: 'ลากจากปุ่มเพื่อเล็ง รอจุดนิ่งแล้วปล่อย · แตะปุ่มเพื่อขึ้นสาย',
  }),
  pick: Object.freeze({ arrow: 'เก็บลูกธนูคืน', bolt: 'เก็บลูกดอกคืน' }), reload: 'บรรจุ',
});
/** ของทดสอบ (?arms=1) : ได้ครบสี่ชิ้นพร้อมกระสุน */
export const TEST_AMMO = Object.freeze({ ammo_pistol: 40, ammo_shell: 20, arrow: 12, bolt: 10 });
