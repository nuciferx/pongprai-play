// huntingAnimalView.js — ภาพสัตว์ป่าของทุ่งรอยเท้า : วาดตาม R.herd (ไม่ตัดสินใจเอง) · ก้าวเท้าตามความเร็วจริง · วงใต้เท้าตัวที่จะพุ่ง · ป้าย ! เมื่อสัตว์เริ่มระแวง
import { AnimationMixer, Group, Mesh, MeshBasicMaterial, OctahedronGeometry, RingGeometry, SphereGeometry } from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { ANIMALS, SPEAR } from './configHuntPlay.js';
import { WILD } from './configHunting.js';

const loads = new Map();
function load(kind) {
  if (!loads.has(kind)) loads.set(kind, new GLTFLoader().loadAsync(new URL(`./animals/${kind}.glb`, import.meta.url).href).catch((e) => { console.warn(`[hunting] โหลด ${kind}.glb ไม่ได้:`, e?.message ?? e); return null; }));
  return loads.get(kind);
}
/** ตัวหนึ่งตัวจากโมเดลที่โหลดแล้ว → { root, mixer, actions } */
function body(gltf) {
  const root = new Group(), model = clone(gltf.scene), mixer = new AnimationMixer(model), actions = {};
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  for (const c of gltf.animations) actions[c.name] = mixer.clipAction(c);
  root.add(model);
  return { root, mixer, actions, cur: null };
}
function play(b, name) {
  const next = b.actions[name] ?? b.actions.idle;
  if (!next || next === b.cur) return;
  next.reset().setEffectiveWeight(1).play();
  if (b.cur) b.cur.crossFadeTo(next, WILD.fade, false);
  b.cur = next;
}
/** เท้าไม่ไถล : หนึ่งรอบคลิปเดินได้เท่าก้าวของชนิดนั้น */
function pace(b, h) {
  const stride = WILD.stride[h.kind]?.[h.clip];
  b.cur?.setEffectiveTimeScale(stride && h.speed ? h.speed * b.cur.getClip().duration / stride : 1);
}
/** ป้าย ! เหนือหัว */
function warning() {
  const g = new Group(), mat = new MeshBasicMaterial({ color: WILD.mark.suspect, depthTest: false, transparent: true });
  const bar = new Mesh(new OctahedronGeometry(0.06, 0), mat), dot = new Mesh(new SphereGeometry(0.035, 6, 5), mat);
  bar.scale.set(0.7, 2.1, 0.7); bar.position.y = 0.17; g.add(bar, dot); g.renderOrder = 8; bar.renderOrder = dot.renderOrder = 8; g.visible = false;
  return { g, mat };
}
function footRing(scene) {
  const m = new Mesh(new RingGeometry(SPEAR.hit * 0.86, SPEAR.hit, 40), new MeshBasicMaterial({ color: WILD.mark.target, transparent: true, opacity: 0.8, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m);
  return m;
}

/** → { ready, update(dt, t, herd, targetId) } · targetId = ตัวที่ปุ่มพุ่งจะเล็ง (null = ไม่มีวง) */
export function createAnimalView(v, S) {
  const bodies = new Map(), ring = footRing(v.scene);
  let models = {};
  const ready = Promise.all(Object.keys(ANIMALS).map(async (k) => [k, await load(k)])).then((list) => { models = Object.fromEntries(list); });
  function bodyOf(h) {
    if (!bodies.has(h.id) && models[h.kind]) {
      const b = body(models[h.kind]); b.mark = warning(); v.scene.add(b.root, b.mark.g); bodies.set(h.id, b);
    }
    return bodies.get(h.id);
  }
  function mark(b, h, y, t) {
    const color = h.visible ? WILD.mark[h.state] : null;
    b.mark.g.visible = !!color; if (!color) return;
    b.mark.mat.color.set(color); b.mark.g.position.set(h.x, y + ANIMALS[h.kind].size.h + 0.16 + Math.sin(t * 9) * 0.025, h.z);
  }
  function update(dt, t, herd, targetId) {
    ring.visible = false;
    for (const h of herd) {
      const b = bodyOf(h); if (!b) continue;
      const y = S.footY(h.x, h.z);
      b.root.visible = h.visible; mark(b, h, y, t); if (!h.visible) continue;
      b.root.position.set(h.x, y, h.z); b.root.rotation.y = h.yaw;
      play(b, h.clip); pace(b, h); b.mixer.update(dt);
      if (h.id !== targetId) continue;
      ring.visible = true; ring.position.set(h.x, y + 0.03, h.z);
    }
  }
  return { ready, update };
}
