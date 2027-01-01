// bushRules.js — กติกาพุ่มไม้ : ตัดด้วยมีดหรือหักด้วยมือเปล่า ได้ไม้ท่อนเล็ก เหลือตอ แล้วค่อย ๆ แตกกิ่งใหม่ทุกเช้า · ตรรกะล้วน
// g.sites[แผนที่].bush = { [ลำดับจุด]: วันที่ตัด }
import { bladeWork, useBlade } from './mendRules.js';
import { add, gain } from '../bag.js';
import { BUSH, BUSH_KIND, BUSH_SPOTS, BUSH_TEXT as T, BUSH_VIEW, BUSH_WORK, TWIG } from './configBush.js';
import { KNIFE } from './configCraft.js';
import { KNIFE_TOOL } from './configKnife.js';
import { MACHETE, MACHETE_TOOL } from './configMow.js';
import { dayOf, hasTool } from './mode.js';

export const bushSpots = (map) => BUSH_SPOTS[map] ?? [];
/** โตแค่ไหน 0 = เพิ่งตัด … 1 = โตเต็ม ตัดได้ */
export function bushGrown(g, map, i) {
  const day = g.sites[map]?.bush?.[i];
  return day === undefined ? 1 : Math.min(1, Math.max(0, (dayOf(g) - day) / BUSH.days));
}
/** พุ่มที่ตัดได้วันนี้ → [{ i, x, z }] */
export const bushesAt = (g, map) => bushSpots(map).map((p, i) => ({ i, ...p })).filter(({ i }) => bushGrown(g, map, i) >= 1);
/** ทางที่เร็วที่สุดจากของที่มี : มีดยาว มีดหยาบ มือเปล่า */
function wayOf(g) {
  if (hasTool(g, MACHETE)) return { label: T.act, ...bladeWork(g, MACHETE, BUSH_WORK.machete), tool: MACHETE_TOOL };
  if (hasTool(g, KNIFE)) return { label: T.act, ...bladeWork(g, KNIFE, BUSH_WORK.knife), tool: KNIFE_TOOL };
  return { label: T.bare, ...BUSH_WORK.hand, tool: null, fist: BUSH_VIEW.fist };
}

export function bushOffer(g, map, i) {
  return bushGrown(g, map, i) < 1 ? null : { ...wayOf(g), ring: false, once: true, halt: T.stop };
}
export function cutBush(g, map, i) {
  if (!bushSpots(map)[i] || bushGrown(g, map, i) < 1) return [];
  const site = g.sites[map], n = wayOf(g).tool ? BUSH.n : BUSH.bare;
  useBlade(g, hasTool(g, MACHETE) ? MACHETE : KNIFE);
  site.bush = { ...site.bush, [i]: dayOf(g) }; add(g, TWIG, n);
  return [{ type: BUSH_KIND, i }, gain(TWIG, n)];
}
