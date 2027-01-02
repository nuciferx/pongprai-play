// ลานหน้าประตู Ravenmouth : พื้น หญ้า ต้นสนรอบนอก และหิน (โค้ด) + อาคารและของประกอบจาก gateModels.js
import { Bucket, noise, rgb, mix, tint } from 'quad/mesh.js';
import { soft } from 'quad/relief.js';
import { GATE, HERD, ROADS, height, solids, wallX } from './gatePlan.js';
import { createHerd } from './animals3d.js';
import { YARD_FIND, YARD_FLOOR as FLOOR, YARD_GRASS } from './configYard.js';
import { grassView } from './forestGrassView.js';
import { pickups } from './gateModels.js';
import { createSiteFinds } from './siteFinds.js';
import { createGateKit } from './gateKit.js';
import { growStand } from './growStand.js';
import { createTownFloor } from './townFloor.js';
import { fromRoad } from './townGround.js';

const stone = rgb('#8d877a'), LANES = [ROADS.main, ROADS.loop];
const road = (x, z) => Math.min(...LANES.map((l) => fromRoad(l, x, z)));

/** สีหญ้าต่อจุด : ไล่สองสีแบบทุ่ง เข้มขึ้นใต้แนวสน และเป็นดินย่ำในกำแพง */
function colorAt(x, z, k) {
  const c = mix(rgb(FLOOR.grass[0]), rgb(FLOOR.grass[1]), soft(x * 0.3, z * 0.3, 17)), edge = Math.max(Math.abs(z) - 11, -x - 14, 0);
  const wild = mix(c, rgb(FLOOR.deep), Math.min(0.7, edge * 0.12));
  return tint(x > wallX(z) ? mix(wild, rgb(FLOOR.city), 0.75) : wild, 0.9 + 0.2 * k);
}
/** [นอกขอบทาง, ห่างกลางทาง, นอกขอบหล่ม] */
function laneAt(x, z) {
  const near = LANES.map((l) => ({ edge: fromRoad(l, x, z), half: l.width / 2 })).reduce((a, b) => (b.edge < a.edge ? b : a));
  return [near.edge, near.edge + near.half, fromRoad(ROADS.mud, x, z)];
}
function rocks() {
  const b = new Bucket(), built = solids(), covered = (x, z) => built.some((o) => Math.abs(x - o.x) < o.w / 2 && Math.abs(z - o.z) < o.d / 2);
  for (let i = 0; i < 3600; i++) {
    const x = noise(i, 9) * 52 - 26, z = noise(8, i) * 48 - 24, k = noise(i, 3);
    if (k >= 0.05 || road(x, z) < 0.25 || covered(x, z)) continue;
    b.lump({ x, y: height(x, z), z }, 0.07 + 0.11 * noise(i, 5), 0.05 + 0.08 * noise(i, 6), tint(stone, 0.8 + 0.35 * noise(i, 7)), i);
  }
  return b;
}

export function scenes(v, S, g, art) {
  createTownFloor(v, FLOOR, { height, color: colorAt, lane: laneAt });
  v.put('rocks', rocks());
  const stand = growStand(v, S), flora = grassView(v, S.field, { mode: '3d', seed: YARD_GRASS.seed }), items = createSiteFinds(v, S, g, art, YARD_FIND, pickups), kit = createGateKit(v, art, g);
  v.cam.pitch = GATE.cam.pitch; v.cam.dist = GATE.cam.dist;
  const herd = createHerd(v.scene, HERD, { height }), look = { finds: items.show, trunk: stand.trunk, work: null };
  look.update = (dt, t, dark, at) => { herd.update(dt); kit.update(dt); stand.update(at); flora.update(at); items.update(dt, t, at, look.work); };
  return look;
}
