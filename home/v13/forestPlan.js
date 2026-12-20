// forestPlan.js — ผังป่าผืนแรก : ความสูง ลำธาร ทางเดิน ต้นไม้ ของที่เก็บได้ · ไม่รู้จักภาพ ไม่รู้จักกติกา
import { centerOf, makeGrid, makeRng } from 'quad/grid.js';
import { ramp, soft } from 'quad/relief.js';
import { FIND, SPOT, SPUR, STREAM, TRAIL, WOODS } from './config.js';
import { toLine } from './plot.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const B = SPOT.bridge, S = SPOT.station;
const trailOf = (p) => Math.min(toLine(p, TRAIL), toLine(p, SPUR) + 0.35);
const streamOf = (p) => toLine(p, STREAM);
/** อยู่บนขอนไม้ข้ามลำธาร */
export const onBridge = (x, z) => Math.abs(x - B.x) < B.len / 2 && Math.abs(z - B.z) < 0.42;

/** ความสูงพื้น : เนินคลื่นในป่า ทางเดินราบ ลำธารเป็นร่อง ขอบแผนที่ยกขึ้นเป็นเนินทึบ */
export function height(x, z) {
  const p = { x, z }, path = ramp(0.9, 2.8, trailOf(p)), bed = ramp(2.3, 0.7, streamOf(p) + 0.5 * (soft(x * 0.6, z * 0.6, 3) - 0.5));
  const edge = ramp(WOODS.half - 4, WOODS.half + 1, Math.max(Math.abs(x), Math.abs(z))), hills = 0.15 + 1.1 * soft(x * 0.13, z * 0.13, 21);
  const station = ramp(S.w, S.w * 0.5, Math.hypot(x - S.x, z - S.z));
  return (1 - bed) * path * (hills * (1 - station) * (0.55 + 0.45 * ramp(0, 8, streamOf(p))) + edge * 1.6) - 0.95 * bed + 0.06 * (soft(x * 0.7, z * 0.7, 5) - 0.5);
}
export const isWet = (x, z) => height(x, z) < WOODS.waterY + 0.04 && !onBridge(x, z);
/** ระดับที่เท้าเหยียบ : บนขอนไม้สูงกว่าน้ำ */
export const footY = (x, z) => (onBridge(x, z) ? Math.max(height(x, z), WOODS.waterY + B.y) : height(x, z));

/** กระจายของ n ชิ้นห่างกันอย่างน้อย gap ภายในกรอบ box */
function scatter(rng, n, gap, ok, taken, box = { x: 0, z: 0, r: WOODS.half - 1.5 }) {
  const out = [];
  for (let i = 0; i < 6000 && out.length < n; i++) {
    const a = rng() * Math.PI * 2, k = box.ring ? box.ring + rng() * (box.r - box.ring) : null;
    const p = k === null ? { x: box.x + (rng() * 2 - 1) * box.r, z: box.z + (rng() * 2 - 1) * box.r } : { x: box.x + Math.cos(a) * k, z: box.z + Math.sin(a) * k };
    if (ok(p) && ![...out, ...taken].some((q) => dist(p, q) < gap)) out.push(p);
  }
  return out;
}
const inStation = (p, pad) => Math.abs(p.x - S.x) < S.w / 2 + pad && Math.abs(p.z - S.z) < S.d / 2 + pad;
/** ที่โล่งพอจะวางของหรือปลูกต้นไม้ */
function open(p, pad) {
  return trailOf(p) > 1 + pad && streamOf(p) > 1.3 + pad * 0.5 && !inStation(p, 0.9 + pad) && dist(p, SPOT.enter) > 2.6 && height(p.x, p.z) > WOODS.waterY + 0.25;
}

/** ต้นไม้ทั้งป่า : { x, z, r (ชน), size, kind: pine|broad|old } · ดงเห็ดมีต้นไม้ใหญ่กลางวง ลานผักป่าโล่ง */
function plantTrees(rng) {
  const old = { x: SPOT.grove.x, z: SPOT.grove.z, r: 0.62, size: 2.2, kind: 'old' };
  const clear = (p) => open(p, 0.2) && dist(p, SPOT.grove) > SPOT.grove.r * 0.75 && dist(p, SPOT.meadow) > SPOT.meadow.r && dist(p, SPOT.deep) > 1.8;
  return [old, ...scatter(rng, 520, 1.3, clear, [old], { x: 0, z: 0, r: WOODS.half - 0.6 }).map((p, i) => {
    const size = 0.8 + rng() * 0.55, pine = soft(p.x * 0.09, p.z * 0.09, 31) + (p.z < -8 ? 0.15 : 0) > 0.52;
    return { x: p.x, z: p.z, r: 0.2 * size, size, kind: pine ? 'pine' : 'broad', seed: i };
  })];
}
/** ของที่เก็บได้ : { kind, x, z, yaw } */
function findings(rng, trees) {
  const free = (pad) => (p) => open(p, pad) && !trees.some((t) => dist(p, t) < t.r + 0.55) && Math.abs(p.x) < WOODS.half - 2.5 && Math.abs(p.z) < WOODS.half - 2.5 && p.x < WOODS.east - 0.5;
  const G = SPOT.grove, M = SPOT.meadow, put = (kind, list) => list.map((p) => ({ kind, x: p.x, z: p.z, yaw: rng() * 6.28 }));
  const mush = [...scatter(rng, 5, 1, free(-0.6), [], { ...G, ring: 1.1, r: 3 }), ...scatter(rng, FIND.mushroom.n - 5, 3, free(0), [], { x: 0, z: -6, r: 14 })];
  const herb = scatter(rng, FIND.herb.n, 1.1, free(-0.6), [], { ...M, ring: 0.5, r: M.r - 0.4 });
  const stick = scatter(rng, FIND.stick.n, 2.6, (p) => free(-0.4)(p) && trailOf(p) < 4.5, [...mush, ...herb]);
  const scrap = scatter(rng, FIND.scrap.n, 1, (p) => free(-0.9)(p) && !inStation(p, 0.5), [], { x: S.x, z: S.z + 0.6, ring: 2.6, r: 3.6 });
  return [...put('mushroom', mush), ...put('herb', herb), ...put('stick', stick), ...put('scrap', scrap)];
}

/** → { seed, grid, center[], height, footY, isWet, onBridge, trailOf, streamOf, trees[], finds[], door } */
export function makeForest(seed = WOODS.seed) {
  const grid = makeGrid(seed, { square: WOODS.n, side: WOODS.side, rounds: 30 }), rng = makeRng(seed + 900), trees = plantTrees(rng);
  return { seed, grid, center: grid.cells.map((_, c) => centerOf(grid, c)), height, footY, isWet, onBridge, trailOf, streamOf, trees, finds: findings(rng, trees), door: { x: S.x, z: S.z + S.d / 2 + 0.3 } };
}

/** การชน : ต้นไม้ สถานี ขอนล้มทางตะวันออก ขอบแผนที่ และน้ำ (ยกเว้นบนขอนไม้) → collide(p, from) */
export function blocksOf(F, radius) {
  const circles = [...F.trees, { ...SPOT.deep, r: 1.1 }], box = { x: S.x, z: S.z, w: S.w - 0.3, d: S.d - 0.3 }, lim = WOODS.half - 1.4;
  return (p, from) => {
    const dx = p.x - box.x, dz = p.z - box.z, ox = box.w / 2 + radius - Math.abs(dx), oz = box.d / 2 + radius - Math.abs(dz);
    if (ox > 0 && oz > 0) { if (ox < oz) p.x += Math.sign(dx) * ox; else p.z += Math.sign(dz) * oz; }
    for (const c of circles) {
      const d = Math.hypot(p.x - c.x, p.z - c.z) || 1e-6, r = c.r + radius;
      if (d < r) { p.x = c.x + (p.x - c.x) / d * r; p.z = c.z + (p.z - c.z) / d * r; }
    }
    p.x = Math.min(WOODS.east, Math.max(-WOODS.half + 0.8, p.x)); p.z = Math.min(lim, Math.max(-lim, p.z));
    if (isWet(p.x, p.z)) { if (!isWet(p.x, from.z)) p.z = from.z; else if (!isWet(from.x, p.z)) p.x = from.x; else { p.x = from.x; p.z = from.z; } }
  };
}
