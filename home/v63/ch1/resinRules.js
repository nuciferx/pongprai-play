// resinRules.js — กติกายางไม้ : ต้นไม้ทุกต้นมียาง ขูดด้วยมีดได้ก้อนยาง แล้วรอหลายเช้ากว่าจะมีใหม่ · ตรรกะล้วน
// g.sites[แผนที่].resin = { [ลำดับต้น]: วัน (dayOf) ที่ขูดล่าสุด }
import { bladeWork, useBlade } from './mendRules.js';
import { add, gain } from '../bag.js';
import { KNIFE } from './configCraft.js';
import { KNIFE_TOOL } from './configKnife.js';
import { RESIN, RESIN_KIND, RESIN_RULE as R, RESIN_TEXT as T, RESIN_TRUNK } from './configTorch.js';
import { dayOf, hasTool } from './mode.js';

const cache = new WeakMap(), same = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) < 0.01;
/** ต้นไม้ทุกต้นบนแผนที่ S มียาง : ต้นที่เป็นจุดค้น + ต้นสนใกล้ทางเข้าก่อน แล้วต้นอื่น → [{ x, z, r }] · ลำดับคือช่องที่จำในเซฟ ห้ามสลับ */
export function resinTrees(S) {
  if (cache.has(S)) return cache.get(S);
  const from = S.start ?? { x: 0, z: 0 }, far = (t) => Math.hypot(t.x - from.x, t.z - from.z), leafy = (t) => (t.kind === 'broad' ? 1 : 0);
  const marked = (S.finds ?? []).filter((f) => f.item === RESIN && !f.look), rest = (S.trees ?? []).filter((t) => !marked.some((f) => same(f, t)));
  rest.sort((a, b) => leafy(a) - leafy(b) || far(a) - far(b) || (a.index ?? 0) - (b.index ?? 0));
  const all = [...marked, ...rest].map((t) => ({ x: t.x, z: t.z, r: t.item ? RESIN_TRUNK : t.r ?? RESIN_TRUNK }));
  cache.set(S, all);
  return all;
}
const ready = (g, map, i) => { const last = g.sites[map]?.resin?.[i]; return last === undefined || dayOf(g) - last >= R.days; };
/** ต้นที่มียางให้ขูดตอนนี้ → [{ i, x, z, r }] */
export const resinAt = (g, S) => resinTrees(S).map((t, i) => ({ i, ...t })).filter((t) => ready(g, S.id, t.i));
export function resinOffer(g, S, i) {
  if (!ready(g, S.id, i) || !resinTrees(S)[i]) return null;
  if (!hasTool(g, KNIFE)) return { label: T.act, anim: null, ms: 0, stop: T.needKnife };
  return bladeWork(g, KNIFE, { label: T.act, anim: 'craft', tool: KNIFE_TOOL, ms: R.ms, min: R.min, hint: T.hint });
}
export function scrapeResin(g, S, i) {
  if (!ready(g, S.id, i) || !hasTool(g, KNIFE)) return [];
  const site = g.sites[S.id];
  useBlade(g, KNIFE);
  site.resin = { ...site.resin, [i]: dayOf(g) }; add(g, RESIN, R.n);
  return [{ type: RESIN_KIND, i }, gain(RESIN, R.n)];
}
