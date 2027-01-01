// huntingArt.js — ภาพทุ่งรอยเท้า : สะพาน รั้ว ป้าย หลักผูกม้า ของป่า และสัญญาณพงไหว · อ่านผัง S อย่างเดียว (พื้นกับน้ำ huntingGround.js · หินกับขอนไม้ huntingDecor.js)
import { DoubleSide, InstancedMesh, MeshBasicMaterial, Object3D, OctahedronGeometry } from 'three';
import { Bucket, mix, noise, rgb } from 'quad/mesh.js';
import { HUNT, HUNT_SIGNAL as SIG } from './configHunting.js';
import { find } from './forestArt.js';
import { glowPatch } from './nightGlow.js';
import { clump } from './forestGrassGeo.js';

const { stream: W } = HUNT, sides = [-1, 1];
const bark = rgb('#55392E'), wood = rgb('#916444'), pale = rgb('#B98F62'), cut = rgb('#E3BC80');
const pt = (x, y, z) => ({ x, y, z });
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/* ---------- งานไม้ : สะพาน รั้ว ป้าย ---------- */
function bridge(b, { x, z, w, d }) {
  const n = 11, step = w / n;
  for (let i = 0; i < n; i++) b.box(pt(x - w / 2 + (i + 0.5) * step, -0.08, z + 0.04 * (noise(i, z) - 0.5)), step * 0.93, 0.08, d, mix(wood, pale, noise(i, 3)), 0, mix(wood, cut, 0.3 + 0.4 * noise(i, 5)));
  for (const s of sides) {
    b.beam(pt(x - w / 2, 0.05, z + s * d / 2), pt(x + w / 2, 0.05, z + s * d / 2), 0.055, bark);
    for (const k of [-1.75, -0.6, 0.6, 1.75]) b.box(pt(x + k, -0.1, z + s * d / 2), 0.1, 0.52, 0.1, bark, 0, wood);   // ราวเตี้ย ไม่บังกล้อง
    b.beam(pt(x - w / 2 + 0.1, 0.36, z + s * d / 2), pt(x + w / 2 - 0.1, 0.36, z + s * d / 2), 0.034, wood);
    for (const k of [-1.1, 1.1]) b.box(pt(x + k, W.deep, z + s * (d / 2 - 0.1)), 0.14, -W.deep - 0.04, 0.14, bark);
  }
}
/** รั้วขาด : เสาเอียงกับราวที่ยังเหลือบางช่อง */
function fence(b, x, z0, z1) {
  const dir = Math.sign(z1 - z0), n = Math.round(Math.abs(z1 - z0) / 1.1);
  for (let i = 0; i <= n; i++) {
    const z = z0 + dir * i * 1.1, lean = (noise(i, z0) - 0.5) * 0.25;
    b.beam(pt(x, -0.1, z), pt(x + lean, 0.52, z), 0.045, bark);
    if (i < n && noise(i, z0 + 3) > 0.3) b.beam(pt(x, 0.38, z), pt(x, noise(i, 8) > 0.6 ? 0.03 : 0.36, z + dir * 1.1), 0.03, wood);
  }
}
/** ป้ายลูกศร : แผ่นปลายแหลมชี้ไปทาง yaw (0 = +z) */
function arrow(b, at, y, yaw) {
  const f = { x: Math.sin(yaw), z: Math.cos(yaw) }, p = (k, h) => pt(at.x + f.x * k, y + h, at.z + f.z * k), face = [p(-0.32, -0.1), p(0.3, -0.1), p(0.5, 0), p(0.3, 0.1), p(-0.32, 0.1)];
  for (const s of sides) {
    const off = (q) => pt(q.x + f.z * 0.05 * s, q.y, q.z - f.x * 0.05 * s), v = face.map(off);
    for (let i = 1; i < 4; i++) b.tri(v[0], v[i], v[i + 1], cut);
  }
  b.beam(p(-0.3, 0), p(0.3, 0), 0.045, wood);
}
function signs(b) {
  const { exit, bridge: B } = HUNT.signs;
  b.box(pt(exit.x, -0.1, exit.z), 0.1, 1.05, 0.1, bark); arrow(b, exit, 0.74, -Math.PI / 2);
  b.box(pt(B.x, -0.1, B.z), 0.1, 1.2, 0.1, bark);
  HUNT.bridges.forEach((q, i) => arrow(b, B, 0.92 - i * 0.28, Math.atan2(q.x - B.x, q.z - B.z)));
}
/** หลักผูกม้า : เสาไม้ตอกพื้นกับหมวกไม้ท่อนสั้น ๆ (ขนาดตัวชนตามรัศมี post.r) */
function hitch(b) {
  const { x, z, r } = HUNT.post;
  b.box(pt(x, -0.08, z), r * 1.7, 0.66, r * 1.7, bark, 0.4, wood);
  b.beam(pt(x - r * 1.6, 0.46, z + r * 0.4), pt(x + r * 1.6, 0.5, z - r * 0.4), 0.032, pale);
}
export function timber() {
  const b = new Bucket();
  HUNT.bridges.forEach((o) => bridge(b, o)); fence(b, -23.6, -2.6, -8); fence(b, -23.6, 2.6, 8); signs(b); hitch(b);
  return b;
}

/* ---------- ของป่าและสัญญาณ ---------- */
/** ของที่ยังอยู่ทั้งหมดเป็นก้อนเดียว */
export function finds(S, got) {
  const b = new Bucket();
  S.finds.forEach((f, i) => { if (got[i]) b.model({ parts: { m: find(f.kind, i) } }, pt(f.x, S.height(f.x, f.z), f.z), 1, f.yaw); });
  return b;
}
/** แรงสัญญาณของจุด i ณ เวลา t : 0 = นิ่ง · ขึ้นลงหนึ่งลูกใน SIG.on วินาทีทุก SIG.every วินาที เหลื่อมกันตาม i */
export function pulse(t, i) {
  const k = (t + i * SIG.shift * SIG.every) % SIG.every;
  return k < SIG.on ? Math.sin(Math.PI * k / SIG.on) : 0;
}
/** ยอดพงสูงสุดรอบจุด (หน่วยเกม) */
function crest(S, f) {
  let m = 0;
  S.field.each(f, SIG.around, (c) => { m = Math.max(m, c.y + c.heightU - S.height(f.x, f.z)); });
  return Math.max(SIG.tuft, m);
}
const instanced = (v, geo, mat, n) => { const m = new InstancedMesh(geo, mat, n); m.frustumCulled = false; v.scene.add(m); return m; };
/** กอเหนือของ + ประกายหนึ่งดวงต่อจุด (2 ชุด instance ทั้งแผนที่) · ของถูกเก็บแล้วหายทันที */
export function createSignals(v, S) {
  const n = S.finds.length, pose = new Object3D(), tops = S.finds.map((f) => crest(S, f)), base = S.finds.map((f) => S.height(f.x, f.z));
  const blades = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }); blades.onBeforeCompile = glowPatch;
  const tufts = instanced(v, clump({ blades: 16, seed: 5 }), blades, n);
  const sparks = instanced(v, new OctahedronGeometry(1, 0), new MeshBasicMaterial({ color: SIG.spark }), n);
  const set = (mesh, i, scale) => { pose.scale.copy(scale); pose.updateMatrix(); mesh.setMatrixAt(i, pose.matrix); };
  const size = new Object3D().scale;
  return {
    update(t, at, got) {
      S.finds.forEach((f, i) => {
        const on = !!got[i], k = on && dist(f, at) <= SIG.range ? pulse(t, i) : 0, y = base[i];
        pose.position.set(f.x, y - 0.03, f.z - SIG.back); pose.rotation.set(0, i * 2.4, SIG.lean * k * Math.sin(t * 38)); set(tufts, i, size.set(0.55, SIG.tuft, 0.55).multiplyScalar(on ? 1 : 0));
        pose.position.set(f.x, y + tops[i] + SIG.rise, f.z - SIG.back); pose.rotation.set(0, t * 3, 0); set(sparks, i, size.setScalar(SIG.size * k));
      });
      tufts.instanceMatrix.needsUpdate = sparks.instanceMatrix.needsUpdate = true;
    },
  };
}
