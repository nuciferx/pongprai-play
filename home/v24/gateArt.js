// ลานหน้าประตู Ravenmouth : พื้น ทางดิน ต้นสนรอบนอก หญ้าและหิน (โค้ด) + อาคารและของประกอบจาก gateModels.js
import { Bucket, rgb, tint, mix, noise } from 'quad/mesh.js';
import { GATE, HERD, ROADS, height, solids, wallX } from './gatePlan.js';
import { createHerd } from './animals3d.js';
import { buildings, pickups, props } from './gateModels.js';

const p = (x, y, z) => ({ x, y, z });
const bark = rgb('#563c2d'), pine = rgb('#39634c'), moss = rgb('#89974d');
const grass = rgb('#a2ac65'), dirt = rgb('#c7a374'), mud = rgb('#8a6c4c'), stone = rgb('#999584'), city = rgb('#a89a80');

/** ระยะจากขอบทาง (ติดลบ = อยู่บนทาง) */
function fromRoad({ points, width }, x, z) {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - a.x - dx * t, z - a.z - dz * t));
  }
  return best - width / 2;
}
const road = (x, z) => Math.min(fromRoad(ROADS.main, x, z), fromRoad(ROADS.loop, x, z));
const blend = d => Math.min(1, Math.max(0, 0.6 - d * 1.6));

function colorAt(x, z, k) {
  const green = mix(grass, moss, 0.5 + 0.45 * Math.sin(x * 0.6 + Math.sin(z * 0.7)));
  const base = x > wallX(z) ? mix(green, city, 0.7) : green;
  const soil = mix(base, dirt, blend(road(x, z) + (k - 0.5) * 0.4));
  return tint(mix(soil, mud, blend(fromRoad(ROADS.mud, x, z) + (k - 0.5) * 0.9)), 0.88 + 0.2 * k);
}
function terrain(b) {
  const point = (i, j) => {
    const x = i * 0.5 + (noise(j, i) - 0.5) * 0.16, z = j * 0.5 + (noise(i, j) - 0.5) * 0.16;
    return { v: p(x, height(x, z), z), c: colorAt(x, z, noise(i * 3, j)) };
  };
  const face = (a, d, e) => b.tri(a.v, d.v, e.v, a.c, d.c, e.c);
  const row = j => Array.from({ length: 121 }, (_, i) => point(i - 60, j));
  let prev = row(-56);
  for (let j = -55; j <= 56; j++) {
    const next = row(j);
    for (let i = 1; i < next.length; i++) {
      face(prev[i - 1], next[i - 1], next[i]); face(prev[i - 1], next[i], prev[i]);
    }
    prev = next;
  }
}
function tuft(b, x, z, k) {
  const y = height(x, z);
  for (let j = -1; j <= 1; j++) {
    b.tri(p(x - 0.035, y - 0.02, z), p(x + 0.032, y - 0.02, z), p(x + j * 0.11, y + k * 0.17, z + 0.07), tint(moss, 0.7 + k));
  }
}
function scatter(b) {
  const built = solids(), covered = (x, z) => built.some(o => Math.abs(x - o.x) < o.w / 2 && Math.abs(z - o.z) < o.d / 2);
  for (let i = 0; i < 3600; i++) {
    const x = noise(i, 9) * 52 - 26, z = noise(8, i) * 48 - 24, k = noise(i, 3);
    if (road(x, z) < 0.25 || covered(x, z)) continue;
    if (k < 0.05) b.lump(p(x, height(x, z), z), 0.16, 0.11, stone, i);
    else tuft(b, x, z, k);
  }
}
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
  v.put('ground', ground, { cast: false }); v.put('pines', tall, { mat: v.seeThrough(1.1) });
  v.put('yard', props(art)); v.put('works', buildings(art), { mat: v.seeThrough(1.1) });
  const finds = () => v.put('finds', pickups(art, S, g.sites[S.id].got));
  finds();
  v.cam.pitch = GATE.cam.pitch; v.cam.dist = GATE.cam.dist;
  // วัวจริงโหลดได้เมื่อไรก็เอาตัวกล่อง gate_ox ออก (ยังเก็บไว้เป็นตัวสำรองเมื่อโหลดไม่ได้)
  const herd = createHerd(v.scene, HERD, { height });
  herd.ready.then((ok) => { if (ok.cow) v.put('yard', props(art, new Set(['gate_ox']))); });
  return { finds, update: (dt) => herd.update(dt) };
}
