// beastsView.js — ภาพวัว(+แอก) เกวียน ม้า(+อาน) ของเรา (ชั้นแสดงผล) : วาดตามสถานะใน g.beasts เมื่อ where ตรงกับแผนที่นี้
// ไฟล์ yoke/saddle/cart.glb ไม่มีหรือโหลดไม่ได้ → เตือนครั้งเดียวแล้วใช้ของแทน (โมเดล art.bl_gate หรือกล่องสี) ไม่พัง
import { BoxGeometry, Group, LoopOnce, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { buildStaticModel } from 'rig3d';
import { ANIMALS, BEAST } from './configAnimals.js';
import { SPOOK_VIEW } from './configHuntView.js';
import { gaitOf } from './beastsGait.js';
import { actOf, build, loadAnimal, paceOf, play } from './animals3d.js';

const loads = new Map(), _s = new Vector3(), _h = new Vector3(), G = BEAST.gait, RUN = new Set(['walk', 'trot', 'gallop']);
const smooth = (v, a, b) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const hipsOf = (root) => { let hips = null; root.traverse((o) => { if (!hips && o.isBone && o.name.endsWith('Hips')) hips = o; }); return hips; };
const lerpYaw = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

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
/** ม้า/วัวที่ไม่มีคนจูงขี่ : ยืนนิ่งสลับก้มกินหญ้าเป็นช่วง ๆ (ไม่สุ่ม ทวนซ้ำได้) */
function rest(p, dt, calm) {
  p.restT = (p.restT ?? 3) - dt;
  if (p.restT <= 0) { p.resting = p.resting === 'graze' ? 'idle' : 'graze'; p.restT = p.resting === 'graze' ? 8 : 5; }
  return calm ? 'idle' : p.resting ?? 'idle';
}

export function createBeastsView(v, art, mapId, height) {
  const P = {}, bias = { root: null, target: null, used: 0, hips: null, gap: null }; let seatObj = null;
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

  /** ม้าตกใจ : เล่นท่า rear ครั้งเดียวให้จบใน SPOOK_VIEW.sec · true = กำลังเล่น (ท่าเดินหยุดไว้ก่อน) · ไม่มีคลิป rear = false */
  function rear(p, on, dt) {
    const act = p.a.actions.rear;
    if (!on || !act) { p.rearing = false; return false; }
    if (!p.rearing) {
      act.reset().setLoop(LoopOnce, 1); act.clampWhenFinished = true; act.timeScale = act.getClip().duration / SPOOK_VIEW.sec; act.setEffectiveWeight(1).play();
      p.a.cur?.crossFadeTo(act, 0.12, false); p.a.cur = act; p.rearing = true;
    }
    p.a.mixer.update(dt); p.gait = null; p.phase = 0;
    return true;
  }
  /** วางและขยับสัตว์ตัวหนึ่งตามสถานะ s = { where, x, z, yaw } · calm = มีคนอยู่ด้วย ห้ามก้มกินหญ้า · extra = { rear, alert } เฉพาะม้า (ตกใจ/ตื่นตัว) */
  function drive(p, s, dt, calm = true, extra = null) {
    const on = s.where === mapId; p.root.visible = on;
    if (!on) { p.prev = null; return; }
    if (p.prev && dt > 0) p.v += (Math.hypot(s.x - p.prev.x, s.z - p.prev.z) / dt - p.v) * Math.min(1, dt * 8); else p.v = 0;
    p.prev = { x: s.x, z: s.z };
    p.root.position.set(s.x, height(s.x, s.z), s.z); p.root.rotation.y = s.yaw;
    if (!p.a) return;
    if (extra && rear(p, extra.rear, dt)) return;
    const gait = gaitOf(p.v), act = gait ?? (extra?.alert ? 'alert' : rest(p, dt, calm)), prev = p.a.cur && actOf(p.a, act);
    play(p.a, act, !!gait && RUN.has(prev));                  // ท่าวิ่งต่อท่าวิ่ง : เริ่มที่จังหวะเดียวกัน
    const run = actOf(p.a, act);
    if (RUN.has(run) && p.a.cfg.speed) p.a.actions[run].timeScale = Math.min(BEAST.ride.maxTimeScale, paceOf(p.a, run, p.v));
    p.a.mixer.update(dt);
    p.gait = gait; p.phase = RUN.has(run) ? (p.a.actions[run].time / p.a.actions[run].getClip().duration) % 1 : 0;   // ตัวเราที่นั่งบนม้าล็อกจังหวะตามนี้
  }
  /** จุดนั่งบนม้าในโลก (ตามที่นั่งของ saddle.glb · ไม่มี = ค่าในกรอบม้า) */
  function seat(h) {
    P.horse.root.updateMatrixWorld(true);
    if (seatObj) return seatObj.getWorldPosition(_s);
    const S = BEAST.ride.seat, sn = Math.sin(h.yaw), cs = Math.cos(h.yaw);
    return _s.set(h.x + sn * S.z + cs * S.x, height(h.x, h.z) + S.y, h.z + cs * S.z - sn * S.x);
  }
  /**
   * ท่านั่งขี่จากคลิปวางสะโพกตามกรอบม้าอย่างเดียว ไม่รู้ว่าผิวก้นของตัวผิวแต่ละรุ่นอยู่ที่ไหน → วัดผิวก้นจริงตอนม้ายืนนิ่ง แล้วยกลงให้แตะอานพอดี
   * (ค่อย ๆ ปรับ ไม่กระตุก · ขึ้นม้าไล่ค่าเข้า ลงม้าไล่ค่าออกตามความคืบหน้าของท่า)
   */
  function framed(h, hero, at, dt) {
    const gy = height(h.x, h.z), R = BEAST.ride, b = hero.busy;
    if (bias.root !== hero.root) Object.assign(bias, { root: hero.root, target: null, used: 0, hips: hipsOf(hero.root), gap: null });
    const still = hero.rideClip && !b && P.horse.v < G.still * 2;
    if (still && Number.isFinite(hero.butt)) bias.target = at.y - gy - hero.butt - R.sink;
    const step = R.biasRate * dt, want = bias.target ?? 0;
    bias.used += Math.max(-step, Math.min(step, want - bias.used));
    const prog = b?.frame === 'horse' ? smooth(b.t / b.need, 0, 1) : 1, k = b?.offer.anim === 'dismount' ? 1 - prog : prog;
    hero.root.position.set(h.x, gy + bias.used * k, h.z); hero.root.rotation.set(0, h.yaw, 0);
    glue(hero, at, still && Math.abs(want - bias.used) < 1e-3, b ? 0 : 1);
  }
  /** ก้นติดอานตลอด : จำระยะสะโพกเหนืออานตอนม้ายืนนิ่ง แล้วยกตัวเราขึ้นลงตามหลังม้าทุกเฟรม (ม้าเหยาะ/ควบหลังกระเพื่อม ตัวเราไม่ลอยไม่จม) */
  function glue(hero, at, settled, k) {
    if (!bias.hips) return;
    hero.root.updateMatrixWorld(true);
    const gap = bias.hips.getWorldPosition(_h).y - at.y;
    if (settled) bias.gap = gap; else if (bias.gap !== null) hero.root.position.y -= (gap - bias.gap) * k;
  }
  /** ตัวเรานั่งบนม้า · มีคลิป (rideIdle ฯลฯ / mount / dismount : กรอบม้า) = root อยู่ที่จุดกำเนิดม้า หันตามม้า ท่าพาสะโพกไปเอง
   *  ไม่มีคลิป : ก้นแตะอานพอดี (วัดจากผิวก้นจริง) · ควบแล้วโยกตามจังหวะ · ขึ้น/ลงม้าเลื่อนโค้งจากพื้นไปอาน */
  function rider(h, hero, arc, dt) {
    const at = seat(h), R = BEAST.ride, e = arc?.k ?? 1;
    if (hero.rideClip || hero.busy?.frame === 'horse') return framed(h, hero, at, dt);
    const ground = arc ? { x: arc.ground.x, z: arc.ground.z } : at, gy = height(ground.x, ground.z), top = at.y - hero.butt - R.sink;
    hero.root.rotation.set(0, lerpYaw(arc?.yaw ?? h.yaw, h.yaw, e), 0);
    hero.root.position.set(lerp(ground.x, at.x, e), lerp(gy, top, e) + Math.sin(Math.PI * e) * BEAST.mount.hop * (arc ? 1 : 0), lerp(ground.z, at.z, e));
    const a = P.horse.a?.cur, gal = smooth(P.horse.v, G.trotFrom, G.gallopFrom);
    if (a && gal > 0 && !arc) hero.root.rotation.x = Math.sin(a.time / a.getClip().duration * Math.PI * 2) * G.rock * gal;   // โยกหน้าหลังตามจังหวะม้า
  }
  /** ทุกเฟรม หลัง hero.update : st = ผลจาก stepBeasts (+ arc จากตัวขึ้นลงม้า) → ล้อเกวียนหมุน ตัวเรานั่งบนม้า */
  function update(dt, g, hero, st) {
    if (!P.cart) return;
    const h = g.beasts.horse, ridden = g.ride === 'horse' || !!st.arc || !!st.busy;
    drive(P.ox, g.beasts.ox, dt, g.ride === 'ox'); drive(P.horse, h, dt, ridden, st); drive(P.cart, { ...g.beasts.ox.cart, where: g.beasts.ox.where }, dt);
    for (const w of P.cart.wheels) w.rotation.x += st.cart / BEAST.wheelR;
    hero.rideSync = g.ride === 'horse' && P.horse.gait ? { gait: P.horse.gait, phase: P.horse.phase } : null;
    if (!(g.ride === 'horse' || st.arc || hero.busy?.frame === 'horse') || h.where !== mapId || !hero.root) return;
    rider(h, hero, st.arc, dt);
    if (P.horse.rearing) { const a = P.horse.a.actions.rear; hero.root.rotation.x = -SPOOK_VIEW.lean * Math.sin(Math.PI * Math.min(1, a.time / a.getClip().duration)); }   // ตัวเราเอนตามม้ายกขาหน้า ไม่หลุดจากอาน
  }
  const dispose = () => { for (const p of Object.values(P)) v.scene.remove(p.root); };
  return { update, ready, dispose };
}
