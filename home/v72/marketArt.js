// ตลาด Ravenmouth : พื้น หญ้า ต้นไม้ แม่น้ำ หินเล็ก (โค้ด) + อาคารและของประดับจาก marketKit.js
import { Bucket, noise, rgb, mix, tint } from 'quad/mesh.js';
import { soft } from 'quad/relief.js';
import { BUILDINGS, FLOORS, MARKET, PROPS, RIVER, box, height, outside, riverAt } from './marketPlan.js';
import { MARKET_FIND, MARKET_FLOOR as FLOOR, MARKET_GRASS, MARKET_RIVER } from './configMarketYard.js';
import { grassView } from './forestGrassView.js';
import { growStand } from './growStand.js';
import { createMarketKit } from './marketKit.js';
import { pickups } from './marketModels.js';
import { createSiteFinds } from './siteFinds.js';
import { createTownFloor } from './townFloor.js';
import { fromRoad } from './townGround.js';
import { createTownWater } from './townWater.js';

const stone = rgb('#8d877a'), road = (x, z) => Math.min(...FLOORS.map((r) => fromRoad(r, x, z)));

/** สีต่อจุด : นอกกำแพงกับริมน้ำเป็นหญ้า · ในเมืองเป็นดินย่ำใกล้ทาง ค่อยเป็นหญ้าตามซอก */
function colorAt(x, z, k) {
  const grass = mix(rgb(FLOOR.grass[0]), rgb(FLOOR.grass[1]), soft(x * 0.3, z * 0.3, 17)), out = outside(x, z);
  if (out > 0 || riverAt(x, z) < 2.5) return tint(mix(grass, rgb(FLOOR.deep), Math.min(0.6, Math.max(0, out) * 0.08)), 0.9 + 0.2 * k);
  const worn = Math.min(0.9, Math.max(0.2, 1.05 - road(x, z) / FLOOR.worn - 0.5 * soft(x * 0.45, z * 0.45, 57)));
  return tint(mix(grass, rgb(FLOOR.city), worn), 0.9 + 0.2 * k);
}
/** [นอกขอบทาง, ห่างกลางทาง, นอกขอบน้ำ] */
function laneAt(x, z) {
  const near = FLOORS.map((l) => ({ edge: fromRoad(l, x, z), half: l.width / 2 })).reduce((a, b) => (b.edge < a.edge ? b : a));
  return [near.edge, near.edge + near.half, riverAt(x, z)];
}
function rocks() {
  const b = new Bucket(), built = [...BUILDINGS, ...PROPS].map(box), covered = (x, z) => built.some((o) => Math.abs(x - o.x) < o.w / 2 + 0.1 && Math.abs(z - o.z) < o.d / 2 + 0.1);
  const { x0, x1, z0, z1 } = MARKET.bounds;
  for (let i = 0; i < 260; i++) {
    const x = x0 - 6 + noise(i, 9) * (x1 - x0 + 14), z = z0 - 4 + noise(8, i) * (z1 - z0 + 8);
    if (road(x, z) < 0.25 || covered(x, z)) continue;
    b.lump({ x, y: height(x, z), z }, 0.06 + 0.09 * noise(i, 5), 0.04 + 0.07 * noise(i, 6), tint(stone, 0.8 + 0.35 * noise(i, 7)), i);
  }
  return b;
}

export function scenes(v, S, g, art) {
  createTownFloor(v, FLOOR, { height, color: colorAt, lane: laneAt }); createTownWater(v, RIVER, { ...MARKET_RIVER, ...v.mood?.look.river });
  v.put('rocks', rocks()); createMarketKit(v, art);
  const stand = growStand(v, S), flora = grassView(v, S.field, { mode: '3d', seed: MARKET_GRASS.seed }), items = createSiteFinds(v, S, g, art, MARKET_FIND, pickups);
  v.cam.pitch = MARKET.cam.pitch; v.cam.dist = MARKET.cam.dist;
  const look = { finds: items.show, trunk: stand.trunk, work: null };
  look.update = (dt, t, dark, at) => { stand.update(at); flora.update(at); items.update(dt, t, at, look.work); };
  return look;
}
