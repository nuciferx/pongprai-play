// huntingCampView.js — ภาพกองไฟกลางทุ่ง : หลุมไฟ ขอนนั่ง ไม้เสียบอาหารที่ปักเอนข้างไฟ อาหารที่ค่อย ๆ สุก และไฟที่ลุกขึ้นตอนย่าง
import { Color, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshStandardMaterial, SphereGeometry } from 'three';
import { Bucket } from 'quad/mesh.js';
import { COOK_VIEW as V } from './configCooking.js';
import { createFires } from './fire.js';

/** ถ่านแดงในหลุมไฟที่ดับแล้ว → เถ้า */
const ASH = [0.12, 0.11, 0.1];
function cool(b) {
  for (let i = 0; i < b.col.length; i += 3) if (b.col[i] > 0.4 && b.col[i] > b.col[i + 2] * 4 && b.col[i] > b.col[i + 1] * 1.8) b.col.splice(i, 3, ...ASH);
}
/** ของนิ่งก้อนเดียว · farm = art.bl_farm (หลุมไฟและขอนนั่งชุดเดียวกับที่บ้าน) · lit = false : ไฟดับแล้ว */
export function campProps(S, farm, lit = true) {
  const b = new Bucket(), { x, z, seat } = S.camp, y = S.height(x, z), p = (dx, h, dz = 0) => ({ x: x + dx, y: y + h, z: z + dz });
  b.model(farm.firepit, p(0, 0), 1, 0); if (!lit) cool(b);
  b.model(farm.seat_log, { x: x + seat.x, y: S.height(x + seat.x, z + seat.z), z: z + seat.z }, 1, seat.yaw);
  return b;
}
function lump(geo, mat, at, size) {
  const m = new Mesh(geo, mat);
  m.position.set(...at); m.scale.set(...size); m.castShadow = true;
  return m;
}
function skewer(...kids) {
  const g = new Group();
  g.add(...kids); g.visible = false;
  return g;
}
/** อาหาร (เรียงตามแกน x = แนวไม้) ชนิดละกลุ่ม ใช้วัสดุเดียวกันเพื่อเปลี่ยนสีพร้อมกัน */
function foods(mat) {
  const ball = new SphereGeometry(1, 8, 6), rough = new IcosahedronGeometry(1, 1);
  const fin = lump(new ConeGeometry(1, 1, 4), mat, [-0.17, 0, 0], [0.055, 0.08, 0.018]);
  fin.rotation.z = -Math.PI / 2;
  return {
    fishGrill: skewer(lump(ball, mat, [0.01, 0, 0], [0.15, 0.058, 0.034]), fin),
    meatGrill: skewer(...[-0.1, 0, 0.1].map((x, i) => lump(rough, mat, [x, 0, 0], [0.058, 0.05 + (i % 2) * 0.012, 0.055]))),
    mushGrill: skewer(...[-0.12, -0.04, 0.04, 0.12].map((x) => lump(ball, mat, [x, 0.008, 0], [0.036, 0.034, 0.045]))),
    tuberBake: skewer(...[-0.09, 0.09].map((x) => lump(ball, mat, [x, 0, 0], [0.075, 0.045, 0.047]))),
  };
}
/** ไม้ปักข้างไฟเอนเข้าหาเปลว : spin = กลุ่มที่หมุนรอบแนวไม้ได้ (แกน y = แนวไม้ · z = หันออกจากไฟ) */
function makeStick(scene) {
  const k = V.stick, lean = new Group(), spin = new Group();
  const rod = new Mesh(new CylinderGeometry(0.007, 0.011, k.long, 6), new MeshStandardMaterial({ color: '#8A6240', roughness: 1 }));
  rod.position.y = k.long / 2 - 0.04; rod.castShadow = true;
  lean.rotation.order = 'YXZ';
  lean.add(rod, spin); scene.add(lean);
  return { lean, spin };
}
const SIDE = Math.atan2(V.stick.x, V.stick.z), OUT = Math.hypot(V.stick.x, V.stick.z);
/** ไม้เสียบกับอาหารที่ค่อย ๆ สุกและพลิก ใช้กับกองไฟไหนก็ได้ · C = กติกาย่าง → { place(x, z, side, out) ปักข้างไฟที่ x z ด้าน side (มุม) ห่าง out, show(on), update(dt, t) } */
export function createRoast(scene, height, C) {
  const mat = new MeshStandardMaterial({ roughness: 0.75, flatShading: true }), { lean, spin } = makeStick(scene), menu = foods(mat), raw = new Color(), done = new Color(V.done);
  for (const food of Object.values(menu)) { food.rotation.z = Math.PI / 2; food.position.y = V.stick.food; spin.add(food); }
  let turn = 0;
  return {
    place(x, z, side = SIDE, out = OUT) {
      const at = { x: x + Math.sin(side) * out, z: z + Math.cos(side) * out };
      lean.rotation.set(-V.stick.lean, side, 0); lean.position.set(at.x, height(at.x, at.z), at.z);
    },
    show(on) { lean.visible = on; },
    update(dt, t) {
      const { mode, id, turned } = C.state;
      for (const [name, food] of Object.entries(menu)) food.visible = name === id;
      if (id) mat.color.copy(raw.set(V.raw[id])).lerp(done, C.heat());
      turn += ((turned || mode === 'ready' ? Math.PI : 0) - turn) * Math.min(1, dt * 12);
      spin.rotation.y = turn + (mode === 'cook' ? Math.sin(t * 9) * 0.05 : 0);
    },
  };
}
/** → { update(dt, t, dark) } · C = กติกาย่าง (cookingRules.js) · lit = false : กองไฟดับ มีแค่หลุมไฟกับขอน */
export function createCampView(v, S, C, lit = true) {
  if (!lit) return { update() {} };
  const { x, z } = S.camp, y = S.height(x, z), roast = createRoast(v.scene, S.height, C);
  roast.place(x, z);
  const fires = createFires(v.scene, [{ x, z, y: y + 0.07, size: V.idle, light: V.light, glow: V.glow, smoke: 0.35 }]), fire = fires.hearths[0];
  return {
    update(dt, t, dark) {
      const cooking = C.state.mode === 'cook', k = Math.min(1, dt * 4);
      fire.size += ((cooking ? V.hot : V.idle) - fire.size) * k; fire.smoke += ((cooking ? 0.8 : 0.35) - fire.smoke) * k;
      roast.update(dt, t);
      fires.update(dt, t, dark, v.camera);
    },
  };
}
