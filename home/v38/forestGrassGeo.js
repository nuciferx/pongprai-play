// forestGrassGeo.js — กอหญ้า 3 มิติสร้างด้วยโค้ด (แบบหลักของป่า · หญ้าเตี้ยราวเข่า แน่น)
// ใบ = แถบเรียวปลายแหลม ทึบ (ไม่ใช้ alphaTest) สีไล่จากโคนเข้มถึงปลายฟาง · สูง 0..1 กว้างรวมราว 1 ให้ pose เดิมคุมขนาด
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { makeRng } from 'quad/grid.js';
import { GRASS_LOOK } from './config.js';

const BASE = new Color('#354628'), MID = [new Color('#708f40'), new Color('#8ca546')], TIP = [new Color('#c2cb60'), new Color('#e1ce79')];

/** ใบหนึ่ง : ต่อจุดและสามเหลี่ยมลง out · segments ท่อน (ท่อนปลายเป็นสามเหลี่ยมเดียว) */
function blade(out, rng, i, segments) {
  const L = GRASS_LOOK, [r0, r1] = L.reach, turn = rng() * Math.PI * 2, foot = Math.sqrt(rng()) * L.foot;
  const tall = 0.72 + rng() * 0.28, lean = r0 + rng() * (r1 - r0), bend = turn + (rng() - 0.5) * 2 * L.splay;
  const face = bend + (rng() - 0.5) * 2 * L.twist, fx = Math.cos(face), fz = Math.sin(face);
  const width = L.width * out.broad * (0.8 + rng() * 0.4), first = out.pos.length / 3;
  const x0 = Math.cos(turn) * foot, z0 = Math.sin(turn) * foot, dx = Math.cos(bend), dz = Math.sin(bend);
  const mid = MID[i % 2], tip = TIP[i % 3 ? 0 : 1];
  for (let s = 0; s <= segments; s++) {
    const t = s / segments, half = s === segments ? 0 : width * (1 - t * t * 0.8) / 2;
    const x = x0 + dx * lean * t * t, z = z0 + dz * lean * t * t, y = tall * t;
    const c = t < 0.66 ? BASE.clone().lerp(mid, t / 0.66) : mid.clone().lerp(tip, (t - 0.66) / 0.34);
    for (const side of s === segments ? [0] : [-1, 1]) {
      out.pos.push(x - fz * half * side, y, z + fx * half * side); out.col.push(c.r, c.g, c.b);
    }
  }
  for (let s = 0; s < segments; s++) {
    const a = first + s * 2;
    if (s === segments - 1) out.idx.push(a, a + 1, a + 2);
    else out.idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
  }
}

/** กอหนึ่งแบบ : blades ใบ × segments ท่อน → (2×segments−1) × blades สามเหลี่ยม */
export function clump({ blades = GRASS_LOOK.blades, segments = GRASS_LOOK.segments, seed = 7 } = {}) {
  const rng = makeRng(seed), out = { pos: [], col: [], idx: [], broad: Math.sqrt(GRASS_LOOK.blades / Math.min(GRASS_LOOK.blades, Math.max(blades, 12))) };   // ใบน้อยลง → ใบกว้างขึ้น
  for (let i = 0; i < blades; i++) blade(out, rng, i, segments);
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(out.pos, 3));
  geo.setAttribute('color', new Float32BufferAttribute(out.col, 3));
  geo.setIndex(out.idx);
  return geo;
}
