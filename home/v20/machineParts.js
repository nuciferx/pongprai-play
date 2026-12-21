// machineParts.js — ชิ้นส่วนภาพของเครื่องจักร : เฟือง ใบพัด อะไหล่ลอย และฝุ่นควันน้ำประกาย (ใช้ร่วมทุกเครื่อง)
import { AdditiveBlending, Color, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import { Bucket, rgb, tint } from 'quad/mesh.js';

export const COLOR = Object.freeze({
  iron: rgb('#4b4e4c'), steel: rgb('#9aa3a3'), rust: rgb('#a8552f'), rubber: rgb('#23211f'), zinc: rgb('#7f9893'),
  cell: rgb('#2f5b45'), brass: rgb('#d0a245'), wood: rgb('#7d5535'), red: rgb('#c2402e'),
});
const pt = (x, y, z) => ({ x, y, z });

/** เฟือง/ล้อ ในระนาบ x-y หนาตามแกน z · teeth = 0 ได้วงกลมเรียบ */
export function wheel(b, r, teeth, depth, color, hole = 0.25) {
  const n = teeth ? teeth * 2 : 14, ring = (k, z) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, q = r * k * (teeth && i % 2 ? 0.8 : 1);
    return pt(Math.cos(a) * q, Math.sin(a) * q, z);
  });
  const fo = ring(1, depth / 2), bo = ring(1, -depth / 2), fi = ring(hole, depth / 2 + 0.002), side = tint(color, 0.78);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    b.quad(fo[i], fo[j], bo[j], bo[i], side);
    b.quad(fi[i], fi[j], fo[j], fo[i], tint(color, 1.05));
    b.quad(bo[i], bo[j], ...[j, i].map((k) => pt(fi[k].x, fi[k].y, -depth / 2 - 0.002)), tint(color, 0.9));
  }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.beam(pt(0, 0, depth / 2), pt(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8, depth / 2), r * 0.06, tint(color, 0.85)); }
  b.box(pt(0, -r * 0.18, -depth), r * 0.36, r * 0.36, depth * 2.4, COLOR.brass);
}
/** ใบพัด n ใบ ในระนาบ x-y หมุนรอบแกน z */
export function blades(b, r, n, color) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), w = 0.32;
    const at = (d, side, z) => pt(c * d - s * side, s * d + c * side, z);
    b.quad(at(r * 0.18, -r * w * 0.5, 0.02), at(r, -r * w, -0.03), at(r, r * w * 0.4, 0.03), at(r * 0.18, r * w * 0.3, 0), tint(color, 0.9 + 0.12 * (i % 2)));
  }
  wheel(b, r * 0.2, 0, r * 0.18, COLOR.iron, 0.4);
}
/** ก้อนภาพจาก Bucket */
export const meshOf = (b, mat) => { const m = new Mesh(b.geometry(), mat); m.castShadow = true; m.receiveShadow = true; return m; };
/** ชิ้นที่เลือกจากโมเดล · shift = เลื่อนจุดหมุน */
export function partsOf(model, names, shift = pt(0, 0, 0)) {
  const b = new Bucket(), parts = Object.fromEntries(names.filter((n) => model.parts[n]).map((n) => [n, model.parts[n]]));
  b.model({ parts }, pt(-shift.x, -shift.y, -shift.z), 1, 0);
  return b;
}

/** อะไหล่ลอยจากมือเข้าเครื่อง (ขนาดจริงเป็นเมตร) */
const TOKEN = {
  gear: (b) => wheel(b, 0.11, 8, 0.04, COLOR.steel),
  belt: (b) => wheel(b, 0.1, 0, 0.03, COLOR.rubber, 0.8),
  battery: (b) => { b.box(pt(0, -0.06, 0), 0.16, 0.12, 0.1, COLOR.cell, 0, tint(COLOR.cell, 1.3)); b.box(pt(-0.04, 0.06, 0), 0.03, 0.025, 0.03, COLOR.red); b.box(pt(0.04, 0.06, 0), 0.03, 0.025, 0.03, COLOR.iron); },
  scrap: (b) => b.box(pt(0, -0.01, 0), 0.16, 0.02, 0.12, COLOR.zinc, 0.3),
  piston: (b) => { b.beam(pt(0, -0.1, 0), pt(0, 0.08, 0), 0.04, COLOR.steel); b.box(pt(0, 0.08, 0), 0.1, 0.03, 0.1, COLOR.brass); },
};
export function token(part, mat) { const b = new Bucket(); (TOKEN[part] ?? TOKEN.scrap)(b); return meshOf(b, mat); }

/** อนุภาค : ควัน ไอ หยดน้ำ ประกาย · สีต่อชิ้น ขนาดโต/หดตามอายุ */
export function createPuffs(scene, max = 360) {
  const solid = new InstancedMesh(new IcosahedronGeometry(1, 0), new MeshBasicMaterial({ color: '#ffffff' }), max);
  const glow = new InstancedMesh(solid.geometry, new MeshBasicMaterial({ color: '#ffffff', blending: AdditiveBlending, transparent: true, depthWrite: false }), max);
  const list = [[], []], m = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3(), c = new Color();
  for (const mesh of [solid, glow]) { mesh.frustumCulled = false; mesh.count = 0; mesh.setColorAt(0, c); scene.add(mesh); }
  /** o = { x y z vx vy vz life size grow grav drag rise color glow } */
  const spawn = (o) => { const L = list[o.glow ? 1 : 0]; if (L.length < max) L.push({ t: 0, grav: 0, drag: 0, grow: 0, rise: 0, ...o }); };
  function step(L, mesh, dt) {
    let n = 0;
    for (const o of L) {
      o.t += dt; if (o.t > o.life) continue;
      const k = o.t / o.life, fade = o.glow ? Math.sin(Math.PI * Math.min(1, k * 1.2)) : 1 - k * k;
      o.vy += (o.rise - o.grav) * dt; const d = Math.exp(-o.drag * dt); o.vx *= d; o.vz *= d;
      o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      mesh.setMatrixAt(n, m.compose(p.set(o.x, o.y, o.z), q, s.setScalar(Math.max(1e-4, o.size * (1 + o.grow * k) * fade))));
      mesh.setColorAt(n, c.set(o.color)); L[n++] = o;
    }
    L.length = n; mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  return { spawn, update(dt) { step(list[0], solid, dt); step(list[1], glow, dt); } };
}
/** ประกายไฟแตกออกจากจุด */
export function sparks(fx, at, n = 14, color = '#ffd36a') {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 1 + Math.random() * 1.8;
    fx.spawn({ x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * v, vy: 0.8 + Math.random() * 1.8, vz: Math.sin(a) * v, life: 0.35 + Math.random() * 0.3, size: 0.022, grav: 7, glow: true, color });
  }
}
/** ควันพ่นเป็นก้อน */
export function puff(fx, at, color = '#5d5852', n = 3, size = 0.07) {
  for (let i = 0; i < n; i++) fx.spawn({ x: at.x + (Math.random() - 0.5) * 0.08, y: at.y, z: at.z + (Math.random() - 0.5) * 0.08, vx: (Math.random() - 0.5) * 0.3, vy: 0.5 + Math.random() * 0.4, vz: (Math.random() - 0.5) * 0.3, life: 1 + Math.random() * 0.6, size, grow: 2.2, drag: 1.5, color });
}
