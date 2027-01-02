// poleRules.js — กติกาไม้หนุ่ม : มีมีดจึงตัดได้ ได้ลำไม้ยาว เหลือตอ แล้วหลายเช้าจึงมีลำใหม่ · ตรรกะล้วน
// g.sites[แผนที่].poles = { [ลำดับจุด]: วันที่ตัด }
import { bladeWork, useBlade } from './mendRules.js';
import { add, gain } from '../bag.js';
import { KNIFE } from './configCraft.js';
import { KNIFE_TOOL } from './configKnife.js';
import { MACHETE, MACHETE_TOOL } from './configMow.js';
import { POLE, POLE_KIND, POLE_RULE as R, POLE_SPOTS, POLE_TEXT as T, POLE_WORK } from './configPole.js';
import { dayOf, hasTool } from './mode.js';

export const poleSpots = (map) => POLE_SPOTS[map] ?? [];
/** โตแค่ไหน 0 = เพิ่งตัด … 1 = ตัดได้ */
export function poleGrown(g, map, i) {
  const day = g.sites[map]?.poles?.[i];
  return day === undefined ? 1 : Math.min(1, Math.max(0, (dayOf(g) - day) / R.days));
}
export const polesAt = (g, map) => poleSpots(map).map((p, i) => ({ i, ...p })).filter(({ i }) => poleGrown(g, map, i) >= 1);
const canCut = (g) => hasTool(g, MACHETE) || hasTool(g, KNIFE);

export function poleOffer(g, map, i) {
  if (!poleSpots(map)[i] || poleGrown(g, map, i) < 1) return null;
  if (!canCut(g)) return { label: T.act, anim: null, ms: 0, stop: T.needKnife };
  const long = hasTool(g, MACHETE);
  return { label: T.act, ...bladeWork(g, long ? MACHETE : KNIFE, long ? POLE_WORK.machete : POLE_WORK.knife), anim: long ? 'reap' : 'transplant', tool: long ? MACHETE_TOOL : KNIFE_TOOL, hint: T.hint, ring: false, once: true, halt: T.stop };
}
export function cutPole(g, map, i) {
  if (!poleSpots(map)[i] || poleGrown(g, map, i) < 1 || !canCut(g)) return [];
  const site = g.sites[map];
  useBlade(g, hasTool(g, MACHETE) ? MACHETE : KNIFE);
  site.poles = { ...site.poles, [i]: dayOf(g) }; add(g, POLE, R.n);
  return [{ type: POLE_KIND, i }, gain(POLE, R.n)];
}
