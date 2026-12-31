// configPole.js — ไม้หนุ่มลำตรง : ตัดด้วยมีดเอามาทำด้ามหอก · จุด จำนวน เวลา ข้อความ และภาพ · กติกาอยู่ใน poleRules.js · เพิ่มจุด = ต่อท้ายรายการ (ลำดับคือช่องที่จำในเซฟ)
import { tuned } from '../tune.js';
import { VALLEY_POLES } from './configValleySpots.js';

/** SPEAR_ID = รหัสหอกใน g.tools และ WEAPONS */
export const POLE = 'pole', POLE_KIND = 'poleCut', SPEAR_ID = 'spear';
const at = (x, z) => Object.freeze({ x, z });
export const POLE_SPOTS = Object.freeze({
  valley: VALLEY_POLES,
  hunting: Object.freeze([at(-31.5, -2.9), at(-17.2, -3.3), at(-10.5, 2.9), at(-1.5, 6.5), at(12.4, -3.4), at(12.5, 3.6)]),
  gate: Object.freeze([at(-13.6, 6.6), at(-4.6, -9.4)]),
});
/** n = ได้กี่ลำ · days = กี่เช้าถึงมีลำใหม่ · r = ระยะแตะ · clear = เว้นหญ้ารอบโคน */
export const POLE_RULE = tuned('POLE', { n: 1, days: 8, r: 0.3, clear: 0.4 });
/** ตัดซ้ำ cuts ครั้งในเวลา ms */
export const POLE_WORK = tuned('POLE_WORK', { machete: { ms: 2700, min: 6, cuts: 3 }, knife: { ms: 4600, min: 12, cuts: 5 } });
export const POLE_TEXT = Object.freeze({ act: 'ตัดไม้หนุ่ม', needKnife: 'ต้องมีมีดถึงจะตัดลำไม้ได้', hint: 'ลำตรงพอทำด้ามหอก', stop: 'หยุดมือแล้ว ไม้ต้นนั้นยังอยู่' });

/** ภาพ (หน่วยเกม) : file = เบิร์ชเล็กจาก TreeGen · tall = สูง [ต่ำสุด สูงสุด] · thick = ลำต้นเทียบสัดส่วนเดิม · trunk = รัศมีลำต้นเทียบความสูง · crown = ใบเริ่มที่สัดส่วนความสูงนี้ (ล่างลงมาเป็นลำโล่ง) · light = เร่งสีใบให้พ้นเงาหญ้า · fall = ล้ม (วินาที) · fly = ลำไม้ลอยเข้าเป้ · stub = ตอ { r โคน, h } · near = ระยะที่ขยับภาพ */
export const POLE_VIEW = Object.freeze({
  file: '../treegen/tg_birch_s_mid.glb', tall: Object.freeze([1.75, 2.1]), thick: 0.6, crown: 0.38, trunk: 0.035, light: 2.1, sway: 0.03, shake: 0.12, hz: 24, fade: 5, fall: 0.75, rest: 0.45, fly: 0.5, up: 0.25, bag: 0.5,
  stub: Object.freeze({ r: 0.02, h: 0.07, bark: '#B9B2A2', cut: '#E3CB98' }), pole: Object.freeze({ long: 0.78, r: 0.009, bark: '#A79C88' }), hit: 'cut', drop: 'crack', leaves: Object.freeze({ color: '#7E9A4A', n: 10, size: 0.3 }), near: 18,
});
