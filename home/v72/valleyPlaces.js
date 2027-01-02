// valleyPlaces.js — ผังสถานที่ร้างและจุดเด่น : ท่าวาง วงกันชน ที่หญ้าไม่ขึ้น และทางไม้ในอ่าง · ตรรกะล้วน หน่วยเกม (ภาพอยู่ใน valleyPlacesView.js)
import { PIER as P, PLACES } from './configPlaces.js';
import { PLACE_SOLIDS } from './configPlaceSolids.js';
import { UNIT } from './configValley.js';
import { LAKES, MINES, RIVER, STREAMS, WILD, landY, lineIndex, within } from './valleyLand.js';
import { MINE_SOLIDS } from './wild/configMineSolids.js';
import { minePieces } from './wild/minePlan.js';

const wetAt = lineIndex([{ points: RIVER }, ...STREAMS.map((points) => ({ points }))], 6, 6);
const surface = (x, z) => LAKES.find((l) => within(l.pts, x, z))?.y ?? wetAt(x, z)?.y ?? landY(x, z);
const turned = (o, [x, z]) => ({ x: o.x + (x * Math.cos(o.yaw) + z * Math.sin(o.yaw)) * UNIT, z: o.z + (z * Math.cos(o.yaw) - x * Math.sin(o.yaw)) * UNIT });
const rings = (o) => PLACE_SOLIDS[o.node] ?? MINE_SOLIDS[o.node] ?? [];

function baseOf(o) {
  if (o.y !== undefined) return o.y * UNIT;
  if (o.wet) return surface(o.x, o.z) + (o.dip ?? 0) * UNIT;
  if (o.low) return Math.min(landY(o.x, o.z), ...rings(o).map((c) => { const p = turned(o, c); return landY(p.x, p.z); }));
  return landY(o.x, o.z) + (o.dip ?? 0) * UNIT;
}
/** เอียงตามพื้นที่สองปลาย (หมุนรอบแกน z ของชิ้น) → { y, roll } */
function laid(o) {
  const a = turned(o, [-o.run, 0]), b = turned(o, [o.run, 0]), ya = landY(a.x, a.z), yb = landY(b.x, b.z);
  return { y: (ya + yb) / 2, roll: Math.atan2(yb - ya, 2 * o.run * UNIT) };
}
/** ทุกชิ้นพร้อมท่าวาง [{ id, node, x, y, z, yaw, roll }] */
export const SITES = (WILD ? minePieces(MINES) : PLACES).map((o) => { const s = { ...o, x: o.x * UNIT, z: o.z * UNIT }; return { ...s, roll: 0, ...(o.run ? laid(s) : { y: baseOf(s) }) }; });
export const PLACE_RINGS = SITES.filter((o) => !o.wet).flatMap((o) => rings(o).map((c) => ({ ...turned(o, c), r: c[2] * UNIT, of: o.id })));
/** พื้นในอาคาร : หญ้าไม่ขึ้น */
export const PLACE_BARE = SITES.flatMap((o) => (o.bare ?? []).map((c) => ({ ...turned(o, c), r: c[2] * UNIT })));
/** ลานที่ไม่มีต้นไม้ : gap = รัศมี */
export const PLACE_CLEAR = SITES.filter((o) => o.clear).map((o) => ({ x: o.x, z: o.z, r: 0, gap: o.clear * UNIT }));

/* ---------- ทางไม้ ---------- */
const LAKE = WILD ? 0 : LAKES[0].y, x0 = P.from * UNIT, step = P.long * UNIT, x1 = x0 + step * P.count, z0 = P.z * UNIT, top = LAKE + P.deck * UNIT, low = Math.max(LAKE + P.shore * UNIT, landY(x0, z0));
export const onPier = (x, z) => !WILD && x >= x0 && x <= x1 && Math.abs(z - z0) <= P.half * UNIT;
/** ผิวไม้ : ท่อนแรกลาดขึ้นจากฝั่ง */
export const pierY = (x) => low + (top - low) * Math.min(1, (x - x0) / step);
if (!WILD) SITES.push(...Array.from({ length: P.count }, (_, i) => {
  const x = x0 + (i + 0.5) * step, rise = i ? 0 : top - low;
  return { id: `pier${i}`, node: P.node, x, z: z0, yaw: 0, y: pierY(x) - P.deck * UNIT, roll: Math.atan2(rise, step), wet: true };
}));
