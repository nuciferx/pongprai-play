// forestGrassGeo.js — กอหญ้า 3 มิติสร้างด้วยโค้ด (ทดลองเทียบกับแผ่นภาพ · เปิดด้วย ?grass=3d)
// ใบ = แถบเรียวปลายแหลม ทึบ (ไม่ใช้ alphaTest) สีไล่จากโคนเข้มถึงปลายฟาง · สูง 0..1 กว้างรวมราว 1 ให้ pose เดิมคุมขนาด
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { makeRng } from 'quad/grid.js';
import { GRASS_LOOK } from './config.js';

const BASE = new Color('#354628'), MID = [new Color('#708f40'), new Color('#8ca546')], TIP = [new Color('#c2cb60'), new Color('#e1ce79')];

/** ใบหนึ่ง : ต่อจุดและสามเหลี่ยมลง out · segments ท่อน (ท่อนปลายเป็นสามเหลี่ยมเดียว) */
function blade(out, rng, i, segments) {
  const turn = rng() * Math.PI * 2, foot = rng() * 0.16, tall = 0.62 + rng() * 0.38, lean = 0.18 + rng() * 0.34;
  const width = GRASS_LOOK.width * (0.8 + rng() * 0.4), dx = Math.cos(turn), dz = Math.sin(turn), first = out.pos.length / 3;
  const mid = MID[i % 2], tip = TIP[i % 3 ? 0 : 1];
  for (let s = 0; s <= segments; s++) {
    const t = s / segments, half = s === segments ? 0 : width * (1 - t * 0.85) / 2;
    const out2 = foot + lean * t * t, x = dx * out2, z = dz * out2, y = tall * t;
    const c = t < 0.66 ? BASE.clone().lerp(mid, t / 0.66) : mid.clone().lerp(tip, (t - 0.66) / 0.34);
    for (const side of s === segments ? [0] : [-1, 1]) {
      out.pos.push(x - dz * half * side, y, z + dx * half * side); out.col.push(c.r, c.g, c.b);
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
  const rng = makeRng(seed), out = { pos: [], col: [], idx: [] };
  for (let i = 0; i < blades; i++) blade(out, rng, i, segments);
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(out.pos, 3));
  geo.setAttribute('color', new Float32BufferAttribute(out.col, 3));
  geo.setIndex(out.idx);
  return geo;
}
