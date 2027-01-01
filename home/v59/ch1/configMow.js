// configMow.js — มีดยาว : ฟันหญ้าสูงในทุ่ง ชิ้นบนตัว และข้อความ · กติกาอยู่ใน mowRules.js
import { PACK_SEAT } from '../configPackFit.js';
import { tuned } from '../tune.js';

export const MACHETE = 'machete';
/** ชิ้นใน g.gearOff เมื่อถอดไว้ · ชื่อใน offer.tool = มีดยาวอยู่ในมือตลอดท่า · ช่องที่ 6 ของมือในทุ่ง */
export const MACHETE_GEAR = 'back_machete', MACHETE_TOOL = 'tool_machete';
export const MACHETE_HAND = Object.freeze({ label: 'มีดยาว' });
/** reach = หาหญ้าสูงรอบตัวไกลเท่านี้ · ahead radius = วงที่ฟันโดน (หน้าตัวเรา) · per = กี่ช่องหญ้าได้หญ้าแห้งหนึ่งกำ (อย่างน้อย 1 ไม่เกิน most)
 *  days = กี่วันขึ้นใหม่ · ms = เวลาจริงต่อครั้ง · stub = ความสูงตอ (หน่วยเกม) · แรงที่ใช้ = ท่า reap ใน WORK_COST */
export const MOW = tuned('MOW', { reach: 1.2, ahead: 0.5, radius: 0.8, per: 3, most: 3, days: 3, ms: 850, stub: 0.15 });
export const MOW_KIND = 'mowGrass';
export const MOW_TEXT = Object.freeze({ act: 'ฟันหญ้า', hint: 'เสียงดัง สัตว์ใกล้ ๆ จะหนี', first: 'ถือมีดยาวอยู่ เดินเข้าหญ้าสูงแล้วฟันได้เลย' });
export const MACHETE_VIEW = Object.freeze({
  held: 'machete', edge: -Math.PI / 2,
  file: './models/machete.glb', root: 'machete', sheath: 'machete_sheath', name: 'มีดยาว', warn: 'โหลดมีดยาวไม่ได้ เล่นต่อโดยไม่เห็นมีด',
  bone: PACK_SEAT, at: Object.freeze([0.02, 0.63, -0.193]), turn: Object.freeze([Math.PI, 0, 0.75]),
  byPack: Object.freeze({ recon: Object.freeze({ at: Object.freeze([0.0735, 0.713, -0.094]), turn: Object.freeze([Math.PI, Math.PI / 2, 0]) }), sling: Object.freeze({ at: Object.freeze([-0.06, 0.65, -0.082]), turn: Object.freeze([Math.PI, 0, -0.2]) }) }),   // สะพายใบอื่น : ที่เหน็บเปลี่ยนตาม
  leaf: '#B9C46A', leaves: 9,
});
