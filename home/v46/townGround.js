// townGround.js — พื้นของแผนที่ย่อยในเมือง (ประตู ตลาด) : ระยะจากทาง ผสมสีทาง ตาข่ายพื้น 0.5 หน่วย ใช้ร่วม gateArt.js marketArt.js
import { noise } from 'quad/mesh.js';

const p = (x, y, z) => ({ x, y, z });
const STEP = 0.5, JIT = 0.16;

/** ระยะจากขอบทาง (ติดลบ = อยู่บนทาง) · line = { points, width } */
export function fromRoad({ points, width }, x, z) {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - a.x - dx * t, z - a.z - dz * t));
  }
  return best - width / 2;
}
/** น้ำหนักสีทาง 0–1 จากระยะ d */
export const blend = (d) => Math.min(1, Math.max(0, 0.6 - d * 1.6));

/** ปูพื้นช่วง x0–x1, z0–z1 (หน่วยเกม) ด้วยสามเหลี่ยมสีต่อจุด · color(x, z, k) → rgb */
export function terrain(b, { x0, x1, z0, z1, height, color }) {
  const point = (i, j) => {
    const x = i * STEP + (noise(j, i) - 0.5) * JIT, z = j * STEP + (noise(i, j) - 0.5) * JIT;
    return { v: p(x, height(x, z), z), c: color(x, z, noise(i * 3, j)) };
  };
  const face = (a, d, e) => b.tri(a.v, d.v, e.v, a.c, d.c, e.c);
  const i0 = Math.floor(x0 / STEP), i1 = Math.ceil(x1 / STEP), j0 = Math.floor(z0 / STEP), j1 = Math.ceil(z1 / STEP);
  const row = (j) => Array.from({ length: i1 - i0 + 1 }, (_, i) => point(i + i0, j));
  let prev = row(j0);
  for (let j = j0 + 1; j <= j1; j++) {
    const next = row(j);
    for (let i = 1; i < next.length; i++) { face(prev[i - 1], next[i - 1], next[i]); face(prev[i - 1], next[i], prev[i]); }
    prev = next;
  }
}

/** ดันตัวเรา p (วงรัศมี r) ออกจากกล่อง b = { x, z, w, d } */
export function repel(p, b, r) {
  const dx = p.x - b.x, dz = p.z - b.z;
  const a = b.w / 2 + r - Math.abs(dx), c = b.d / 2 + r - Math.abs(dz);
  if (a <= 0 || c <= 0) return;
  if (a < c) p.x += Math.sign(dx || 1) * a;
  else p.z += Math.sign(dz || 1) * c;
}
