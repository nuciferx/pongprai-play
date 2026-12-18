// ground.js — พื้นดินของที่ดิน : หญ้าแห้งกลายเป็นเขียวเมื่อถาง ทางดิน ตลิ่ง และผิวน้ำ
import { BufferGeometry, CircleGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial } from 'three';
import { inQuad, mix, noise, rgb, tint } from 'quad/mesh.js';
import { ramp, soft } from 'quad/relief.js';
import { LAND, PLACE } from './config.js';
import { height } from './plot.js';

const DRY = rgb('#A99A5B'), LUSH = rgb('#78A64F'), LUSH2 = rgb('#8DB05B'), DIRT = rgb('#C4A873'), SAND = rgb('#CDB27C'), MUD = rgb('#6E6A4E'), EARTH = rgb('#8B6A44'), HILL = rgb('#6E9447');
const N = 2, SMALL = 6 * N * N;   // จุดต่อช่อง
const YARDS = [[PLACE.house, 2.1, 2.9], [PLACE.shed, 1.2, 2], [PLACE.fire, 0.8, 1.7], [PLACE.pump, 0.5, 1.3], [PLACE.car, 0.6, 1.5]];

/** พื้นทั้งผืนก้อนเดียว · lush(cell) → 0 รก … 1 เขียว · paint(cells) ทาสีใหม่เฉพาะช่องที่เปลี่ยน */
export function createGround(scene, P, mat, lush) {
  const { grid } = P, pos = [], col = new Float32Array(grid.cells.length * SMALL * 3), fresh = new Float32Array(grid.verts.length), bed = new Set(P.bed);
  const corner = (v) => { const cs = grid.around[v]; return cs.reduce((s, c) => s + lush(c), 0) / cs.length; };
  grid.verts.forEach((_, v) => { fresh[v] = corner(v); });
  const spots = [];
  grid.cells.forEach((q) => {
    const p = q.map((v) => ({ ...grid.verts[v], y: 0 }));
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const at = (a, b) => { const g = inQuad(p, a / N, b / N); return { x: g.x, y: height(g.x, g.z), z: g.z, u: a / N, v: b / N }; };
      const g = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      for (const t of [0, 1, 2, 0, 2, 3]) { pos.push(g[t].x, g[t].y, g[t].z); spots.push(g[t]); }
    }
  });
  const base = spots.map((s) => fixed(s, P));   // สีที่ไม่ขึ้นกับการถาง : { color, k } k = ส่วนที่ทับสีหญ้า
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
  const color = geo.getAttribute('color');
  const paintCell = (c) => {
    const f = grid.cells[c].map((v) => fresh[v]), own = bed.has(c) ? EARTH : null;
    for (let i = c * SMALL; i < (c + 1) * SMALL; i++) {
      const s = spots[i], L = (f[0] * (1 - s.u) + f[1] * s.u) * (1 - s.v) + (f[3] * (1 - s.u) + f[2] * s.u) * s.v, tri = Math.floor(i / 3);
      const grass = mix(DRY, mix(LUSH, LUSH2, soft(s.x * 0.5, s.z * 0.5, 2)), L), b = base[i], land = mix(own ? mix(grass, own, 0.35 + 0.4 * L) : grass, b.color, b.k), n = 0.94 + 0.12 * noise(tri, 3);
      color.setXYZ(i, land[0] * n, land[1] * n, land[2] * n);
    }
  };
  grid.cells.forEach((_, c) => paintCell(c));
  const mesh = new Mesh(geo, mat);
  mesh.receiveShadow = true; scene.add(mesh);
  return {
    mesh,
    paint(cells) {
      const verts = new Set(cells.flatMap((c) => grid.cells[c])), touched = new Set([...verts].flatMap((v) => grid.around[v]));
      for (const v of verts) fresh[v] = corner(v);
      for (const c of touched) paintCell(c);
      color.needsUpdate = true;
    },
  };
}
/** ทาง ลานหน้าบ้าน ตลิ่ง เนินนอกรั้ว */
function fixed(s, P) {
  const path = ramp(0.78, 0.42, P.pathOf(s) + 0.35 * (soft(s.x * 1.4, s.z * 1.4, 4) - 0.5));
  const yard = Math.max(...YARDS.map(([p, a, b]) => ramp(b, a, Math.hypot(s.x - p.x, s.z - p.z) + 0.8 * (soft(s.x, s.z, 8) - 0.5))));
  if (s.y < -0.08) return { color: mix(SAND, MUD, ramp(-0.3, -0.7, s.y)), k: ramp(-0.08, -0.2, s.y) };
  const out = ramp(LAND.plot + 0.3, LAND.plot + 1.6, Math.max(Math.abs(s.x), Math.abs(s.z))), k = Math.max(path, yard * 0.8);
  return out > k ? { color: HILL, k: out } : { color: tint(DIRT, 0.95), k };
}

/** ผิวบ่อ : จานแบนกระเพื่อมเบา ๆ ขอบซ่อนใต้ตลิ่ง */
export function createWater(scene) {
  const g = new CircleGeometry(PLACE.pond.r + 0.5, 30, 0, Math.PI * 2).toNonIndexed(), p = g.getAttribute('position'), cols = [], deep = rgb('#2F8796'), pale = rgb('#86CFC2');
  g.rotateX(-Math.PI / 2);
  for (let i = 0; i < p.count; i++) cols.push(...mix(deep, pale, ramp(1.2, 3.4, Math.hypot(p.getX(i), p.getZ(i)))));
  g.setAttribute('color', new Float32BufferAttribute(cols, 3)); g.computeVertexNormals();
  const mesh = new Mesh(g, new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.18, metalness: 0.05, transparent: true, opacity: 0.86 }));
  mesh.position.set(PLACE.pond.x, LAND.waterY, PLACE.pond.z); mesh.receiveShadow = true; scene.add(mesh);
  return { update(t) { mesh.position.y = LAND.waterY + Math.sin(t * 1.1) * 0.012; mesh.rotation.y = Math.sin(t * 0.13) * 0.2; } };
}
