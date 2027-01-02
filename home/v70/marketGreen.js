// marketGreen.js — ภูมิประเทศรอบตลาด : แม่น้ำใต้เมือง นอกกำแพง ต้นไม้ และความสูงหญ้าต่อจุด · ตรรกะล้วน ไม่รู้จักภาพ
import { noise } from 'quad/mesh.js';
import { ramp, soft } from 'quad/relief.js';
import { STAND } from './config.js';
import { MARKET_GRASS as G, MARKET_RIVER as RIVER, MARKET_SHADE, MARKET_WOODS as W } from './configMarketYard.js';
import { dressTrees, fromBox } from './gateGreen.js';
import { fromRoad } from './townGround.js';
import { createYardField } from './yardField.js';

const mid = ([a, b], k) => a + (b - a) * k;

/** ห่างขอบน้ำ (ติดลบ = ในแม่น้ำ) · river = { points, width } ในพิกัดแผนที่ */
export const riverDip = (d) => -RIVER.deep * ramp(RIVER.bank, -RIVER.bank, d);

/** ป่านอกกำแพงกับฝั่งตรงข้ามแม่น้ำ · land = { outside(x, z) ห่างกำแพงออกไป, river(x, z), roads, far } */
export function marketTrees({ outside, river, roads }) {
  const out = [];
  for (let i = 0; i < W.tries; i++) {
    const x = -20 + noise(i, 5) * 66, z = -40 + noise(9, i) * 74, water = river(x, z);
    if (water < W.bank || Math.min(...roads.map((r) => fromRoad(r, x, z))) < 1.6 || out.some((t) => Math.hypot(x - t.x, z - t.z) < W.gap)) continue;
    if (outside(x, z) < W.deep) continue;
    out.push({ x, z, size: mid(W.size, noise(i, 1)) });
  }
  const kinds = new Map(STAND.species.map((s) => [s.id, s]));
  const shade = MARKET_SHADE.map(([species, x, z, h], i) => { const s = kinds.get(species); return { x, z, size: h, kind: 'broad', species, h, w: h * s.w / s.h, r: 0.16, yaw: i * 1.7 }; });
  return [...shade, ...dressTrees(out)].map((t, index) => ({ ...t, index }));
}
/** plan = { roads, boxes, spots, trees, height, outside, river } */
export function marketField({ roads, boxes, spots, trees, height, outside, river }) {
  const near = (p, list, r) => list.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < r);
  return createYardField(G, height, (p, k) => {
    const road = Math.min(...roads.map((l) => fromRoad(l, p.x, p.z))), box = Math.min(...boxes.map((b) => fromBox(p, b))), out = outside(p.x, p.z), water = river(p.x, p.z);
    if (road < G.keep || box < 0.06 || Math.abs(out) < 0.6 || water < 0.1 || near(p, trees, 0.3) || near(p, spots, 0.45)) return null;
    if (out > 0 || water < 2.6) return mid(G.wild, k);
    if (box < G.near || out > -1.7) return k < G.hug ? mid(G.edge, k / G.hug) : null;
    return soft(p.x * 0.45, p.z * 0.45, 57) > G.patch || k < G.spot * 0.3 ? mid(G.low, k) : null;
  });
}
