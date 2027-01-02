// valleyPlant.js — ต้นไม้เสริมของแผนที่ใหญ่ : ต้นเดี่ยวและกลุ่มกลางทุ่ง แนวข้างทาง พุ่มชายป่า ไม้ริมน้ำ · ตรรกะล้วน ใช้ตัวสุ่มของตัวเอง
import { makeRng } from 'quad/grid.js';
import { soft } from 'quad/relief.js';
import { VALLEY_PLANT as P } from './configMeadow.js';
import { UNIT, VALLEY_TREES as T } from './configValley.js';
import { GRID, SHIFT, TRACKS, landY, tilt } from './valleyLand.js';
import { laneAt, waterAt } from './valleyPlan.js';

const BIN = 3, keyOf = (x, z) => `${Math.floor(x / BIN)},${Math.floor(z / BIN)}`;
/** สมุดตำแหน่งต้นที่ปลูกแล้ว : ห่างกันพอไหม */
function book(trees) {
  const bins = new Map(), add = (t) => { const k = keyOf(t.x, t.z); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(t); };
  trees.forEach(add);
  const clash = (x, z, r) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if ((bins.get(keyOf(x + i * BIN, z + j * BIN)) ?? []).some((t) => Math.hypot(t.x - x, t.z - z) < r)) return true; return false; };
  return { add, clash };
}
const pick = (mix, k) => { let left = k; for (const [id, share] of mix) if ((left -= share) < 0) return id; return mix.at(-1)[0]; };
const span = ([a, b], k) => a + (b - a) * k;

/** ช่องตารางทั่วแผนที่ สุ่มจุดในช่อง */
function each(rng, gap, visit) {
  const x1 = GRID.x0 + (GRID.nx - 1) * GRID.step - 1, z1 = GRID.z0 + (GRID.nz - 1) * GRID.step - 1;
  for (let gz = GRID.z0 + 1; gz < z1; gz += gap) for (let gx = GRID.x0 + 1; gx < x1; gx += gap) visit(gx + rng() * gap, gz + rng() * gap, rng());
}
/** site = { cover(x,z) ความทึบป่าเดิม, free(x,z) ปลูกได้, open(x,z) เขตที่ต้องโล่ง } · trees = ป่าเดิม → รายการต้นที่เพิ่ม */
export function plantMore(trees, site) {
  const rng = makeRng(P.seed + SHIFT), seen = book(trees), out = [];
  function put(x, z, mix) {
    const id = pick(mix, rng()), size = span(T.size, rng()), yaw = rng() * Math.PI * 2, shade = 0.86 + rng() * 0.28, way = laneAt(x, z), K = T.kinds[id];
    if (!site.free(x, z) || Math.hypot(...tilt(x, z)) > P.steep || (way && way.edge < P.clear) || seen.clash(x, z, P.apart)) return;
    const t = { x, y: landY(x, z), z, id, h: K.h * UNIT * size, yaw, shade, r: K.r }; seen.add(t); out.push(t);
  }
  const { lone: L, road: R, edge: E, bank: B } = P;
  each(rng, L.gap, (x, z, luck) => {
    if (luck > L.chance || site.cover(x, z) > P.calm || site.open(x, z)) return;
    put(x, z, L.mix); if (rng() > L.group) return;
    for (let k = Math.round(span(L.more, rng())); k > 0; k--) { const a = rng() * 6.28, r = span(L.spread, rng()); put(x + Math.cos(a) * r, z + Math.sin(a) * r, L.mix); }
  });
  for (const { points } of TRACKS) for (const side of [-1, 1]) {
    let left = R.step;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i], l = Math.hypot(b.x - a.x, b.z - a.z); if ((left -= l) > 0 || !l) continue; left = R.step * (0.6 + 0.8 * rng());
      const off = 1.15 + span(R.side, rng()), x = b.x - (b.z - a.z) / l * side * off, z = b.z + (b.x - a.x) / l * side * off;
      if (soft(x * R.wave, z * R.wave, 91 + side) > R.fill && !site.open(x, z)) put(x, z, R.mix);
    }
  }
  each(rng, E.gap, (x, z, luck) => { const c = site.cover(x, z); if (c > E.cover[0] && c < E.cover[1] && luck < E.chance) put(x, z, E.mix); });
  each(rng, B.gap, (x, z, luck) => { const w = waterAt(x, z); if (w && w.edge < B.reach && luck < B.chance) put(x, z, B.mix); });
  return out;
}
