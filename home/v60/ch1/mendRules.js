// g.mend เก็บจำนวนครั้งหรือนาทีสะสมแยกชิ้น ช่องว่างคือสภาพเต็ม
import { CLOTHES, CLOTHES_IDS } from '../configClothes.js';
import { KNIFE, RECIPES } from './configCraft.js';
import { MEND as M, MEND_GROUP, MEND_TEXT as T, STRAP } from './configMend.js';
import { MACHETE } from './configMow.js';
import { hasTool, isChapter } from './mode.js';

const uses = { [KNIFE]: M.knifeUses, [MACHETE]: M.macheteUses };
const limit = (id) => uses[id] ?? M.minutes[id];
const spent = (g, id) => isChapter(g) ? g.mend?.[id] ?? 0 : 0;
const worn = (g, id) => spent(g, id) >= limit(id);
export const strapsWorn = (g) => worn(g, STRAP);
export const insulation = (g, id) => worn(g, id) ? M.warmth : 1;

function wear(g, id, amount) {
  if (!isChapter(g) || worn(g, id)) return;
  (g.mend ??= {})[id] = Math.min(limit(id), spent(g, id) + amount);
}
export function useBlade(g, id) {
  if (uses[id] && hasTool(g, id)) wear(g, id, 1);
}
export function bladeWork(g, id, work) {
  const factor = 1 + (M.slow - 1) * spent(g, id) / uses[id];
  if (factor === 1) return work;
  const ms = Math.round(work.ms * factor);
  return work.min == null ? { ...work, ms } : { ...work, ms, min: work.min * factor };
}

// ตัดช่วงเวลาเมื่อเสื้อผ้าขาด ให้อัตราหนาวเท่ากันทั้งเดินทีละเฟรมและข้ามเวลา
export function wearStep(g, clothes, min) {
  let step = min;
  for (const id of clothes) if (!worn(g, id)) step = Math.min(step, limit(id) - spent(g, id));
  for (const id of clothes) wear(g, id, step);
  if (!g.gearOff?.[STRAP]) wear(g, STRAP, step);
  return step;
}

function repair(id, name, text, icon, materials) {
  const action = text.action + name;
  return { id: MEND_GROUP + '-' + id, group: MEND_GROUP, name, icon, why: text.why, action, done: T.done(action),
    bad: text.bad, out: { mend: id }, anim: 'craft', ms: M.ms, min: M.min, ...materials };
}
export const repairs = Object.freeze([
  ...Object.keys(uses).map((id) => repair(id, RECIPES[id].name, T.edge, RECIPES[id].icon, { need: { bag: { stone: M.stone } } })),
  ...CLOTHES_IDS.map((id) => repair(id, CLOTHES[id].name, T.clothes, 'cloth', { use: { cloth: M.cloth } })),
  repair(STRAP, T.strap.name, T.strap, 'rope', { use: { rope: M.rope } }),
]);
export function needsRepair(g, id) {
  if (!isChapter(g) || spent(g, id) < M.notice * limit(id)) return false;
  if (uses[id]) return hasTool(g, id);
  return id === STRAP || !CLOTHES[id].found || !!g.wear?.[id];
}
export const repairTag = (g, r) => worn(g, r.out.mend) ? r.bad : T.worn;
export function restore(g, id) {
  delete g.mend[id];
}
