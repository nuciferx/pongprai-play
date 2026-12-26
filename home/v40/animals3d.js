// animals3d.js — ภาพวัวและม้า (ชั้นแสดงผล) : โหลด .glb ครั้งเดียวต่อชนิด · โคลนด้วย SkeletonUtils · ท่า idle/walk/graze ครอสเฟด
// ถ้าไฟล์ยังไม่มีหรือโหลดไม่ได้ : เตือนครั้งเดียว ไม่วาดอะไร ไม่พัง · ตรรกะเดินเล่นอยู่ animalWander.js
import { AnimationClip, AnimationMixer, Group, LoopRepeat } from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { ANIMALS } from './configAnimals.js';
import { createWander, rng } from './animalWander.js';

const loads = new Map();
const base = import.meta.url;

/** โหลดครั้งเดียวต่อชนิด → { scene, animations } หรือ null เมื่อไม่มี/เสีย · มี file2 (รุ่นมีท่าเหยาะ/ควบ) ลองไฟล์นั้นก่อน ไม่มีใช้ file เดิม */
export function loadAnimal(kind) {
  if (!loads.has(kind)) {
    const cfg = ANIMALS.kinds[kind], get = (f) => new GLTFLoader().loadAsync(new URL(f, base).href);
    const first = cfg.file2 ? get(cfg.file2).catch(() => null) : Promise.resolve(null);
    loads.set(kind, first.then((gltf) => gltf ?? get(cfg.file)).catch((e) => { console.warn(`[animals] โหลด ${cfg.file} ไม่ได้ จึงไม่วาด ${kind}:`, e?.message ?? e); return null; }));
  }
  return loads.get(kind);
}

/** ระยะต่อหนึ่งรอบของแต่ละท่าวิ่ง (หน่วยเกม) : ค่า <คลิป>Stride ที่ไฟล์เขียนไว้ (userData ของฉาก/โหนด/คลิป) · ไม่มี = ค่าในคอนฟิก */
function strideTable(gltf, cfg) {
  const out = { walk: cfg.stride, ...cfg.strides }, boxes = [gltf.userData, gltf.scene.userData, ...gltf.animations.map((c) => c.userData)];
  gltf.scene.traverse((o) => boxes.push(o.userData));
  for (const act of Object.keys(ANIMALS.clips)) for (const b of boxes) { const v = b?.[`${act}Stride`]; if (typeof v === 'number' && v > 0) { out[act] = v; break; } }
  return out;
}

/** คลิปตามชื่อ (ยอมชื่อมีคำนำหน้า เช่น "cow|walk") */
function findClip(clips, name) {
  return AnimationClip.findByName(clips, name) ?? clips.find((c) => c.name.endsWith(`|${name}`) || c.name.endsWith(`_${name}`)) ?? null;
}

/** โคลนวัสดุต่อตัวแล้วเปลี่ยนสีตามชื่อวัสดุ (ตัวอื่นไม่เปลี่ยนตาม) */
function paint(root, colors) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
    const swap = (m) => { const c = m.clone(), hex = colors[m.name.replace(/\.\d+$/, '')]; if (hex) c.color.set(hex); return c; };
    o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
  });
}

/** สัตว์หนึ่งตัวจากโมเดลที่โหลดแล้ว → { root, mixer, actions } */
export function build(gltf, kind, coat, seed) {
  const cfg = ANIMALS.kinds[kind], root = new Group(), model = clone(gltf.scene);
  paint(model, cfg.coats[coat] ?? cfg.coats.a);
  root.add(model);
  const mixer = new AnimationMixer(model), actions = {};
  for (const [act, name] of Object.entries(ANIMALS.clips)) {
    const clip = findClip(gltf.animations, name);
    if (!clip) continue;
    actions[act] = mixer.clipAction(clip).setLoop(LoopRepeat, Infinity);
    actions[act].time = rng(seed + act.length)() * clip.duration;     // ไม่ให้ทั้งฝูงขยับพร้อมกัน
  }
  return { root, mixer, actions, kind, cfg, strides: strideTable(gltf, cfg) };
}

/** ท่าที่เล่นจริง : ไม่มีคลิปนั้นใช้ท่าใกล้เคียง (ควบ/เหยาะ → เดิน · กินหญ้า → ยืน) แล้วค่อย idle */
export const actOf = (a, act) => (a.actions[act] ? act : a.actions[ANIMALS.fallback[act]] ? ANIMALS.fallback[act] : 'idle');
/** ความเร็วเล่นของท่าที่วิ่ง ให้เท้าก้าวพอดีความเร็ว v (หน่วย/วินาที) : v × ความยาวคลิป ÷ ระยะต่อรอบ */
export const paceOf = (a, act, v) => v * a.actions[act].getClip().duration / (a.strides[act] ?? a.cfg.stride);

/** ครอสเฟดไปท่าใหม่ (ไม่มีคลิปนั้นใช้ idle แทน) */
export function play(a, act, sync = false) {
  const next = a.actions[actOf(a, act)];
  if (!next || next === a.cur) return;
  const from = a.cur;
  next.reset().setEffectiveWeight(1).play();
  if (sync && from) next.time = (from.time / from.getClip().duration % 1) * next.getClip().duration;   // วิ่งต่อท่าวิ่ง : เริ่มที่จังหวะเดียวกัน เท้าไม่กระตุก
  if (from) from.crossFadeTo(next, ANIMALS.fade, false);
  a.cur = next;
}

/**
 * ฝูงสัตว์ในฉาก · list = [{ kind:'cow'|'horse', coat:'a'|'b', x, z, yaw, act:'idle'|'graze'|'walk', pen?:{x0,x1,z0,z1}, path?:[{x,z}], seed? }]
 * opts.height(x,z) = ความสูงพื้น (ค่าเริ่ม 0)
 * → { update(dt), ready: Promise<{cow:boolean,horse:boolean}>, loaded(kind), dispose() }
 */
export function createHerd(scene, list, { height = () => 0 } = {}) {
  const herd = [], ok = { cow: false, horse: false }, kinds = [...new Set(list.map((e) => e.kind))];
  let dead = false;
  const ready = Promise.all(kinds.map((k) => loadAnimal(k))).then((got) => {
    if (dead) return ok;
    kinds.forEach((k, i) => { ok[k] = !!got[i]; });
    list.forEach((e, i) => {
      const gltf = got[kinds.indexOf(e.kind)];
      if (!gltf) return;
      const cfg = ANIMALS.kinds[e.kind], seed = e.seed ?? i + 1, a = build(gltf, e.kind, e.coat, seed);
      a.wander = createWander({ seed, x: e.x, z: e.z, yaw: e.yaw, act: e.act, frame: e.pen, path: e.path, speed: cfg.speed, turn: cfg.turn });
      scene.add(a.root); herd.push(a);
    });
    return ok;
  });
  function update(dt) {
    for (const a of herd) {
      const w = a.wander, s = w.state;
      w.step(dt); play(a, s.act);
      const walking = s.act === 'walk' && a.actions.walk;
      if (walking) a.actions.walk.timeScale = a.cfg.speed * a.actions.walk.getClip().duration / a.cfg.stride;   // ก้าวต่อรอบ = stride เท้าไม่ไถล
      a.root.position.set(s.x, height(s.x, s.z), s.z); a.root.rotation.y = s.yaw;
      a.mixer.update(dt);
    }
  }
  const dispose = () => { dead = true; for (const a of herd) { scene.remove(a.root); a.mixer.stopAllAction(); } herd.length = 0; };
  return { update, ready, loaded: (k) => ok[k], dispose, herd };
}
