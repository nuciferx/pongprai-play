// beastsView.js — ภาพวัว(+แอก) เกวียน ม้า(+อาน) ของเรา (ชั้นแสดงผล) : วาดตามสถานะใน g.beasts เมื่อ where ตรงกับแผนที่นี้
// ไฟล์ yoke/saddle/cart.glb ไม่มีหรือโหลดไม่ได้ → เตือนครั้งเดียวแล้วใช้ของแทน (โมเดล art.bl_gate หรือกล่องสี) ไม่พัง
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { buildStaticModel } from 'rig3d';
import { ANIMALS, BEAST } from './configAnimals.js';
import { build, loadAnimal, play } from './animals3d.js';

const loads = new Map(), _s = new Vector3();
const load = (file) => {
  if (!loads.has(file)) loads.set(file, new GLTFLoader().loadAsync(new URL(file, import.meta.url).href).catch((e) => { console.warn(`[beasts] โหลด ${file} ไม่ได้ ใช้ของแทน:`, e?.message ?? e); return null; }));
  return loads.get(file);
};
const shadow = (o) => o.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; } });

/** ของแทนเมื่อไม่มีไฟล์ : โมเดล art.bl_gate ก่อน ไม่มีก็กล่องสี */
function stand(art, v, [key, w, d, h, color]) {
  const m = key && art.bl_gate?.[key];
  if (m) return buildStaticModel(m, v.solid, { scale: 1 });
  const box = new Mesh(new BoxGeometry(w, h, d), new MeshStandardMaterial({ color, roughness: 1, flatShading: true }));
  box.position.y = h / 2; const g = new Group(); g.add(box); return g;
}
/** สัตว์ที่ขยับได้ : โมเดล cow/horse + ของที่ติดกระดูก (แอก อาน) · ไม่มีโมเดลสัตว์ = กล่องนิ่ง */
function animal(kind, gltf, coat, gear, boneName, fallback, art, v) {
  if (!gltf) return { root: stand(art, v, fallback), a: null, still: true };
  const a = build(gltf, kind, coat, kind.length), bone = a.root.getObjectByName(boneName);
  if (gear && bone) { const part = clone(gear.scene); shadow(part); bone.add(part); a.gear = part; }
  return { root: a.root, a, still: false };
}
const rate = (p) => p.a.cfg.speed ? p.v * p.a.actions.walk.getClip().duration / p.a.cfg.stride : 1;

export function createBeastsView(v, art, mapId, height) {
  const P = {}; let seatObj = null;
  const ready = Promise.all([loadAnimal('cow'), loadAnimal('horse'), load(BEAST.files.yoke), load(BEAST.files.saddle), load(BEAST.files.cart)]).then(([cow, horse, yoke, saddle, cart]) => {
    P.ox = animal('cow', cow, BEAST.coat.ox, yoke, BEAST.bones.yoke, BEAST.fallback.ox, art, v);
    P.horse = animal('horse', horse, BEAST.coat.horse, saddle, BEAST.bones.saddle, BEAST.fallback.horse, art, v);
    seatObj = P.horse.a?.gear?.getObjectByName('seat') ?? null;
    P.cart = cart ? { root: clone(cart.scene), still: true } : { root: stand(art, v, BEAST.fallback.cart), still: true };
    P.cart.wheels = ['wheel.L', 'wheel.R'].map((n) => P.cart.root.getObjectByName(n)).filter(Boolean);
    shadow(P.cart.root);
    for (const p of Object.values(P)) { p.root.visible = false; p.v = 0; v.scene.add(p.root); }
    return P;
  });

  /** วางและขยับสัตว์ตัวหนึ่งตามสถานะ s = { where, x, z, yaw } */
  function drive(p, s, dt) {
    const on = s.where === mapId; p.root.visible = on;
    if (!on) { p.prev = null; return; }
    if (p.prev && dt > 0) p.v += (Math.hypot(s.x - p.prev.x, s.z - p.prev.z) / dt - p.v) * Math.min(1, dt * 8); else p.v = 0;
    p.prev = { x: s.x, z: s.z };
    p.root.position.set(s.x, height(s.x, s.z), s.z); p.root.rotation.y = s.yaw;
    if (!p.a) return;
    const moving = p.v > 0.06; play(p.a, moving ? 'walk' : 'idle');
    if (moving && p.a.actions.walk) p.a.actions.walk.timeScale = Math.min(BEAST.ride.maxTimeScale, rate(p));
    p.a.mixer.update(dt);
  }
  /** จุดนั่งบนม้าในโลก (ตามที่นั่งของ saddle.glb · ไม่มี = ค่าในกรอบม้า) */
  function seat(h) {
    P.horse.root.updateMatrixWorld(true);
    if (seatObj) return seatObj.getWorldPosition(_s);
    const S = BEAST.ride.seat, sn = Math.sin(h.yaw), cs = Math.cos(h.yaw);
    return _s.set(h.x + sn * S.z + cs * S.x, height(h.x, h.z) + S.y, h.z + cs * S.z - sn * S.x);
  }
  /** ทุกเฟรม หลัง hero.update : st = ผลจาก stepBeasts → ล้อเกวียนหมุน ตัวเรานั่งบนม้า */
  function update(dt, g, hero, st) {
    if (!P.cart) return;
    drive(P.ox, g.beasts.ox, dt); drive(P.horse, g.beasts.horse, dt); drive(P.cart, { ...g.beasts.ox.cart, where: g.beasts.ox.where }, dt);
    for (const w of P.cart.wheels) w.rotation.x += st.cart / BEAST.wheelR;
    const h = g.beasts.horse;
    if (g.ride !== 'horse' || h.where !== mapId || !hero.root) return;
    const at = seat(h), R = BEAST.ride;
    hero.root.rotation.set(0, h.yaw, 0);
    hero.root.position.set(at.x, at.y - hero.hipsY + R.hipsAbove, at.z);
  }
  const dispose = () => { for (const p of Object.values(P)) v.scene.remove(p.root); };
  return { update, ready, dispose };
}
