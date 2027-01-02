// valleyWoods.js — ผังป่าของแผนที่ใหญ่ : ตรงไหนทึบ ตรงไหนโล่ง ต้นอะไร · ตรรกะล้วน (ภาพอยู่ใน valleyTrees.js)
import { makeRng } from 'quad/grid.js';
import { ramp, soft } from 'quad/relief.js';
import { UNIT, VALLEY_TREES as T } from './configValley.js';
import { GRID, SHIFT, WILD, ZONES, landY, tilt } from './valleyLand.js';
import { WILD_OPEN } from './wild/configWild.js';
import { treeFits } from './valleyRelics.js';
import { plantMore } from './valleyPlant.js';
import { built, laneAt, onDam, waterAt, waterY } from './valleyPlan.js';

const metre = (z) => ({ ...z, x: z.x * UNIT, z: z.z * UNIT, r: z.r * UNIT, soft: (z.soft ?? 25) * UNIT });
const clear = ({ id, x, z }) => ({ x, z, r: WILD_OPEN[id][0] * UNIT, soft: WILD_OPEN[id][1] * UNIT, d: 0 });
const OPEN = WILD ? ZONES.map(clear) : T.open.map(metre), DENSE = WILD ? [] : T.dense.map(metre), [bx0, bz0, bx1, bz1] = T.town.map((v) => v * UNIT);
const inTown = (x, z) => (WILD ? 0 : ramp(T.townSoft, 0, Math.hypot(Math.max(0, bx0 - x, x - bx1), Math.max(0, bz0 - z, z - bz1))));

/** ความทึบของป่า 0–1 (ยังไม่หักทาง น้ำ อาคาร) */
export function cover(x, z) {
  const y = landY(x, z), hill = ramp(...T.hillFrom, y), n = soft(x * 0.035, z * 0.035, 41 + SHIFT) * 0.7 + soft(x * 0.11, z * 0.11, 43 + SHIFT) * 0.3;
  let d = T.hill * hill * ramp(0.3, 0.5, n) + T.grove * (1 - hill) * ramp(0.54, 0.66, n);
  for (const o of DENSE) d = Math.max(d, o.d * ramp(o.r + o.soft, o.r, Math.hypot(x - o.x, z - o.z) + (n - 0.5) * o.soft));
  for (const o of OPEN) d = Math.min(d, 1 - (1 - o.d) * ramp(o.r + o.soft, o.r, Math.hypot(x - o.x, z - o.z) + (n - 0.5) * o.soft));
  return d * (1 - inTown(x, z));
}
/** จุดนี้ปลูกได้ไหม */
function free(x, z) {
  const way = laneAt(x, z), w = waterAt(x, z), [gx, gz] = tilt(x, z);
  return !(way && way.edge < T.keep) && !(w && w.edge < T.bank) && Math.hypot(gx, gz) < T.steep && !built(x, z) && !onDam(x, z) && waterY(x, z) < landY(x, z) + 0.05;
}
/** ชนิดของต้น : ที่สูงเป็นสน ที่ต่ำเป็นโอ๊กกับเบิร์ช ริมน้ำเป็นเบิร์ช · ชายป่าเป็นต้นเล็ก */
function kindOf(x, z, d, rng) {
  const y = landY(x, z), pine = DENSE.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + o.soft) || rng() < ramp(...T.pineFrom, y), wet = waterAt(x, z), k = rng();
  const set = pine ? T.mix.pine : wet ? T.mix.wet : T.mix.broad, small = d < 0.3 ? 0.25 : 0;
  let left = Math.max(0, k - small * 0.5);
  for (const [id, share] of set) { if ((left -= share) < 0) return id; }
  return set.at(-1)[0];
}
/** เขตโล่งที่ตั้งใจเว้นไว้ (ทุ่งล่าสัตว์ ลานหน้าที่ต่าง ๆ) และในเมือง */
const kept = (x, z) => inTown(x, z) > 0 || OPEN.some((o) => Math.hypot(x - o.x, z - o.z) < o.r);
/** ต้นไม้ทั้งแผนที่ → [{ x, y, z, id, h, yaw, shade, r }] · seed เดิม = ป่าเดิมทุกครั้ง */
export function growWoods() {
  const rng = makeRng(T.seed + SHIFT), out = [], x1 = GRID.x0 + (GRID.nx - 1) * GRID.step, z1 = GRID.z0 + (GRID.nz - 1) * GRID.step;
  for (let gz = GRID.z0 + 1; gz < z1 - 1; gz += T.gap) for (let gx = GRID.x0 + 1; gx < x1 - 1; gx += T.gap) {
    const x = gx + rng() * T.gap * 0.86, z = gz + rng() * T.gap * 0.86, luck = rng(), d = cover(x, z);
    if (luck >= d || !free(x, z)) continue;
    const id = kindOf(x, z, d, rng), size = T.size[0] + (T.size[1] - T.size[0]) * rng();
    out.push({ x, y: landY(x, z), z, id, h: T.kinds[id].h * UNIT * size, yaw: rng() * Math.PI * 2, shade: 0.86 + rng() * 0.28, r: T.kinds[id].r });
  }
  const old = out.filter(treeFits);   // กรองทีหลัง ลำดับสุ่มเดิมไม่ขยับ ป่าที่เหลือเหมือนเดิมทุกต้น
  return [...old, ...plantMore(old, { cover, free, open: kept }).filter(treeFits)];
}
