// valleyGround.js — ผืนดินของแผนที่ใหญ่ : แบ่งแผ่น ใกล้ละเอียด ไกลหยาบ สร้างเมื่อเดินถึง · ลายพื้นและสีหญ้าชุดเดียวกับทุ่งรอยเท้า
import { BufferAttribute, BufferGeometry, Mesh, Sphere } from 'three';
import { mix, rgb, tint } from 'quad/mesh.js';
import { ramp, soft } from 'quad/relief.js';
import { VALLEY_COLOR as C, VALLEY_GROUND as G, VALLEY_LANE as LANE } from './configValley.js';
import { valleyFloor } from './valleyFloor.js';
import { outside } from './marketPlan.js';
import { GRID, WILD, landY, tilt } from './valleyLand.js';
import { laneAt, toMarket, waterAt } from './valleyPlan.js';
import { cover } from './valleyWoods.js';

const INK = Object.fromEntries(['meadow', 'high', 'city', 'bank', 'bed', 'woods'].map((k) => [k, rgb(C[k])])), GRASS = C.grass.map(rgb), ROCK = C.rock.map(rgb);
const TOWN = Object.freeze({ x0: 32, x1: 70, z0: 4, z1: 42 });   // ในกำแพง (พิกัดเมือง)

/** ดินย่ำในกำแพงเมือง 0–1 */
function cityOf(x, z) {
  if (WILD) return 0;
  const [mx, mz] = toMarket(x, z), X = mx + 32, Z = mz + 25;
  if (X < TOWN.x0 - 2 || X > TOWN.x1 || Z < TOWN.z0 || Z > TOWN.z1) return 0;
  return ramp(0.5, -1.5, X > 60 ? 6 - Z : outside(mx, mz)) * (1 - 0.6 * soft(x * 0.45, z * 0.45, 57));
}
/** สีหญ้า หิน และตลิ่งต่อจุดยอด (ทางดินผสมในเชดเดอร์) */
function colorAt(x, z, y, slope) {
  const n = soft(x, z, 7), edge = (n - 0.5) * 0.5;
  let c = mix(GRASS[0], GRASS[1], soft(x * 0.3, z * 0.3, 17));
  c = mix(c, INK.meadow, 0.7 * ramp(0.4, 0.75, soft(x * 0.05, z * 0.05, 23)));
  c = mix(c, INK.high, 0.8 * ramp(...C.highFrom, y + edge * 6));
  c = mix(c, INK.woods, 0.75 * Math.min(1, cover(x, z) * 1.5));   // พื้นใต้ร่มไม้เข้มลง ให้ป่าไกลดูทึบ
  const city = cityOf(x, z); if (city) c = mix(c, INK.city, city);
  c = mix(c, mix(ROCK[0], ROCK[1], soft(x * 0.6, z * 0.6, 31)), 0.9 * ramp(...C.rockFrom, slope + edge * 0.4));
  const w = waterAt(x, z);
  if (w) c = mix(c, mix(INK.bank, INK.bed, ramp(0.1, -0.7, w.edge)), ramp(C.bankWide, 0.3, w.edge + edge * 1.4));
  return tint(c, 0.9 + n * 0.2);
}

/** ลำดับสามเหลี่ยมของแผ่น n×n ช่อง + ขอบห้อย · ใช้ร่วมทุกแผ่นที่ละเอียดเท่ากัน */
function indexOf(n) {
  const side = n + 1, at = (i, j) => j * side + i, out = [], rim = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) out.push(at(i, j), at(i + 1, j + 1), at(i + 1, j), at(i, j), at(i, j + 1), at(i + 1, j + 1));
  for (let i = 0; i < n; i++) rim.push(at(i, 0));
  for (let j = 0; j < n; j++) rim.push(at(n, j));
  for (let i = n; i > 0; i--) rim.push(at(i, n));
  for (let j = n; j > 0; j--) rim.push(at(0, j));
  const low = side * side;
  rim.forEach((a, k) => { const m = (k + 1) % rim.length, b = rim[m]; out.push(a, b, low + k, b, low + m, low + k); });
  return { rim, index: new BufferAttribute(new Uint16Array(out), 1) };
}
const shapes = new Map(), shapeOf = (n) => { if (!shapes.has(n)) shapes.set(n, indexOf(n)); return shapes.get(n); };

/** รูปแผ่น (a, b) ที่ช่องละ cell ช่องตาราง */
function build(a, b, cell) {
  const n = G.cells / cell, { rim, index } = shapeOf(n), side = n + 1, total = side * side + rim.length, d = GRID.step * cell;
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3), lane = new Float32Array(total * 2);
  const x0 = GRID.x0 + a * G.cells * GRID.step, z0 = GRID.z0 + b * G.cells * GRID.step;
  for (let j = 0, k = 0; j < side; j++) for (let i = 0; i < side; i++, k++) {
    const x = x0 + i * d, z = z0 + j * d, y = landY(x, z), [gx, gz] = tilt(x, z), l = Math.hypot(gx, 1, gz), c = colorAt(x, z, y, Math.hypot(gx, gz)), way = laneAt(x, z);
    pos.set([x, y, z], k * 3); nor.set([-gx / l, 1 / l, -gz / l], k * 3); col.set(c, k * 3); lane.set(way ? [way.edge, way.off * way.side] : [LANE.away, LANE.away], k * 2);
  }
  rim.forEach((from, i) => {
    const to = side * side + i;
    for (const [arr, w] of [[pos, 3], [nor, 3], [col, 3], [lane, 2]]) arr.copyWithin(to * w, from * w, from * w + w);
    pos[to * 3 + 1] -= G.skirt;
  });
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3)); geo.setAttribute('normal', new BufferAttribute(nor, 3)); geo.setAttribute('color', new BufferAttribute(col, 3)); geo.setAttribute('aLane', new BufferAttribute(lane, 2));
  geo.setIndex(index); geo.boundingSphere = new Sphere(); geo.computeBoundingSphere();
  return geo;
}

/** dress(วัสดุ) = ทับลายพื้น (แผนที่สุ่มใช้ลายทุนดรา) → { update(at) } : เลือกความละเอียดตามระยะจากตัวเรา · hold = ระยะกันสลับไปมา */
export function createValleyGround(v, at, dress = (mat) => mat) {
  const mat = dress(valleyFloor(v)), size = G.cells * GRID.step, tiles = [];
  for (let b = 0; b < (GRID.nz - 1) / G.cells; b++) for (let a = 0; a < (GRID.nx - 1) / G.cells; a++) tiles.push({ a, b, x: GRID.x0 + a * size, z: GRID.z0 + b * size, geo: new Map(), level: -1, mesh: null });
  const far = (t, p) => Math.hypot(Math.max(0, t.x - p.x, p.x - t.x - size), Math.max(0, t.z - p.z, p.z - t.z - size));
  const want = (t, p) => { const d = far(t, p); return G.detail.findIndex(([reach], i) => d <= reach + (t.level >= 0 && i >= t.level ? G.hold : 0)); };
  function show(t, level) {
    const cell = G.detail[level][1];
    if (!t.geo.has(level)) t.geo.set(level, build(t.a, t.b, cell));
    if (!t.mesh) { t.mesh = new Mesh(t.geo.get(level), mat); t.mesh.receiveShadow = true; t.mesh.name = 'valleyGround'; v.scene.add(t.mesh); }
    t.mesh.geometry = t.geo.get(level); t.level = level;
    if (t.geo.size > 2) for (const [k, g] of t.geo) if (k < level) { g.dispose(); t.geo.delete(k); }   // เดินจากมาแล้ว : คืนแผ่นละเอียด
  }
  for (const t of tiles) show(t, want(t, at));
  return {
    update(p) {
      let left = G.perFrame;
      const todo = tiles.map((t) => ({ t, level: want(t, p) })).filter((o) => o.level !== o.t.level).sort((m, n) => far(m.t, p) - far(n.t, p));
      for (const { t, level } of todo) { const ready = t.geo.has(level); if (!ready && left-- <= 0) break; show(t, level); }
    },
  };
}
