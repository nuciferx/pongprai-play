// plan.js — ผังที่ 1 : ใช้ป่าผืนแรก เพิ่มเนินฝั่งตะวันตก สะพานตามสภาพ ขอนไม้ล้มทางใต้ และการชน · ไม่รู้จักภาพ
import { ramp } from 'quad/relief.js';
import { SPOT, WOODS } from '../home-plot/config.js';
import { height as woods, makeForest } from '../home-plot/forestPlan.js';
import { EP } from './config.js';

const S = SPOT.station, B = EP.bridge, L = EP.log;
/** พื้นป่าเดิม + เนินที่ปลายทางตะวันตก (ทางเดินไต่ขึ้นเอง) */
export function height(x, z) {
  const rise = ramp(-14.5, -20.5, x) * ramp(5.5, 2, Math.abs(z - EP.hill.z));
  return woods(x, z) + EP.hillRise * rise;
}
export const onBridge = (x, z) => Math.abs(x - B.x) < B.len / 2 + 0.1 && Math.abs(z - B.z) < 0.45;
export const onLog = (x, z) => x > L.x0 && x < L.x1 && Math.abs(z - L.z) < L.half;
/** ระดับเท้าตามสภาพสะพาน : ok = ขอนเดิม · broken = ไม่มี · fixed = พาดใหม่สูงขึ้น */
export function footOf(state) {
  return (x, z) => {
    const y = height(x, z);
    if (onLog(x, z)) return Math.max(y, EP.waterY + L.deck);
    if (!onBridge(x, z) || state.bridge === 'broken') return y;
    return Math.max(y, EP.waterY + (state.bridge === 'fixed' ? EP.fixedDeck : B.y));
  };
}
/** ช่องผนังสถานีในตารางน้ำ : ขอบสี่เหลี่ยม เว้นช่องประตูด้าน +z */
export function stationWall(x, z, cell) {
  const dx = Math.abs(x - S.x) - S.w / 2, dz = Math.abs(z - S.z) - S.d / 2, ring = Math.max(dx, dz);
  const door = z > S.z && Math.abs(x - S.x) < 0.5;
  return ring > -cell && ring < 0.05 && !door;
}

export function makePlace() {
  const F = makeForest();
  return { ...F, height, footY: height };
}

/** การชน : ต้นไม้ สถานี ดินถล่มทางตะวันออก ขอบแผนที่ · น้ำไม่ใช่กำแพงแล้ว (น้ำมีผลผ่าน flood.js) */
export function blocksOf(F, radius) {
  const circles = [...F.trees, { ...SPOT.deep, r: 1.3 }], box = { x: S.x, z: S.z, w: S.w - 0.3, d: S.d - 0.3 }, lim = WOODS.half - 1.2;
  return (p) => {
    const dx = p.x - box.x, dz = p.z - box.z, ox = box.w / 2 + radius - Math.abs(dx), oz = box.d / 2 + radius - Math.abs(dz);
    if (ox > 0 && oz > 0) { if (ox < oz) p.x += Math.sign(dx) * ox; else p.z += Math.sign(dz) * oz; }
    for (const c of circles) {
      const d = Math.hypot(p.x - c.x, p.z - c.z) || 1e-6, r = c.r + radius;
      if (d < r) { p.x = c.x + (p.x - c.x) / d * r; p.z = c.z + (p.z - c.z) / d * r; }
    }
    p.x = Math.min(WOODS.east, Math.max(-WOODS.half + 0.8, p.x)); p.z = Math.min(lim + 0.6, Math.max(-lim, p.z));
  };
}
