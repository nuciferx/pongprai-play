// huntingDecor.js — ของประดับทุ่งรอยเท้าที่ไม่กีดขวาง : หินริมน้ำ กรวดข้างทาง หินบนเนิน ขอนไม้ และหินรองหัวสะพาน (ก้อนเดียวทั้งแผนที่)
import { makeRng } from 'quad/grid.js';
import { Bucket, mix, rgb } from 'quad/mesh.js';
import { HUNT, HUNT_DECOR as D, HUNT_RING, HUNT_TRAIL_HALF } from './configHunting.js';

const { stream: W, hill: H, core: limit } = HUNT;   // ชุดเดิมใช้พื้นที่เดิม (core) ลำดับสุ่มเดิมทุกขั้น · ชุดวงนอกอยู่ท้ายไฟล์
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
  outer(b, S, { free, rock, stone, rng: makeRng(S.seed + 43) });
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

/* ---------- วงนอก (แผนที่ 4 เท่า) : ตัวสุ่มชุดแยก ไม่กระทบของเดิม ---------- */
const LIM = HUNT.limit, between = (a, b, t) => a + (b - a) * t;
/** จุดบนทางวงที่ห่างจากกลางทางไปด้านข้าง off */
function ringPoint(rng, off) {
  const pts = HUNT_RING.pts, i = 1 + Math.floor(rng() * (pts.length - 1)), [a, b] = [pts[i - 1], pts[i]], t = rng();
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
  return { x: between(a[0], b[0], t) - dz / l * off, z: between(a[1], b[1], t) + dx / l * off };
}
/** หินริมน้ำช่วงนอก · กรวดขอบทางวง · หินบนเนินใหม่ · ลานหิน · ท่อนไม้ล้ม */
function outer(b, S, { rock, stone, rng }) {
  const O = D.outer, far = () => (rng() < 0.5 ? -1 : 1) * (HUNT.core + rng() * (LIM - HUNT.core));
  for (let i = 0; i < O.bank; i++) {
    const z = far(), side = rng() < 0.5 ? -1 : 1, d = W.water - 0.2 + rng() ** 1.6 * 1.1, x = S.streamX(z) + side * d;
    rock({ x, z }, 0.1 + rng() * 0.15, d < W.water ? wet : stone());
    for (let k = 0; k < 2; k++) rock({ x: x + (rng() - 0.5) * 0.7, z: z + (rng() - 0.5) * 0.7 }, 0.04 + rng() * 0.05, stone());
  }
  for (let i = 0; i < O.ring; i++) {
    const side = rng() < 0.5 ? -1 : 1, p = ringPoint(rng, side * (HUNT_RING.lane - 0.3 + rng() * 0.8));
    if (S.streamOf(p) > W.bank) rock(p, 0.035 + rng() * 0.06, stone());
  }
  for (const h of HUNT.hills) for (let i = 0; i < O.hill; i++) {
    const a = rng() * 6.3, r = Math.sqrt(rng()) * h.r * 0.9, p = { x: h.x + Math.cos(a) * r, z: h.z + Math.sin(a) * r };
    if (dist(p, h) > 2.2) rock(p, 0.09 + rng() ** 2 * 0.2, stone());
  }
  for (const [x, z, r, n] of D.yards) for (let i = 0; i < n; i++) {
    const a = rng() * 6.3, q = Math.sqrt(rng()) * r;
    rock({ x: x + Math.cos(a) * q, z: z + Math.sin(a) * q }, 0.12 + rng() ** 2 * 0.3, stone());
  }
  for (const [x, z, yaw, l] of D.logs2) log(b, S, x, z, yaw, l);
}
