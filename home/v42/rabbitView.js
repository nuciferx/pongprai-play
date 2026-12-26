// rabbitView.js — ภาพกระต่ายกับบ่วง : กระต่าย 3 ตัวใช้รูปทรงร่วมกัน (ตัว + คู่หู) · รอยเท้า ห่วงเชือก ถุงผ้า และธง
import { InstancedMesh, Object3D } from 'three';
import { Bucket, rgb, tint } from 'quad/mesh.js';
import { RABBIT, SNARE, SNARE_STATE as ST } from './configHunting.js';
import { visible } from './rabbitMotion.js';

const C = Object.fromEntries(Object.entries(RABBIT.color).map(([k, h]) => [k, rgb(h)])), K = Object.fromEntries(Object.entries(SNARE.color).map(([k, h]) => [k, rgb(h)]));
const pt = (x, y, z) => ({ x, y, z }), sides = [-1, 1], TAU = Math.PI * 2;
const EAR = pt(0, 0.27, 0.115);   // โคนหู (จุดหมุนของคู่หู)

/** ทรงไข่เหลี่ยม : กลาง o รัศมี r = [x, y, z] · paint(ny) = สีตามความสูง −1…1 */
function egg(b, o, r, paint, n = 8, rows = 5) {
  const p = (i, j) => { const a = i / n * TAU, e = j / rows * Math.PI, s = Math.sin(e); return pt(o.x + r[0] * s * Math.cos(a), o.y - r[1] * Math.cos(e), o.z + r[2] * s * Math.sin(a)); };
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
    const c = paint(-Math.cos((j + 0.5) / rows * Math.PI));
    if (j) b.tri(p(i, j), p(i + 1, j + 1), p(i + 1, j), c);
    if (j < rows - 1) b.tri(p(i, j), p(i, j + 1), p(i + 1, j + 1), c);
  }
}
const fur = (h) => (h < -0.45 ? C.belly : h > 0.6 ? C.back : C.coat);
/** ตัวกระต่าย หันหน้า +z เท้าที่ y = 0 : ยาว RABBIT.length */
export function body() {
  const b = new Bucket(), half = RABBIT.length / 2;
  egg(b, pt(0, 0.135, -0.045), [0.092, 0.105, 0.145], fur, 9, 6);
  egg(b, pt(0, 0.215, half - 0.077), [0.062, 0.066, 0.077], fur, 8, 6);
  egg(b, pt(0, 0.15, -half + 0.034), [0.036, 0.036, 0.034], () => C.tail, 8, 4);
  for (const s of sides) {
    egg(b, pt(s * 0.066, 0.075, -0.09), [0.038, 0.072, 0.07], fur, 6, 4);
    egg(b, pt(s * 0.066, 0.018, -0.05), [0.026, 0.018, 0.066], () => C.belly, 6, 3);
    egg(b, pt(s * 0.038, 0.05, 0.075), [0.02, 0.05, 0.026], () => C.coat, 5, 3);
    egg(b, pt(s * 0.054, 0.232, half - 0.06), [0.011, 0.014, 0.012], () => C.eye, 5, 3);
  }
  return b;
}
/** คู่หู จุดหมุนที่โคน : ปลายถึงความสูงรวม RABBIT.height */
export function ears() {
  const b = new Bucket(), tall = RABBIT.height - EAR.y;
  for (const s of sides) {
    const lo = [pt(s * 0.03 - 0.018, 0, 0), pt(s * 0.03 + 0.018, 0, 0)], y = tall * 0.68, z = -0.03, mid = [pt(s * 0.042 - 0.024, y, z), pt(s * 0.042 + 0.024, y, z)], tip = pt(s * 0.048, tall, z - 0.012);
    for (const [dz, c] of [[0.008, tint(C.belly, 0.86)], [-0.008, C.coat]]) {
      const f = (p) => pt(p.x, p.y, p.z + dz);
      b.quad(f(lo[0]), f(lo[1]), f(mid[1]), f(mid[0]), c); b.tri(f(mid[0]), f(mid[1]), f(tip), C.tip);
    }
  }
  return b;
}

/* ---------- รอยเท้าและบ่วง ---------- */
function disc(b, o, rx, rz, c, n = 7) {
  for (let i = 0; i < n; i++) { const p = (k) => pt(o.x + rx * Math.cos(k / n * TAU), o.y, o.z + rz * Math.sin(k / n * TAU)); b.tri(o, p(i + 1), p(i), c); }
}
/** รอยอุ้งเท้าคู่ : เท้าหลังยาวสองรอย เท้าหน้ากลมสองรอย */
function prints(b, at) {
  for (const k of [-0.24, 0.16]) for (const s of sides) {
    disc(b, pt(at.x + s * 0.09, at.y + 0.02, at.z + k), 0.045, 0.1, K.print);
    disc(b, pt(at.x + s * 0.045, at.y + 0.02, at.z + k + 0.18), 0.032, 0.04, K.print);
  }
}
/** ห่วงเชือกตั้งกับหมุดสองข้าง */
function loop(b, at) {
  const n = 12, p = (i) => pt(at.x + 0.17 * Math.cos(i / n * TAU), at.y + 0.2 + 0.17 * Math.sin(i / n * TAU), at.z);
  for (let i = 0; i < n; i++) b.beam(p(i), p(i + 1), 0.013, K.rope);
  for (const s of sides) b.box(pt(at.x + s * 0.25, at.y - 0.05, at.z), 0.04, 0.34, 0.04, K.peg);
  b.beam(pt(at.x - 0.25, at.y + 0.26, at.z), pt(at.x - 0.16, at.y + 0.22, at.z), 0.011, K.rope); b.beam(pt(at.x + 0.25, at.y + 0.26, at.z), pt(at.x + 0.16, at.y + 0.22, at.z), 0.011, K.rope);
}
/** ถุงผ้าผูกเชือก + เสาธง */
function bag(b, at) {
  egg(b, pt(at.x, at.y + 0.13, at.z), [0.15, 0.14, 0.13], (h) => tint(K.bag, h < 0 ? 0.88 : 1.06), 8, 5);
  b.cone(pt(at.x, at.y + 0.31, at.z), 0.07, -0.08, 7, K.bag); disc(b, pt(at.x, at.y + 0.31, at.z), 0.07, 0.07, tint(K.bag, 1.1)); egg(b, pt(at.x, at.y + 0.25, at.z), [0.048, 0.016, 0.048], () => K.rope, 7, 3);
  b.beam(pt(at.x + POLE, at.y, at.z), pt(at.x + POLE, at.y + FLAG, at.z), 0.014, K.peg);
}
const POLE = 0.24, FLAG = 0.92;
function flag() {
  const b = new Bucket();
  for (const [x, z] of [[0.34, 0], [0.12, 0.3]]) b.tri(pt(0, 0, 0), pt(0, -0.24, 0), pt(x, -0.12, z), K.flag);   // สองแฉก มองจากมุมไหนก็เห็น
  return b;
}
/** ของที่จุดบ่วงทั้งหมดก้อนเดียว ตามสถานะ */
function props(S, snares) {
  const b = new Bucket();
  S.routes.forEach(({ a }, i) => {
    const at = pt(a.x, S.height(a.x, a.z), a.z), state = snares[i].state;
    if (state === ST.idle || state === ST.armed) prints(b, at);
    if (state === ST.armed) loop(b, at);
    if (state === ST.caught) bag(b, at);
  });
  return b;
}

/** herd = กระต่ายจาก huntingRules.js → { update(t, snares) } */
export function createRabbitView(v, S, herd) {
  const mat = v.solid.clone(), pose = new Object3D(), n = herd.length;
  const part = (bucket, cast) => { const m = new InstancedMesh(bucket.geometry(), mat, n); m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = true; v.scene.add(m); return m; };
  const bodies = part(body(), true), pairs = part(ears(), false), flags = part(flag(), false);
  const put = (mesh, i, on) => { pose.scale.setScalar(on ? 1 : 0); pose.updateMatrix(); mesh.setMatrixAt(i, pose.matrix); };
  let drawn = '';
  pose.rotation.order = 'YXZ';
  function rabbit(r, i, t) {
    const y = S.footY(r.x, r.z) + r.lift, on = visible(r), eat = !r.moving && r.wait > 0, c = Math.cos(r.yaw), s = Math.sin(r.yaw);
    pose.position.set(r.x, y, r.z); pose.rotation.set(0, r.yaw, 0); put(bodies, i, on);
    pose.position.set(r.x + EAR.z * s, y + EAR.y, r.z + EAR.z * c); pose.rotation.set(r.moving ? -0.45 : eat ? 0.12 * Math.max(0, Math.sin(t * 5 + i)) : 0, r.yaw, 0); put(pairs, i, on);
  }
  return {
    update(t, snares) {
      const key = snares.map((o) => o.state).join();
      if (key !== drawn) { drawn = key; v.put('snares', props(S, snares)); }
      herd.forEach((r, i) => {
        const { a } = S.routes[i];
        rabbit(r, i, t);
        pose.position.set(a.x + POLE, S.height(a.x, a.z) + FLAG, a.z); pose.rotation.set(0, 0.35 * Math.sin(t * 2.6 + i), 0.12 * Math.sin(t * 4 + i)); put(flags, i, snares[i].state === ST.caught);
      });
      for (const m of [bodies, pairs, flags]) m.instanceMatrix.needsUpdate = true;
    },
  };
}
