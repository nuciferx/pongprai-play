// garageArt.js — ภาพปั๊มน้ำมันเก่า : พื้นถนนลาน เส้นถนน หญ้า ต้นไม้ (วาดด้วยโค้ด) และวางโมเดล Blender ชุด bl_garage ตามผัง · ไม่รู้จักกติกา
// โมเดลปั้นเป็นเมตรจริงแล้วคูณ 0.46 ตอนส่งออก → วางด้วย scale 1 เสมอ
import { Bucket, lerp3, mix, noise, rgb, tint, up } from 'quad/mesh.js';
import { ramp, soft } from 'quad/relief.js';
import { AIR, BARRIERS, CANOPY, DRUMS, DRUM_DOWN, GARAGE, ISLANDS, LIFT, LIGHT, LOT, M, PAD, RACK, ROAD, SHOP, SIGN, TIRES, TREES, WRECKS, height, onPad, onRoad, roadZ } from './garagePlan.js';

const pt = (x, y, z) => ({ x, y, z });
const C = Object.freeze({
  grass: rgb('#62803c'), hay: rgb('#9a9450'), dirt: rgb('#8a7454'), tar: rgb('#4b4a47'), tarHi: rgb('#66635b'), crete: rgb('#aaa598'), seam: rgb('#7c776c'), oil: rgb('#4e4a42'),
  yellow: rgb('#c9a948'), white: rgb('#cfcabb'), bark: rgb('#5a3d29'), leaf: rgb('#47733a'), leaf2: rgb('#5f8a3e'),
});
const ground = (x, z) => pt(x, height(x, z), z);
const GRID = 0.3;

/* ---------- พื้น ---------- */
function floorColor(x, z) {
  const n = soft(x * 1.1, z * 1.1, 3), crack = Math.abs(soft(x * 1.8, z * 1.8, 8) - 0.5) < 0.035;
  let c = mix(C.grass, C.hay, soft(x * 0.5, z * 0.5, 1)); c = mix(c, C.dirt, ramp(0.62, 0.9, n));
  const road = ramp(0.25, -0.05, onRoad(x, z)), pad = ramp(0.15, -0.05, onPad(x, z));
  const tar = crack ? mix(C.tar, C.grass, 0.6) : mix(C.tar, C.tarHi, ramp(0.55, 0.85, n));
  const crete = crack ? mix(C.seam, C.grass, 0.5) : mix(C.crete, C.oil, ramp(0.7, 0.95, soft(x * 0.8, z * 0.8, 9)) * 0.8);
  c = mix(c, crete, pad); c = mix(c, tar, road);
  return tint(c, 0.9 + 0.18 * noise(Math.floor(x * 3), Math.floor(z * 3)));
}
export function floor() {
  const b = new Bucket(), s = GRID, P = (x, z) => ({ v: ground(x, z), c: floorColor(x, z) });
  for (let x = LOT.west - 6; x < LOT.east + 6; x += s) for (let z = LOT.north - 5; z < LOT.south + 5; z += s) {
    const a = P(x, z), e = P(x + s, z), f = P(x + s, z + s), g = P(x, z + s);
    b.tri(a.v, g.v, f.v, a.c, g.c, f.c); b.tri(a.v, f.v, e.v, a.c, f.c, e.c);
  }
  return b;
}
/** เส้นประกลางถนน (ยาว 3 เว้น 9 ม.) เส้นขอบถนน รอยต่อแผ่นคอนกรีต และหญ้าตามรอยแตก */
export function marks() {
  const b = new Bucket(), at = (x, z) => up(ground(x, z), 0.008);
  const flat = (x0, z0, x1, z1, w, c) => { const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz), ox = -dz / l * w, oz = dx / l * w; b.quad(at(x0 - ox, z0 - oz), at(x0 + ox, z0 + oz), at(x1 + ox, z1 + oz), at(x1 - ox, z1 - oz), c); };
  const w = ROAD.line / 2, step = 0.6;
  for (let x = LOT.west - 4; x < LOT.east + 4; x += ROAD.dash + ROAD.gap) if (noise(x, 2) > 0.15) flat(x, roadZ(x), x + ROAD.dash, roadZ(x + ROAD.dash), w, tint(C.yellow, 0.7 + 0.3 * noise(x)));
  for (let x = LOT.west - 4; x < LOT.east + 4; x += step) for (const s of [-1, 1]) if (noise(x, s + 5) > 0.3) flat(x, roadZ(x) + s * (ROAD.half - 0.15 * M), x + step, roadZ(x + step) + s * (ROAD.half - 0.15 * M), w * 0.8, tint(C.white, 0.75 + 0.2 * noise(x, s)));
  for (let x = PAD.x0 + PAD.slab; x < PAD.x1; x += PAD.slab) flat(x, PAD.z0, x, PAD.z1, 0.012, C.seam);
  for (let z = PAD.z0 + PAD.slab; z < PAD.z1; z += PAD.slab) flat(PAD.x0, z, PAD.x1, z, 0.012, C.seam);
  for (let i = 0; i < 1700; i++) {
    const x = LOT.west - 2 + noise(i, 1) * (LOT.east - LOT.west + 4), z = LOT.north - 1 + noise(i, 2) * (LOT.south - LOT.north + 2), paved = Math.min(onRoad(x, z), onPad(x, z)) < 0;
    if (paved && Math.abs(soft(x * 1.8, z * 1.8, 8) - 0.5) > 0.04) continue;
    if (paved && noise(i, 9) < 0.5) continue;
    const s = (paved ? 0.06 : 0.11) + 0.08 * noise(i, 3);
    b.cone(ground(x, z), s * 0.6, s * (1.4 + noise(i, 4)), 4, mix(C.leaf2, C.hay, noise(i, 5) * (paved ? 0.3 : 0.7)), i);
  }
  return b;
}

/* ---------- ต้นไม้ (สูง 5–8 ม. จริง) ---------- */
function tree(b, x, z, s, i) {
  const p = ground(x, z), top = pt(x + (noise(i) - 0.5) * 0.5 * s, p.y + 1.7 * s, z + (noise(i, 2) - 0.5) * 0.5 * s);
  b.beam(up(p, -0.1), top, 0.11 * s, C.bark);
  for (let k = 0; k < 4; k++) { const a = i + k * 1.7, q = pt(top.x + Math.cos(a) * 0.6 * s, top.y + (k % 2) * 0.4 * s, top.z + Math.sin(a) * 0.6 * s); b.beam(lerp3(p, top, 0.7), q, 0.05 * s, C.bark); b.lump(up(q, -0.3 * s), 0.85 * s, 1.1 * s, mix(C.leaf, C.leaf2, noise(i, k)), a, 7); }
}
export function trees() {
  const b = new Bucket();
  TREES.forEach(([x, z, s], i) => tree(b, x, z, s, i + 1));
  for (let i = 0; i < 70; i++) {
    const a = noise(i, 11) * 6.283, x = (noise(i, 12) < 0.5 ? LOT.west + 1 : LOT.east - 3) + noise(i, 13) * 3, z = LOT.north + noise(i, 14) * (LOT.south - LOT.north);
    if (Math.abs(onRoad(x, z)) < 2 || onRoad(x, z) < 0 || onPad(x, z) < 0.3) continue;
    b.lump(ground(x + Math.cos(a) * 0.5, z), 0.45 + noise(i, 15) * 0.4, 0.5 + noise(i, 16) * 0.7, mix(C.leaf, C.hay, noise(i, 17) * 0.4), i, 6);
  }
  return b;
}

/* ---------- โมเดล Blender ---------- */
/** วางชิ้นของโมเดล key ที่ (x, z) บนพื้น ยก dy หมุน yaw · only = เฉพาะชิ้น · skip = ข้ามชิ้น */
export function place(b, set, key, x, z, { yaw = 0, dy = 0, only = null, skip = [] } = {}) {
  const m = set[key], parts = only ? Object.fromEntries(only.map((n) => [n, m.parts[n]])) : m.parts;
  b.model({ parts }, pt(x, height(x, z) + dy, z), 1, yaw, skip);
}
/** ของทึบ : เสาปั๊ม เกาะตู้จ่าย ป้าย เสาไฟ แบริเออร์ ซากรถ กองยาง ถัง ชั้นกระป๋อง เสาเติมลม รถบนลิฟต์ (ไม่รวมไดชาร์จ) */
export function solids(set) {
  const b = new Bucket();
  place(b, set, 'canopy', CANOPY.x, CANOPY.z, { only: ['base'] });
  ISLANDS.forEach((I, i) => place(b, set, 'dispenser', I.x, I.z, { skip: i === 0 ? ['panel'] : [] }));
  place(b, set, 'sign', SIGN.x, SIGN.z, { yaw: 0.08 }); place(b, set, 'streetlight', LIGHT.x, LIGHT.z, { yaw: -0.3 });
  for (const w of BARRIERS) place(b, set, 'barrier', w.x, w.z, { yaw: w.yaw });
  for (const w of WRECKS) place(b, set, w.key, w.x, w.z, { yaw: w.yaw });
  place(b, set, 'tires', TIRES.x, TIRES.z); place(b, set, 'drums', DRUMS.x, DRUMS.z, { yaw: 0.4 }); place(b, set, 'drum_down', DRUM_DOWN.x, DRUM_DOWN.z, { yaw: DRUM_DOWN.yaw });
  place(b, set, 'oilrack', RACK.x, RACK.z, { yaw: RACK.yaw }); place(b, set, 'airpost', AIR.x, AIR.z, { yaw: AIR.yaw });
  place(b, set, 'sedan_lift', LIFT.x, LIFT.z, { dy: LIFT.rise, skip: ['alternator'] });
  return b;
}
/** ของที่ตัวเราเดินเข้าไปข้างใต้/ข้างใน (โปร่งเป็นอุโมงค์) : หลังคาปั๊ม อู่ ร้าน */
export function shells(set) {
  const b = new Bucket();
  place(b, set, 'canopy', CANOPY.x, CANOPY.z, { only: ['roof'] });
  place(b, set, 'garage', GARAGE.x, GARAGE.z); place(b, set, 'shop', SHOP.x, SHOP.z);
  return b;
}
