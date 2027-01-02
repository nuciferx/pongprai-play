// configGunMoves.js — ท่าสำเร็จ (gunMoves.json) ใช้ตอนไหน : ท่าเล็ง ท่าหลังยิง และช่วงของคลิปในแต่ละขั้นบรรจุ
import { BOW, CROSSBOW, PISTOL, SHOTGUN } from './configGuns.js';

const LONG = Object.freeze({ aim: 'pistolAim', shot: null });
/**
 * aim = คลิปตอนเล็ง · draw = [คลิป, จาก, ถึง] เดินตามการง้าง · shot = [คลิป, วินาที] เล่นต่อจากนัดที่ยิง
 * hold = มือที่คลิปพาอาวุธไป (null = ใช้ตำแหน่งใน POSE ประทับบ่า) · steps = ขั้นบรรจุ → [คลิป, จาก, ถึง] วินาทีในคลิป · hand = ขั้นที่อาวุธเอียงตามมือในคลิป
 */
export const MOVES = Object.freeze({
  [PISTOL]: Object.freeze({ aim: 'pistolAim', shot: ['pistolShoot', 0.6], hold: 'r', steps: { out: ['pistolReload', 0.08, 0.32], fetch: ['pistolReload', 0.32, 0.72], in: ['pistolReload', 0.72, 1.05], rack: ['pistolReload', 1.05, 1.4] } }),
  [SHOTGUN]: Object.freeze({ ...LONG, hold: null, steps: { tip: ['longReload', 0, 0.2], shell: ['longReload', 0.2, 0.5], level: ['longReload', 0.5, 0.8] } }),
  [BOW]: Object.freeze({ aim: null, draw: ['bowDraw', 0.35, 1.15], shot: ['bowRelease', 0.32], hold: 'l', steps: { reach: ['bowDraw', 0, 0.12], nock: ['bowDraw', 0.12, 0.35] } }),
  [CROSSBOW]: Object.freeze({ ...LONG, hold: null, steps: { lift: ['longReload', 0.2, 0.5], bolt: ['longReload', 0.5, 0.75] } }),
});
/** ท่ายืนตอนเล็งและบรรจุ (ขาและสะโพก) : เท้าซ้ายนำ ใช้ตอนยืนนิ่ง เดินหรือย่ออยู่ใช้ขาของท่านั้น */
export const STANCE = 'pistolAim';
/** in = วินาทีเข้า/ออกท่า · smooth = ความไวตามคลิป · still = เดินช้ากว่านี้ถือว่ายืน */
export const MOVE_FEEL = Object.freeze({ in: 0.22, smooth: 16, still: 0.08 });
/** ท่อนที่คลิปคุม */
export const LOWER = Object.freeze(['Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot']);
