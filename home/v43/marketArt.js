// ตลาด Ravenmouth : พื้นดินเรียบ ทางสี่สาย หินเล็ก (โค้ด) + อาคารกล่องสีเทาและกำแพงจาก marketModels.js
import { Bucket, rgb, tint, mix, noise } from 'quad/mesh.js';
import { BUILDINGS, MARKET, PROPS, ROADS, box, height } from './marketPlan.js';
import { blend, fromRoad, terrain } from './townGround.js';
import { buildings, pickups, props } from './marketModels.js';

const soilA = rgb('#b59c76'), soilB = rgb('#a68d68'), path = rgb('#cdb48b'), stone = rgb('#9b9784');
const road = (x, z) => Math.min(...Object.values(ROADS).map(r => fromRoad(r, x, z)));

function colorAt(x, z, k) {
  const soil = mix(soilA, soilB, 0.5 + 0.45 * Math.sin(x * 0.6 + Math.sin(z * 0.7)));
  return tint(mix(soil, path, blend(road(x, z) + (k - 0.5) * 0.4)), 0.88 + 0.2 * k);
}
/** หินเล็กกระจายนอกทางและนอกอาคาร */
function scatter(b) {
  const built = [...BUILDINGS, ...PROPS].map(box), covered = (x, z) => built.some(o => Math.abs(x - o.x) < o.w / 2 + 0.3 && Math.abs(z - o.z) < o.d / 2 + 0.3);
  const { x0, x1, z0, z1 } = MARKET.bounds;
  for (let i = 0; i < 700; i++) {
    const x = x0 + noise(i, 9) * (x1 - x0), z = z0 + noise(8, i) * (z1 - z0);
    if (road(x, z) < 0.3 || covered(x, z)) continue;
    b.lump({ x, y: height(x, z), z }, 0.14, 0.1, stone, i);
  }
}

export function scenes(v, S, g, art) {
  const { x0, x1, z0, z1 } = MARKET.bounds, ground = new Bucket();
  terrain(ground, { x0: x0 - 4, x1: x1 + 4, z0: z0 - 4, z1: z1 + 4, height, color: colorAt }); scatter(ground);
  v.put('ground', ground, { cast: false });
  v.put('town', buildings(art), { mat: v.seeThrough(1.1) }); v.put('yard', props(art));
  v.cam.pitch = MARKET.cam.pitch; v.cam.dist = MARKET.cam.dist;
  const finds = () => v.put('finds', pickups(art, S, g.sites[S.id].got));
  finds();
  return { finds, update() {} };
}
