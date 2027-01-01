// gateGreen.js — ต้นไม้และหญ้าของลานหน้าประตู : ชนิดกับขนาดของต้นตามตำแหน่งเดิมในผัง และความสูงหญ้าต่อจุด · ตรรกะล้วน ไม่รู้จักภาพ
import { noise } from 'quad/mesh.js';
import { soft } from 'quad/relief.js';
import { STONE_SPOTS } from './ch1/configStone.js';
import { TINDER_SPOTS } from './ch1/configTinder.js';
import { YARD_GRASS as G, YARD_TREES } from './configYard.js';
import { fromRoad } from './townGround.js';
import { createYardField } from './yardField.js';

/** จุด { x, z, size } ของผัง → ต้น TreeGen ตามข้อตกลงของ forestStandView.js (ตำแหน่งกับลำดับคงเดิม) */
export const dressTrees = (spots) => spots.map((p, index) => {
  const pick = noise(p.x, p.z + 3), kind = YARD_TREES.kinds.find((k) => pick <= k.upto), h = p.size * kind.tall;
  return { ...p, index, kind: 'pine', species: kind.id, h, w: h * kind.wide * (0.9 + 0.2 * noise(p.z, index)), r: kind.r, yaw: noise(index, 7) * Math.PI * 2 };
});

const mid = ([a, b], k) => a + (b - a) * k;
/** ห่างขอบกล่อง (ติดลบ = ข้างใน) */
export const fromBox = (p, b) => Math.max(Math.abs(p.x - b.x) - b.w / 2, Math.abs(p.z - b.z) - b.d / 2);
const inPen = (p, r) => p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1;

/** plan = { roads, solids, pens, trees, height, wallX, mapId } */
export function gateField({ roads, solids, pens, trees, height, wallX, mapId }) {
  const lanes = [roads.main, roads.loop, roads.mud], spots = [...(STONE_SPOTS[mapId] ?? []), ...(TINDER_SPOTS[mapId] ?? [])];
  const near = (p, list, r) => list.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < r);
  return createYardField(G, height, (p, k) => {
    const road = Math.min(...lanes.map((l) => fromRoad(l, p.x, p.z))), wall = wallX(p.z) - p.x, box = Math.min(...solids.map((b) => fromBox(p, b)));
    if (road < G.keep || box < 0.1 || Math.abs(wall) < 0.7 || wall < -G.inside || near(p, trees, 0.3) || near(p, spots, G.wall)) return null;
    if (pens.some((r) => inPen(p, r))) return k < G.trod ? G.low[0] : null;
    if (soft(p.x * 0.5, p.z * 0.5, 91) < G.bald && box > G.near) return k < 0.4 ? G.low[0] : null;
    if (box < G.near || wall < 1.8) return mid(G.edge, k);   // โคนอาคาร รั้ว และกำแพง ไม่มีใครเหยียบ
    return mid(G.low, k) * (road < G.verge ? 0.75 : 1);
  });
}
