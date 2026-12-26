// resinRules.js — กติกายางไม้ : ต้นสนที่มียาง ขูดด้วยมีดได้ก้อนยาง แล้วรอหลายเช้ากว่าจะมีใหม่ · ตรรกะล้วน
// g.sites[แผนที่].resin = { [ลำดับต้น]: วัน (dayOf) ที่ขูดล่าสุด }
import { add, gain } from '../bag.js';
import { KNIFE } from './configCraft.js';
import { KNIFE_TOOL } from './configKnife.js';
import { RESIN, RESIN_KIND, RESIN_RULE as R, RESIN_TEXT as T, RESIN_TRUNK } from './configTorch.js';
import { dayOf, hasTool } from './mode.js';

/** ต้นที่มียางบนแผนที่ S : ต้นสนที่แผนที่วางเป็นจุดค้น + ต้นสนของแผนที่ที่ใกล้ทางเข้าที่สุด R.most ต้น (ลำดับคงที่) → [{ x, z, r }] */
export function resinTrees(S) {
  const from = S.start ?? { x: 0, z: 0 }, far = (t) => Math.hypot(t.x - from.x, t.z - from.z);
  const pines = (S.trees ?? []).filter((t) => t.kind === 'pine').sort((a, b) => far(a) - far(b) || a.index - b.index).slice(0, R.most);
  const marked = (S.finds ?? []).filter((f) => f.item === RESIN && !f.look).map(({ x, z }) => ({ x, z, r: RESIN_TRUNK }));
  return [...marked, ...pines.map(({ x, z, r }) => ({ x, z, r }))];
}
const ready = (g, map, i) => { const last = g.sites[map]?.resin?.[i]; return last === undefined || dayOf(g) - last >= R.days; };
/** ต้นที่มียางให้ขูดตอนนี้ → [{ i, x, z, r }] */
export const resinAt = (g, S) => resinTrees(S).map((t, i) => ({ i, ...t })).filter((t) => ready(g, S.id, t.i));
export function resinOffer(g, S, i) {
  if (!ready(g, S.id, i) || !resinTrees(S)[i]) return null;
  if (!hasTool(g, KNIFE)) return { label: T.act, anim: null, ms: 0, stop: T.needKnife };
  return { label: T.act, anim: 'craft', tool: KNIFE_TOOL, ms: R.ms, min: R.min, hint: T.hint };
}
export function scrapeResin(g, S, i) {
  if (!ready(g, S.id, i) || !hasTool(g, KNIFE)) return [];
  const site = g.sites[S.id];
  site.resin = { ...site.resin, [i]: dayOf(g) }; add(g, RESIN, R.n);
  return [{ type: RESIN_KIND, i }, gain(RESIN, R.n)];
}
