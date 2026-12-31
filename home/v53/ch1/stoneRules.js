// stoneRules.js — กติกาก้อนหิน : เก็บแล้วหาย วันใหม่มีอีก · ตรรกะล้วน
// g.sites[แผนที่].stone = { [ลำดับจุด]: วันที่เก็บล่าสุด }
import { add, gain } from '../bag.js';
import { dayOf } from './mode.js';
import { STONE, STONE_ITEM, STONE_KIND, STONE_SPOTS, STONE_TEXT } from './configStone.js';

const spotsOf = (map) => STONE_SPOTS[map] ?? [];
export const hasStones = (map) => spotsOf(map).length > 0;
const isThere = (g, map, i) => (g.sites[map]?.stone?.[i] ?? 0) < dayOf(g);
/** จุดที่มีหินให้เก็บวันนี้ → [{ i, x, z }] */
export const stonesAt = (g, map) => spotsOf(map).map((p, i) => ({ i, ...p })).filter((p) => isThere(g, map, p.i));

export const stoneOffer = (g, map, i) => (isThere(g, map, i) ? { label: STONE_TEXT.pick, anim: 'gather', tool: null, ms: STONE.ms } : null);
export function pickStone(g, map, i) {
  if (!isThere(g, map, i)) return [];
  const site = g.sites[map];
  site.stone = { ...site.stone, [i]: dayOf(g) }; add(g, STONE_ITEM, STONE.n);
  return [{ type: STONE_KIND, i }, gain(STONE_ITEM, STONE.n)];
}
