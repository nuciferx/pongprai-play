// valleyRocksView.js — ภาพหินริมทาง : ก้อนเหลี่ยมสามทรง วาดรวมเป็นชุด จมดินบางส่วน บนก้อนมีตะไคร่จาง ๆ · ที่ตั้งอยู่ใน valleyPower.js
import { Color, Float32BufferAttribute, IcosahedronGeometry, InstancedMesh, MeshLambertMaterial, Object3D } from 'three';
import { makeRng } from 'quad/grid.js';
import { RELIC_ROCK as R } from './configRelics.js';
import { UNIT } from './configValley.js';
import { height } from './valleyPlan.js';
import { ROCKS } from './valleyPower.js';

const INK = R.ink.map((c) => new Color(c)), SHAPES = 3;
/** ก้อนรัศมีราว 1 : บิดมุมให้ไม่กลม มุมเดียวกันขยับเท่ากัน · หน้าบนอมตะไคร่ */
function lump(seed) {
  const rng = makeRng(seed), geo = new IcosahedronGeometry(1, 1), p = geo.attributes.position, moved = new Map(), col = new Float32Array(p.count * 3), c = new Color();
  for (let i = 0; i < p.count; i++) {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map((n) => n.toFixed(2)).join(); if (!moved.has(key)) moved.set(key, 0.74 + rng() * 0.42);
    const k = moved.get(key); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  geo.computeVertexNormals();
  for (let i = 0; i < p.count; i += 3) { c.copy(INK[0]).lerp(INK[1], rng()); if (geo.attributes.normal.getY(i) > 0.55) c.lerp(INK[2], 0.15 + rng() * 0.45); for (let j = 0; j < 3; j++) c.toArray(col, (i + j) * 3); }
  geo.setAttribute('color', new Float32BufferAttribute(col, 3)); return geo;
}
/** dress = ต่อเติมวัสดุ (หิมะเกาะในแผนที่สุ่ม) */
export function createRocks(v, dress = (mat) => mat) {
  const mat = dress(new MeshLambertMaterial({ vertexColors: true })), at = new Object3D(), shade = new Color();
  for (let s = 0; s < SHAPES; s++) {
    const list = ROCKS.filter((_, i) => i % SHAPES === s), mesh = new InstancedMesh(lump(R.seed + s), mat, list.length);
    list.forEach((o, i) => {
      const x = o.x * UNIT, z = o.z * UNIT, r = o.r * UNIT;
      at.position.set(x, height(x, z) + r * o.flat * (1 - 2 * R.sink), z); at.rotation.y = o.yaw; at.scale.set(r * 1.15, r * o.flat, r); at.updateMatrix(); mesh.setMatrixAt(i, at.matrix); mesh.setColorAt(i, shade.setScalar(0.85 + 0.3 * o.shade));
    });
    mesh.name = 'relicRocks'; mesh.castShadow = mesh.receiveShadow = true; v.scene.add(mesh);
  }
}
