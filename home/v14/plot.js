// plot.js — ผังที่ดินผืนแรกบนตารางช่องบิดกรอบจัตุรัส : ความสูง บ่อน้ำ ทาง แปลง หญ้ารก หิน ตอไม้ · ไม่รู้จักภาพ ไม่รู้จักกติกา
import { centerOf, makeGrid, makeRng } from 'quad/grid.js';
import { ramp, soft } from 'quad/relief.js';
import { LAND, PATH, PLACE, TREES } from './config.js';
import { bedLayout } from './beds.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const xz = ([x, z]) => ({ x, z });
/** ระยะจากจุดถึงเส้นหัก */
export function toLine(p, line) {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const a = xz(line[i - 1]), b = xz(line[i]), dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t));
  }
  return best;
}
/** ความสูงพื้น : ราบในที่ดิน มีคลื่นเบา ๆ บ่อน้ำยุบลง นอกรั้วค่อย ๆ สูงขึ้นเป็นเนิน */
export function height(x, z) {
  const P = PLACE.pond, rim = P.r * (0.86 + 0.28 * soft(x * 0.4 + 9, z * 0.4, 3)), pond = ramp(rim, rim - 1.7, Math.hypot(x - P.x, z - P.z));
  const out = ramp(LAND.plot + 0.8, LAND.half + 1, Math.max(Math.abs(x), Math.abs(z))), road = ramp(1.2, 3.2, toLine({ x, z }, PATH));
  return -0.95 * pond + out * road * (0.5 + 2.1 * soft(x * 0.22, z * 0.22, 5)) + 0.07 * (soft(x * 0.5, z * 0.5, 1) - 0.5);
}
export const isWet = (x, z) => height(x, z) < LAND.waterY + 0.02;

const inRect = (p, r, pad = 0) => Math.abs(p.x - r.x) < r.w / 2 + pad && Math.abs(p.z - r.z) < r.d / 2 + pad;
const BED_GAP = 0.9;   // หญ้ารกไม่ขึ้นใกล้แปลงเกินเท่านี้ (กอหญ้ากระจายในช่องกว้างราว 1.4)
const near = (p, q, r) => dist(p, q) < r;
/** ที่ว่างจริงในรั้ว : ไม่ทับสิ่งปลูกสร้าง น้ำ ทาง หรือแปลง */
function isFree(p, pad = 0) {
  const inside = Math.max(Math.abs(p.x), Math.abs(p.z)) < LAND.plot - 0.6;
  return inside && height(p.x, p.z) > -0.12 && !inRect(p, PLACE.house, 0.35 + pad) && !inRect(p, { ...PLACE.shed, w: PLACE.shed.d, d: PLACE.shed.w }, 0.35 + pad)
    && !near(p, PLACE.pump, 0.9 + pad) && !near(p, PLACE.car, 1.1 + pad) && !near(p, PLACE.fire, 1 + pad) && !TREES.some((t) => near(p, xz(t), 0.5 + pad));
}
/** กระจายของ n ชิ้นห่างกันอย่างน้อย gap */
function scatter(rng, n, gap, ok, taken) {
  const out = [];
  for (let i = 0; i < 4000 && out.length < n; i++) {
    const p = { x: (rng() * 2 - 1) * LAND.plot, z: (rng() * 2 - 1) * LAND.plot };
    if (ok(p) && ![...out, ...taken].some((q) => dist(p, q) < gap)) out.push(p);
  }
  return out;
}

/** → { grid, center[], height, plots:[{x,z}], bed:[{x,z,plot}] (จุดปลูก), weeds:[{cell,x,z}], rocks:[{x,z}], logs:[{x,z,yaw}], trees:[{x,z}], pathOf(p) } */
export function makePlot(seed = LAND.seed) {
  const grid = makeGrid(seed, { square: LAND.n, side: LAND.side, rounds: 36 }), center = grid.cells.map((_, c) => centerOf(grid, c)), rng = makeRng(seed + 500);
  const pathOf = (p) => toLine(p, PATH), { plots, bed } = bedLayout();
  const clearOf = (p) => isFree(p, 0.4) && pathOf(p) > 1 && !inRect(p, PLACE.bed, 0.8);
  const rocks = scatter(rng, 9, 2.2, clearOf, []), logs = scatter(rng, 6, 2.4, clearOf, rocks).map((p) => ({ ...p, yaw: rng() * 6.28 }));
  const hard = [...rocks, ...logs];
  const weeds = center.map((p, cell) => ({ cell, x: p.x, z: p.z })).filter((p) => !inRect(p, PLACE.bed, BED_GAP) && isFree(p) && !hard.some((q) => near(p, q, 0.55)) && !near(p, PLACE.start, 1.4) && pathOf(p) > 0.5 && soft(p.x * 0.45, p.z * 0.45, 11) + (pathOf(p) < 1.1 ? -0.2 : 0) > 0.47);
  return { seed, grid, center, height, plots, bed, weeds, rocks, logs, trees: TREES.map(xz), pathOf };
}
