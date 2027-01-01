// moodRidge.js — เงาแนวเขาที่ขอบฟ้า ตามกล้องไปทุกที่ (ไกลจนไม่ขยับ) · สีเข้มกว่าฟ้านิดเดียว จึงหม่นตามเวลาและอากาศเอง
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial } from 'three';
import { makeRng } from 'quad/grid.js';

const FOOT = [1, 1, 1, 0], PEAK = [1, 1, 1, 1], BASE = -3;   // ตีนเขาจมหายในหมอก
function ring(r, [lo, hi, , n], seed) {
  const rng = makeRng(seed), tone = [], tops = Array.from({ length: n }, () => lo + (hi - lo) * rng() ** 1.5), pos = [];
  for (let i = 0; i < n; i++) {
    const at = (k, y) => { const a = (k + (k % 2) * 0.35) / n * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
    const a = at(i, BASE), b = at(i + 1 === n ? 0 : i + 1, BASE), c = at(i, tops[i]), d = at(i + 1 === n ? 0 : i + 1, tops[(i + 1) % n]);
    pos.push(...a, ...b, ...d, ...a, ...d, ...c); tone.push(...FOOT, ...FOOT, ...PEAK, ...FOOT, ...PEAK, ...PEAK);
  }
  const geo = new BufferGeometry(); geo.setAttribute('position', new Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new Float32BufferAttribute(tone, 4));
  return geo;
}
export function createRidge(v, R) {
  const group = new Group(), at = v.camera.position; let veil = 0;
  R.rows.forEach((row, i) => {
    const mesh = new Mesh(ring(R.r - i * 4, row, 31 + i * 7), new MeshBasicMaterial({ fog: false, transparent: true, vertexColors: true, side: DoubleSide, depthWrite: false }));
    mesh.renderOrder = -2 + i; mesh.frustumCulled = false; group.add(mesh);
    mesh.onBeforeRender = () => mesh.material.color.copy(v.scene.background).multiplyScalar(row[2] + (1 - row[2]) * veil);   // หลังกลางคืนหรี่ฟ้าแล้ว
  });
  group.name = 'moodRidge'; v.scene.add(group);
  return { /** hide = พายุบังแค่ไหน 0–1 */
    update(hide) { veil = hide; group.position.set(at.x, 0, at.z); } };
}
