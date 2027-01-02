// valleyRelics.js — ผังซากโลกเก่า : ผืนถนนเก่ากับรอยแตก วงกันชน ที่ที่หญ้ากับต้นไม้ไม่ขึ้น · ตรรกะล้วน หน่วยเกม (ภาพอยู่ใน valleyRelicsView.js)
import { makeRng } from 'quad/grid.js';
import { ramp, soft } from 'quad/relief.js';
import { UNIT } from './configValley.js';
import { RELICS, RELIC_CLEAR as CLEAR, RELIC_ROAD as R, RELIC_SOLID } from './configRelics.js';
import { WILD, within } from './valleyLand.js';
import { PLACE_BARE, PLACE_CLEAR, PLACE_RINGS } from './valleyPlaces.js';
import { POWER_POLES, ROCKS } from './valleyPower.js';

export const SPOTS = (WILD ? [] : [...RELICS, ...POWER_POLES]).map((o) => ({ ...o, x: o.x * UNIT, z: o.z * UNIT }));
/** จุดในกรอบของชิ้น (เมตร) → แผนที่ */
const placed = (o, [x, z, r]) => ({ x: o.x + (x * Math.cos(o.yaw) + z * Math.sin(o.yaw)) * UNIT, z: o.z + (z * Math.cos(o.yaw) - x * Math.sin(o.yaw)) * UNIT, r: r * UNIT });
/** วงกันชนของทุกชิ้น [{ x, z, r, gap = ต้นไม้ห่างเท่านี้ ไม่ใส่ = CLEAR.tree }] */
export const RELIC_SOLIDS = [...SPOTS.flatMap((o) => RELIC_SOLID[o.node].map((c) => placed(o, c))), ...ROCKS.map((o) => ({ x: o.x * UNIT, z: o.z * UNIT, r: o.r * 0.85 * UNIT, gap: CLEAR.rock * UNIT })), ...PLACE_RINGS];

const BIN = 2, binOf = (x, z) => Math.floor(x / BIN) * 4096 + Math.floor(z / BIN), WIDE = CLEAR.tree * UNIT;
/** วงกันชนแบ่งช่อง (เผื่อระยะต้นไม้) : หญ้าถามทุกกอ จึงดูเฉพาะช่องของตัวเอง */
const bins = new Map();
for (const c of [...RELIC_SOLIDS, ...PLACE_BARE, ...PLACE_CLEAR]) { const m = c.r + Math.max(WIDE, c.gap ?? 0), ids = new Set(); for (let x = c.x - m; x < c.x + m + BIN; x += BIN) for (let z = c.z - m; z < c.z + m + BIN; z += BIN) ids.add(binOf(x, z)); ids.forEach((id) => { if (!bins.has(id)) bins.set(id, []); bins.get(id).push(c); }); }
const hits = (x, z, tree) => (bins.get(binOf(x, z)) ?? []).some((c) => Math.hypot(x - c.x, z - c.z) < c.r + (tree ? c.gap ?? WIDE : 0));

const span = ([a, b], k) => a + (b - a) * k;
/** ปลายถนน 0 (กลางช่วง) – 1 (สุดปลาย) */
const endOf = (x) => Math.max(ramp(R.fade[0], 0, x - R.x0), ramp(R.fade[1], 0, R.x1 - x));
/** แนวขอบสองข้าง : ครึ่งกว้างที่เหลือทุก step เมตร กร่อนต่อเนื่องและเว้าลึกเป็นช่วง ปลายบีบแคบ */
function edges(rng) {
  const n = Math.round((R.x1 - R.x0) / R.step), side = (salt) => Array.from({ length: n + 1 }, (_, i) => {
    const x = R.x0 + i * R.step, bite = ramp(0.6, 0.78, soft(x * 0.23, salt, 71)), worn = R.worn[0] * soft(x * 0.7, salt, 37) + R.worn[1] * bite + (rng() - 0.5) * 0.22;
    return Math.max(0.25, (R.half - worn) * (1 - 0.62 * endOf(x) ** 1.8));
  });
  return [side(3.3), side(19.7)];
}
/** รอยหยักขวางถนน : จุด [x, z, กว้าง] · full = ขาดถึงสองขอบ ไม่งั้นหุบหายกลางทาง */
function crossCrack(rng, x, end) {
  const C = R.crack, full = rng() > C.stop || end > 0.35, from = rng() < 0.5 ? 1 : -1, slant = (rng() - 0.5) * 2 * C.slant, wide = span(C.wide, rng() ** 1.6) + R.open * end ** 2.2 * (0.5 + 0.5 * rng());
  const pts = Array.from({ length: C.bays + 1 }, (_, i) => {
    const t = i / C.bays, thin = full ? 1 : Math.max(0, 1 - t * 1.5);
    return [x + slant * (t - 0.5) + (rng() - 0.5) * 2 * C.zig * (i % 2 ? 1 : 0.6), from * (t * 2 - 1) * (R.half + 0.3), wide * thin * (0.55 + 0.9 * rng())];
  });
  return { pts: pts.filter((p, i) => p[2] > 0 || (pts[i - 1]?.[2] ?? 0) > 0), full };
}
/** รูปปิดของรอย : ไปตามปากซ้าย กลับตามปากขวา */
const lips = (pts) => [...pts.map(([x, z, w]) => ({ x: x - w / 2, z })), ...[...pts].reverse().map(([x, z, w]) => ({ x: x + w / 2, z }))];
/** เส้นบางแตกออกจากรอยขวางไปตามร่องล้อ */
function hairs(rng, crack) {
  return Array.from({ length: R.hair.each }, () => {
    const [x, z] = crack.pts[Math.floor(rng() * crack.pts.length)], way = rng() < 0.5 ? 1 : -1, long = span(R.hair.long, rng()), to = Math.sign(z || 1) * R.hair.wheel;
    return Array.from({ length: 7 }, (_, i) => { const t = i / 6; return [x + way * long * t, z + (to - z) * Math.min(1, t * 1.4) + (rng() - 0.5) * 0.34 * (i ? 1 : 0)]; });
  });
}
function hole(rng) {
  const x = R.x0 + R.fade[0] + rng() * (R.x1 - R.x0 - R.fade[0] - R.fade[1]), z = (rng() < 0.5 ? -1 : 1) * (0.7 + rng() * 1.7), r = span(R.hole.r, rng());
  return { x, z, r, pts: Array.from({ length: 9 }, (_, i) => { const a = i / 9 * Math.PI * 2, k = r * (0.65 + 0.5 * rng()); return { x: x + Math.cos(a) * k * 1.35, z: z + Math.sin(a) * k }; }) };
}
/** ถนนทั้งเส้น หน่วยเมตร z วัดจากกลางถนน : { sides ครึ่งกว้างสองข้าง, cuts รูปที่ขาดหาย, cracks, hairs, holes } */
function wear() {
  const rng = makeRng(R.seed), sides = edges(rng), cracks = [], holes = Array.from({ length: R.hole.n }, () => hole(rng));
  for (let x = R.x0 + 1.5; x < R.x1 - 1;) { const end = endOf(x); cracks.push(crossCrack(rng, x, end)); x += span(R.crack.every, rng()) * (1 - 0.45 * end); }
  return { sides, cracks, holes, hairs: cracks.flatMap((c) => hairs(rng, c)), cuts: [...cracks.map((c) => lips(c.pts)), ...holes.map((h) => h.pts)] };
}
export const ROAD = wear();
const boxOf = (pts) => ({ pts, x0: Math.min(...pts.map((p) => p.x)), x1: Math.max(...pts.map((p) => p.x)) }), CUTS = ROAD.cuts.map(boxOf);
/** ผิวยางเหนือพื้นกี่เมตร ณ x : ปลายลาดจมใต้ดิน */
export const roadLift = (x) => R.lift[0] + (R.lift[1] - R.lift[0]) * endOf(x) ** 3;
/** ครึ่งกว้างที่เหลือ ณ x ข้าง side (-1, 1) */
export function roadHalf(x, side) {
  const list = ROAD.sides[side < 0 ? 0 : 1], u = Math.max(0, Math.min(list.length - 1.001, (x - R.x0) / R.step)), i = Math.floor(u);
  return list[i] + (list[i + 1] - list[i]) * (u - i);
}
/** ตรงนี้ยังมียางไหม (เมตร z จากกลางถนน) */
export function paved(x, z) {
  if (x < R.x0 || x > R.x1 || Math.abs(z) > roadHalf(x, z) || roadLift(x) < 0) return false;
  return !CUTS.some((c) => x > c.x0 && x < c.x1 && within(c.pts, x, z));
}
const strip = { x0: R.x0 * UNIT, x1: R.x1 * UNIT, z0: (R.z - R.half) * UNIT, z1: (R.z + R.half) * UNIT };
const near = (x, z, m) => !WILD && x > strip.x0 - m && x < strip.x1 + m && z > strip.z0 - m && z < strip.z1 + m;
/** บนผืนยางหรือใต้ซากไหม (หญ้าไม่ขึ้น) */
export function onRelic(x, z) {
  if (near(x, z, 0) && paved(x / UNIT, z / UNIT - R.z)) return true;
  return hits(x, z, false);
}
/** ต้นไม้ยืนตรงนี้ได้ไหม */
export const treeFits = ({ x, z }) => !near(x, z, CLEAR.road * UNIT) && !hits(x, z, true);
