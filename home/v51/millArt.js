// หุบสนและโรงสีหิน : พื้น ลำธาร ต้นสน หญ้า หิน (โค้ด) + อาคารและของประกอบจาก Blender (millModels.js)
import { Bucket, rgb, tint, mix, noise } from 'quad/mesh.js';
import { MILL, bend, height } from './millPlan.js';
import { buildings, pickups, props } from './millModels.js';

const { bank, bridge, water, hall, houses } = MILL;
const p = (x, y, z) => ({ x, y, z });
const bark = rgb('#563c2d'), pine = rgb('#39634c'), moss = rgb('#89974d');
const grass = rgb('#a2ac65'), dirt = rgb('#c7a374'), stone = rgb('#999584'), bed = rgb('#608783');
const foam = rgb('#c6ece4'), pool = rgb('#43abc1');
const CAM = { pitch: 0.4, dist: 12 };

/** ระยะถึงทางเดินดิน : ทางข้ามสะพาน ลานหน้าโรงสี ลานกลางบ้าน */
function path(x, z) {
  const track = bridge + Math.sin(x * 0.82) * 0.18;
  const yard = Math.hypot((x - hall.x) * 0.7, z - hall.z - 2.3) - 1.5;
  const home = Math.hypot((x - (houses[0].x + houses[1].x) / 2) * 0.6, z - 2.1) - 1.8;
  return Math.min(Math.abs(z - track) - 0.25, yard, home);
}
function terrain(b) {
  const point = (i, j) => {
    const z = j * 0.5 + 0.22 * noise(i, j), x = i * 0.5 + bend(z) + (noise(j, i) - 0.5) * 0.18;
    const y = height(x, z), k = noise(i * 3, j);
    const green = mix(grass, moss, 0.5 + 0.45 * Math.sin(x + Math.sin(z)));
    const soil = mix(green, dirt, Math.min(1, Math.max(0, 2.2 - path(x, z) * 1.8 + k - 0.5)));
    const c = Math.abs(x - bend(z)) < bank ? mix(bed, stone, k) : soil;
    return { v: p(x, y, z), c: tint(c, 0.85 + 0.22 * k) };
  };
  const face = (a, d, e) => b.tri(a.v, d.v, e.v, a.c, d.c, e.c);
  const row = j => Array.from({ length: 109 }, (_, i) => point(i - 54, j));
  let prev = row(-54);
  for (let j = -53; j <= 54; j++) {
    const next = row(j);
    for (let i = 1; i < next.length; i++) {
      face(prev[i - 1], next[i - 1], next[i]); face(prev[i - 1], next[i], prev[i]);
    }
    prev = next;
  }
}
function scatter(b) {
  for (let i = 0; i < 3400; i++) {
    const x = noise(i, 9) * 40 - 20, z = noise(8, i) * 40 - 20, k = noise(i, 3);
    if (Math.abs(x - bend(z)) < bank || path(x, z) < 1.2) continue;
    const y = height(x, z);
    if (k < 0.07) b.lump(p(x, y, z), 0.18, 0.13, stone, i);
    else for (let j = -1; j <= 1; j++) {
      b.tri(p(x - 0.035, y - 0.02, z), p(x + 0.032, y - 0.02, z), p(x + j * 0.11, y + k * 0.17, z + 0.07), tint(moss, 0.7 + k));
    }
  }
  for (let i = 0; i < 460; i++) {
    const z = noise(i, 13) * 48 - 24, x = bend(z) + (noise(7, i) - 0.5) * bank * 2.05;
    const r = 0.08 + noise(i, 2) ** 3 * 0.3;
    if (x > 0.3 && z > -2 && z < 0.6) continue;
    b.lump(p(x, height(x, z) - 0.03, z), r, r * 0.83, tint(stone, 0.55 + noise(i)), i);
  }
}
function brook(v) {
  const surface = new Bucket(), streaks = new Bucket(), mat = v.solid.clone();
  Object.assign(mat, { transparent: true, opacity: 0.57, depthWrite: false, roughness: 0.42 });
  const edge = (z, s) => p(bend(z) + s * bank, water, z);
  for (let z = -27; z < 27; z++) {
    surface.quad(edge(z, -1), edge(z + 1, -1), edge(z + 1, 1), edge(z, 1), pool);
  }
  const stream = v.put('stream', surface, { cast: false, mat });
  const ripples = Array.from({ length: 220 }, (_, i) => {
    const x = (noise(i, 1) - 0.5) * bank * 1.9, z = noise(i, 8) * 54, w = 0.01 + noise(i) * 0.018;
    const length = 0.08 + noise(2, i) * 0.35;
    streaks.quad(p(-w, 0, 0), p(-w, 0, length), p(w, 0, length), p(w, 0, 0), i % 3 ? pool : foam);
    return { x, z, speed: 1.1 - Math.abs(x) * 0.33 };
  });
  const glints = v.put('glints', streaks, { cast: false });
  glints.frustumCulled = false;
  const pos = glints.geometry.attributes.position;
  return t => {
    stream.position.y = Math.sin(t * 2) * 0.009;
    glints.position.y = water + stream.position.y + 0.018;
    ripples.forEach((r, i) => {
      const z = (r.z + t * r.speed) % 54 - 27, x = bend(z) + r.x;
      for (let j = i * 6; j < i * 6 + 6; j++) pos.setXYZ(j, x + streaks.pos[j * 3], 0, z + streaks.pos[j * 3 + 2]);
    });
    pos.needsUpdate = true;
  };
}
/** ต้นสน : ลำต้น 0.32 (≈0.7 ม.) สูงรวม ≈ size × 1.06 หน่วย (8–12 ม.) */
function grove(b, trees) {
  for (const { x, z, size } of trees) {
    const y = height(x, z), c = tint(pine, 0.78 + noise(x, z) * 0.4);
    b.box(p(x, y - 0.2, z), 0.32, size * 0.8, 0.32, bark, x);
    for (let i = 0; i < 3; i++) {
      b.cone(p(x, y + size * (0.31 + 0.17 * i), z), size * (0.26 - 0.046 * i), size * 0.41, 8, tint(c, 0.82 + 0.24 * i), i + x);
    }
  }
}

export function scenes(v, S, g, art) {
  const ground = new Bucket(), tall = new Bucket();
  terrain(ground); scatter(ground); grove(tall, S.trees);
  v.put('valley', ground, { cast: false }); v.put('pines', tall, { mat: v.seeThrough(1.1) });
  v.put('timber', props(art)); v.put('village', buildings(art), { mat: v.seeThrough(1.1) });
  const flow = brook(v);
  const finds = () => v.put('finds', pickups(art, S, g.sites[S.id].got));
  finds();
  v.cam.pitch = CAM.pitch; v.cam.dist = CAM.dist;
  return { finds, update(dt, t) { flow(t); } };
}
