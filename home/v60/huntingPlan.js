// huntingPlan.js — ผังทุ่งรอยเท้า : ความสูง ลำธาร สะพาน ทาง ต้นไม้ ของป่า และการชน · ไม่รู้จักภาพ ไม่รู้จักสถานะเกม
import { makeGrid, makeRng } from 'quad/grid.js';
import { STAND } from './config.js';
import { HUNT, HUNT_FIND, HUNT_CLEARINGS, HUNT_KIND, HUNT_RING, HUNT_SPOTS, HUNT_TRAIL_HALF, HUNT_TRAILS, HUNT_TREES, RABBIT_ROUTES } from './configHunting.js';
import { treeOf } from './forestStand.js';
import { createField } from './huntingField.js';
import { toLine } from './plot.js';

const { stream: W } = HUNT, HILLS = [HUNT.hill, ...HUNT.hills];
const mixN = (a, b, k) => a + (b - a) * k;
const clamp = (v, lim) => Math.min(lim, Math.max(-lim, v));

// คลื่นค่อย ๆ ราบลงก่อนถึงสะพาน (สะพานทุกตัว) เว้นช่องเดินแนว x=2 ระหว่างสะพานเดิมสองตัว · ช่วง |z| ≤ 24 ได้รูปเดิมทุกจุดเพราะสะพานวงนอกห่างเกิน 7 หน่วย
export function streamX(z) {
  z = clamp(z, HUNT.half);
  const d = Math.min(...HUNT.bridges.map((b) => Math.abs(z - b.z)));
  const k = Math.min(1, Math.max(0, (d - W.straight) / 4));
  const wave = z > 0 && z < HUNT.bridges[1].z ? 0.25 + 0.75 * Math.sin(z * 0.54) : Math.sin(z * 0.44);
  return W.x + W.swing * wave * k * k * (3 - 2 * k);
}
export const streamOf = (p) => Math.abs(p.x - streamX(p.z));
/** ระยะถึงทางที่ใกล้สุด ปรับให้ทางวง (กว้างกว่า) วัดบนสเกลเดียวกับทางย่อง : ≤ HUNT_TRAIL_HALF = อยู่บนทาง */
export const trailOf = (p) => Math.min(...HUNT_TRAILS.map((l) => toLine(p, l)), toLine(p, HUNT_RING.pts) - (HUNT_RING.half - HUNT_TRAIL_HALF));
const bridgeAt = (x, z) => HUNT.bridges.find((b) => Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2);
export const onBridge = (x, z) => !!bridgeAt(x, z);

/** ร่องน้ำเป็นเส้นตรงหักตามแนว bank → water → bed (ผืนภาพตัดตามแนวเดียวกัน จึงตรงกับพื้นชนพอดี) */
function channel(d) {
  if (d >= W.bank) return 0;
  if (d >= W.water) return mixN(HUNT.waterY, 0, (d - W.water) / (W.bank - W.water));
  if (d >= W.bed) return mixN(W.deep, HUNT.waterY, (d - W.bed) / (W.water - W.bed));
  return W.deep;
}
/** ความสูงพื้น : ทุ่งราบ y = 0 · เนินลาดแบบ smoothstep (เนินเดิมกับเนินวงนอก ไม่ซ้อนกัน) · ลำธารเป็นร่อง */
export function height(x, z) {
  let hill = 0;
  for (const H of HILLS) {
    const k = Math.max(0, 1 - Math.hypot(x - H.x, z - H.z) / H.r);
    hill += H.h * k * k * (3 - 2 * k);
  }
  return channel(Math.abs(x - streamX(z))) + hill;
}
/** ระดับที่เท้าเหยียบ : พื้นสะพาน y = 0 อยู่เหนือตลิ่งและน้ำ */
export const footY = (x, z) => (onBridge(x, z) ? 0 : height(x, z));
export const isWet = (x, z) => Math.abs(x - streamX(z)) < W.water && !onBridge(x, z);
/** ของป่า 24 จุด ตามลำดับถาวรใน HUNT_SPOTS */
const finds = () => HUNT_SPOTS.map(([kind, x, z], i) => {
  const { item, label, nights } = HUNT_KIND[kind];
  return { kind, item, label, nights, x, z, yaw: (i * 2.4) % (Math.PI * 2), tool: null, ...HUNT_FIND };
});

/* ---------- ต้นไม้ ---------- */
/** ชุดเดิมก่อน (ต้นเดิมรูปเดิมทุกต้น) แล้วชุดวงนอกต่อท้ายด้วยตัวสุ่มของมันเอง */
function plant() {
  const trees = [];
  for (const [set, salt] of [[HUNT_TREES, HUNT_TREES.salt], [HUNT_TREES.outer, HUNT_TREES.outer.salt]]) {
    const rng = makeRng(HUNT.seed + salt);
    for (const id of ['birch_s', 'spruce']) {
      const spec = STAND.species.find(s => s.id === id);
      for (const [x, z] of set[id]) trees.push(treeOf(spec, { x, z }, rng, trees.length));
    }
  }
  return trees;
}

/* ---------- การชน ---------- */
function outOfCircle(p, c, radius) {
  const d = Math.hypot(p.x - c.x, p.z - c.z), r = c.r + radius;
  if (!d) { p.x = c.x + r; return; }
  if (d < r) { p.x = c.x + (p.x - c.x) / d * r; p.z = c.z + (p.z - c.z) / d * r; }
}
/** น้ำ : ข้ามได้เฉพาะช่องกลางสะพาน (เว้นขอบตามรัศมีตัว) · เดินชนฝั่งแล้วเลื่อนไปตามตลิ่ง · อยู่บนสะพานแล้วชนขอบก็เลื่อนไปตามสะพาน */
function outOfWater(p, from, radius) {
  if (streamOf(p) >= W.water) return;
  const b = HUNT.bridges.find(q => Math.abs(q.z - p.z) <= q.d / 2 - radius);
  if (b) return;
  const prev = HUNT.bridges.find(q => Math.abs(q.z - from.z) <= q.d / 2 - radius + 1e-6);
  if (prev && streamOf(from) < W.water) {
    p.z = prev.z + Math.sign(p.z - prev.z) * (prev.d / 2 - radius);
    return;
  }
  p.x = streamX(p.z) + Math.sign(from.x - streamX(from.z) || 1) * W.water;
}
const { camp } = HUNT;
/** กองไฟ ขอนนั่ง และหลักผูกม้า */
const SOLID = [camp, HUNT.post, ...[-0.36, 0, 0.36].map((k) => ({ x: camp.x + camp.seat.x + k * Math.cos(camp.seat.yaw), z: camp.z + camp.seat.z - k * Math.sin(camp.seat.yaw), r: 0.17 }))];
/** ที่นั่งกลางขอน หันหน้าเข้าหาไฟ */
const SIT = Object.freeze({ x: camp.x + camp.seat.x, z: camp.z + camp.seat.z, yaw: Math.atan2(-camp.seat.x, -camp.seat.z), top: camp.seat.top });
/** → collide(p, from) ของตัวที่มีรัศมี radius (ใช้ร่วมกับสัตว์เลี้ยง) */
const blocksOf = (trees) => (radius) => (p, from) => {
  for (const t of [...trees, ...SOLID]) outOfCircle(p, t, radius);
  p.x = clamp(p.x, HUNT.limit); p.z = clamp(p.z, HUNT.limit);
  outOfWater(p, from, radius);
};
/** จุดยืนจากเซฟ : พิกัดเสีย นอกเขต หรืออยู่ในน้ำ → จุดเกิด */
const standAt = trees => p => {
  if (!Number.isFinite(p?.x) || !Number.isFinite(p?.z)) return HUNT.start;
  if (Math.abs(p.x) > HUNT.limit || Math.abs(p.z) > HUNT.limit || isWet(p.x, p.z)) return HUNT.start;
  return [...trees, ...SOLID].some(t => Math.hypot(p.x - t.x, p.z - t.z) < t.r) ? HUNT.start : p;
};

/** ผังทั้งแผนที่ตามข้อตกลง S ของ siteMain.js + ของที่ภาพและพงใช้ (grid field streamOf trailOf onBridge trees routes) */
export function make() {
  const grid = makeGrid(HUNT.seed, { square: HUNT.n, side: HUNT.side, rounds: HUNT.rounds }), items = finds(), trees = plant();
  const S = {
    id: HUNT.id, seed: HUNT.seed, camp: HUNT.camp, sit: SIT, start: HUNT.start, exit: HUNT.exit, machines: {}, finds: items, routes: RABBIT_ROUTES,
    horse: HUNT.horse, post: HUNT.post, grid, trees, height, footY, isWet, onBridge, trailOf, streamOf, streamX, clearings: HUNT_CLEARINGS, standAt: standAt(trees), blocks: blocksOf(trees),
  };
  S.field = createField(S);
  return S;
}
