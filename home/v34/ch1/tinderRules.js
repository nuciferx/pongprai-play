// tinderRules.js — กติกากิ่งไม้และหญ้าแห้งริมทาง : เก็บแล้วหาย วันใหม่มีอีก · ตรรกะล้วน
// g.sites[แผนที่].tinder = { [ลำดับจุด]: วันที่เก็บล่าสุด }
import { add, gain } from '../bag.js';
import { TINDER, TINDER_KIND, TINDER_SPOTS, TINDER_TEXT } from './configTinder.js';
import { dayOf } from './mode.js';

const spotsOf = (map) => TINDER_SPOTS[map] ?? [];
export const hasTinder = (map) => spotsOf(map).length > 0;
const isThere = (g, map, i) => (g.sites[map]?.tinder?.[i] ?? 0) < dayOf(g);
/** จุดที่มีให้เก็บวันนี้ → [{ i, item, x, z }] */
export const tinderAt = (g, map) => spotsOf(map).map((p, i) => ({ i, ...p })).filter((p) => isThere(g, map, p.i));
export const tinderOffer = (g, map, i) => (isThere(g, map, i) ? { label: TINDER_TEXT[spotsOf(map)[i].item], anim: 'gather', tool: null, ms: TINDER.ms } : null);
export function pickTinder(g, map, i) {
  if (!isThere(g, map, i)) return [];
  const site = g.sites[map], { item } = spotsOf(map)[i], n = TINDER[item];
  site.tinder = { ...site.tinder, [i]: dayOf(g) }; add(g, item, n);
  return [{ type: TINDER_KIND, i }, gain(item, n)];
}
