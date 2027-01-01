// migrate.js — ย้ายรุ่นเซฟทีละขั้น และซ่อมรายการที่ยาวไม่ตรงผัง · ตรรกะล้วน ไม่รู้จักที่เก็บ
import { SAVE_FAIL, SAVE_VERSION } from './configSave.js';
import { isChapter } from './mode.js';
import { classicState } from './state.js';

/** STEPS[n] ย้ายจากรุ่น n ไป n + 1 (แก้ g ในที่) · เพิ่มรุ่น = เพิ่มหนึ่งขั้น + เลื่อน SAVE_VERSION */
const STEPS = Object.freeze({
  2: (g) => Object.assign(g, classicState(g)),
});
const OLDEST = Math.min(...Object.keys(STEPS).map(Number));

/** รุ่นที่ย้ายไม่ได้ → เหตุ (SAVE_FAIL) · ย้ายได้ = null */
export function versionFail(v) {
  if (!Number.isInteger(v) || v < OLDEST) return SAVE_FAIL.broken;
  return v > SAVE_VERSION ? SAVE_FAIL.newer : null;
}
export function migrate(g) {
  while (g.v < SAVE_VERSION) { STEPS[g.v](g); g.v += 1; }
  if (isChapter(g)) g.mend ??= {};
  return g;
}
/** ปรับรายการให้ยาวเท่าผัง n จุด : จุดที่มีค่าอยู่แล้วคงเดิม จุดใหม่หรือค่าเสีย = blank */
export const fitList = (list, n, blank) => Array.from({ length: n }, (_, i) => (Number.isFinite(list?.[i]) ? list[i] : blank));
