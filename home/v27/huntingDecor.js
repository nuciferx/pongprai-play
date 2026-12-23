// huntingDecor.js — ของประดับทุ่งรอยเท้าที่ไม่กีดขวาง : หินริมน้ำ กรวดข้างทาง หินบนเนิน ขอนไม้ และหินรองหัวสะพาน (ก้อนเดียวทั้งแผนที่)
import { makeRng } from 'quad/grid.js';
import { Bucket, mix, rgb } from 'quad/mesh.js';
import { HUNT, HUNT_DECOR as D, HUNT_TRAIL_HALF } from './configHunting.js';

const { stream: W, hill: H, limit } = HUNT;
const cool = rgb('#8C908A'), warm = rgb('#A79C86'), wet = rgb('#5F6863'), moss = rgb('#7B8A56'), bark = rgb('#5D4433'), wood = rgb('#A27E55');
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function decor(S) {
  const b = new Bucket(), rng = makeRng(S.seed + 41), spread = () => (rng() * 2 - 1) * limit;
  const free = (p, r = 0.5) => !S.onBridge(p.x, p.z) && S.finds.every((f) => dist(f, p) > r + 0.3) && S.trees.every((t) => dist(t, p) > t.r + r);
  const rock = (p, r, color) => { if (free(p)) b.lump({ x: p.x, y: S.height(p.x, p.z) - r * 0.2, z: p.z }, r, r * (0.65 + rng() * 0.4), color, rng() * 90, 5 + Math.floor(rng() * 3)); };
  const stone = () => mix(mix(cool, warm, rng()), moss, rng() < 0.3 ? 0.5 : 0);
  for (let i = 0; i < D.bank; i++) {   // จับกลุ่มสามก้อน ใหญ่หนึ่งเล็กสอง
    const z = spread(), side = rng() < 0.5 ? -1 : 1, d = W.water - 0.2 + rng() ** 1.6 * 1.1, x = S.streamX(z) + side * d;
    rock({ x, z }, 0.1 + rng() * 0.15, d < W.water ? wet : stone());
    for (let k = 0; k < 2; k++) rock({ x: x + (rng() - 0.5) * 0.7, z: z + (rng() - 0.5) * 0.7 }, 0.04 + rng() * 0.05, stone());
  }
  for (let i = 0; i < D.road; i++) { const p = { x: -limit + rng() * 36, z: (rng() < 0.5 ? -1 : 1) * (HUNT_TRAIL_HALF - 0.25 + rng() * 0.6) }; if (S.streamOf(p) > W.bank) rock(p, 0.035 + rng() * 0.06, stone()); }
  for (let i = 0; i < D.hill; i++) { const a = rng() * 6.3, r = Math.sqrt(rng()) * H.r * 0.9, p = { x: H.x + Math.cos(a) * r, z: H.z + Math.sin(a) * r }; if (Math.abs(p.x) < limit && Math.abs(p.z) < limit && dist(p, H) > 2.7) rock(p, 0.09 + rng() ** 2 * 0.2, stone()); }
  for (const [x, z, yaw, l] of D.logs) log(b, S, x, z, yaw, l);
  for (const q of HUNT.bridges) for (const sx of [-1, 1]) for (const sz of [-1, 1]) footing(b, S, q, sx, sz, rng, stone);
  return b;
}
function log(b, S, x, z, yaw, l) {
  const dx = Math.sin(yaw) * l / 2, dz = Math.cos(yaw) * l / 2, end = (s, r) => ({ x: x + dx * s, y: S.height(x + dx * s, z + dz * s) + r, z: z + dz * s });
  b.beam(end(-1, 0.08), end(1, 0.07), 0.095, bark); b.beam(end(1, 0.07), end(1.015, 0.07), 0.075, wood); b.beam(end(-1.015, 0.08), end(-1, 0.08), 0.075, wood);
  const m = end(0.25, 0.1); b.beam(m, { x: m.x + dz * 0.5, y: m.y + 0.16, z: m.z - dx * 0.5 }, 0.03, bark);
}
/** หินซ้อนที่มุมหัวสะพาน */
function footing(b, S, q, sx, sz, rng, stone) {
  for (let i = 0; i < 4; i++) {
    const x = q.x + sx * (q.w / 2 - 0.05 + (rng() - 0.3) * 0.45), z = q.z + sz * (q.d / 2 + 0.12 + rng() * 0.3), r = 0.1 + rng() * 0.1;
    b.lump({ x, y: S.height(x, z) - 0.03, z }, r, r * 0.9, stone(), rng() * 90, 6);
  }
}
