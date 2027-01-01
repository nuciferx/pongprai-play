// freshRules.js — นอนก่อนเที่ยงคืนแล้วตื่นมาสดชื่น : วันถัดไปเดินและทำงานเปลืองแรงน้อยลง · เป็นรางวัล ไม่มีโทษเมื่อนอนดึก · ไม่รู้จักภาพ
// g.vit.fresh = { from, until: นาทีสัมบูรณ์, ease: ส่วนของแรงที่ประหยัด } · ไม่มี = ปกติ
import { FRESH } from './configSleep.js';
import { clockOf } from './bodyRules.js';

/** เข้านอนตอนนี้ยังทันก่อนเที่ยงคืนไหม (หลังเที่ยงคืน min เริ่มนับใหม่จาก 0) */
export const inTime = (g) => g.min >= FRESH.after;
/** ประหยัดแรงได้กี่ส่วน : ที่นอนดีหรือมีไฟได้เต็ม */
export const easeOf = (kind, fire) => FRESH.ease * Math.min(1, FRESH.bed[kind] + FRESH.fire * fire);
/** ตื่นจากการนอนยาว : early = เข้านอนก่อนเที่ยงคืน · สะดุ้งตื่นเพราะหนาว = ไม่ได้พักเต็ม */
export function wakeFresh(g, { kind, fire, early, startled }) {
  delete g.vit.fresh;
  if (early && !startled) g.vit.fresh = { from: clockOf(g), until: clockOf(g) + FRESH.hours * 60, ease: easeOf(kind, fire) };
}
export const isFresh = (g) => !!g.vit.fresh && clockOf(g) < g.vit.fresh.until;
/** ตัวคูณแรงที่ใช้ : 1 = ปกติ */
export const effortOf = (g) => (isFresh(g) ? 1 - g.vit.fresh.ease : 1);
/** เพิ่งลืมตา (ไว้ให้ตัวเราบิดตัว) */
export const justFresh = (g) => isFresh(g) && clockOf(g) - g.vit.fresh.from < FRESH.stretchMin;
