// heroSkin.js — ตัวเราแบบผิวต่อเนื่อง + กระดูก Mixamo + ท่าจริง (hero_skin.json จาก tools/art/blender/hero_skin.py)
// สร้าง SkinnedMesh Skeleton AnimationClip AnimationMixer จาก three core เอง (ไม่ใช้ loader · ทำงานออฟไลน์)
// ท่าหลัก : ยืน ↔ เดิน ผสมตามความเร็ว · ท่างานหนึ่งท่าต่อการกด (ยืดหดให้พอดีเวลา ms) · ถางหญ้าเดินไปด้วยได้ (ขาเดิน ตัวทำงาน)
import { AnimationClip, AnimationMixer, Bone, BufferGeometry, Color, Float32BufferAttribute, Group, LoopRepeat, Quaternion, QuaternionKeyframeTrack, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3, VectorKeyframeTrack } from 'three';
import { HERO_SKIN, RULE } from './config.js';

/** ไฟล์ตัวเรา : ค่าเริ่มต้น HERO_SKIN.base (hero_skin3 ตัว Effigy) · ?hero=old → hero_skin2.json ตัวเดิม · โหลดไม่ได้ → ตัวหลัก */
async function loadSkin() {
  const key = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get(HERO_SKIN.param), want = HERO_SKIN.files[key];
  const get = (file) => fetch(new URL(file, import.meta.url)).then((r) => { if (!r.ok) throw new Error(file); return r.json(); });
  if (!want) return get(HERO_SKIN.base);
  try { return await get(want); } catch { console.warn(`hero=${key}: โหลด ${want} ไม่ได้ ใช้ตัวเดิม`); return get(HERO_SKIN.base); }
}
// หน้าที่ส่งสกินเข้า createHero เองไม่ต้องโหลดหรือเก็บสกินเริ่มต้นไว้
export const SKIN = globalThis.document?.documentElement.hasAttribute('data-custom-skin') ? null : await loadSkin();
const FADE_OUT = 1.4, WALK_MIN = 0.45, WALK_MAX = 1.8, LEGS_PULL = 3, RUN_MIN = 0.6, RUN_MAX = 1.6, RUN_FROM = 1.15, RUN_TO = 1.5;   // RUN_FROM/TO = ช่วงความเร็ว (เท่าของ RULE.walk) ที่ผสมท่าเดินเป็นวิ่ง   // ออกจากท่า = เวลาเข้าท่า (meta.fade) × FADE_OUT · RULE.walk ≈ ความเร็วคลิปเดิน
const LEGS = /^(Hips\.position|(Left|Right)(UpLeg|Leg|Foot|ToeBase)\.)/;   // ส่วนของท่าเดินที่ใช้ตอนถางไปเดินไป
const _a = new Vector3(), _b = new Vector3(), _q = new Quaternion(), _y = new Vector3(0, 1, 0);

/** สามเหลี่ยมแยกจุด (สีต่อหน้า flat) พร้อม skinIndex/skinWeight */
function skinGeometry(o) {
  const n = o.tri.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), idx = new Uint16Array(n * 4), w = new Float32Array(n * 4);
  const pal = o.pal.map((h) => new Color(h));
  for (let i = 0; i < n; i++) {
    const v = o.tri[i], c = pal[o.col[Math.floor(i / 3)]];
    let sum = 0;
    for (let k = 0; k < 4; k++) sum += o.w[v * 4 + k];
    for (let k = 0; k < 3; k++) pos[i * 3 + k] = o.pos[v * 3 + k] / 1e4;
    col.set([c.r, c.g, c.b], i * 3);
    for (let k = 0; k < 4; k++) { idx[i * 4 + k] = o.idx[v * 4 + k]; w[i * 4 + k] = o.w[v * 4 + k] / (sum || 1); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new Uint16BufferAttribute(idx, 4));
  g.setAttribute('skinWeight', new Float32BufferAttribute(w, 4));
  g.computeVertexNormals();
  return g;
}

function makeBones(skin) {
  const bones = skin.bones.map((b) => { const o = new Bone(); o.name = b.name; o.position.fromArray(b.pos); o.quaternion.fromArray(b.quat); return o; });
  skin.bones.forEach((b, i) => { if (b.parent >= 0) bones[b.parent].add(bones[i]); });
  return bones;
}

/** คลิปทุกท่า (ใช้ร่วมทุกชุด) + walk_legs = เฉพาะขาและการขึ้นลงของสะโพกจากท่าเดิน */
const clipsBySkin = new WeakMap();
function clipsFor(skin) {
  if (clipsBySkin.has(skin)) return clipsBySkin.get(skin);
  const out = {};
  for (const [name, c] of Object.entries(skin.clips)) {
    const times = c.q.map((_, i) => i / c.fps), tracks = [];
    const animated = skin.bones.slice(0, c.q[0].length / 4);
    animated.forEach((b, j) => tracks.push(new QuaternionKeyframeTrack(`${b.name}.quaternion`, times, c.q.flatMap((row) => row.slice(j * 4, j * 4 + 4).map((v) => v / 1e4)))));
    tracks.push(new VectorKeyframeTrack('Hips.position', times, c.hips.flat().map((v) => v / 1e4)));
    out[name] = Object.assign(new AnimationClip(name, -1, tracks), { meta: c });
  }
  out.walk_legs = Object.assign(new AnimationClip('walk_legs', -1, out.walk.tracks.filter((t) => LEGS.test(t.name))), { meta: skin.clips.walk });
  clipsBySkin.set(skin, out);
  return out;
}

/** ตัวเราชุดหนึ่ง → { root, mesh, bones, hand, mixer } · root วางที่พื้น หมุนตาม yaw (หน้า = +z) */
export function buildSkin(outfit, mat, skin = SKIN) {
  const root = new Group(), bones = makeBones(skin), mesh = new SkinnedMesh(skinGeometry(skin.outfits[outfit] ?? skin.outfits[HERO_SKIN.fallbackOutfit]), mat);
  mesh.add(bones[0]); mesh.updateMatrixWorld(true); mesh.bind(new Skeleton(bones));
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  root.add(mesh);
  return { skin, root, mesh, bones, hand: bones[skin.grip.bone], mixer: new AnimationMixer(mesh) };
}

/** ที่จับเครื่องมือในมือขวา : ลูกของกระดูกมือ ตามจุด grip จาก Blender */
export function holder(rig) {
  const h = new Group();
  h.position.fromArray(rig.skin.grip.pos); h.quaternion.fromArray(rig.skin.grip.quat);
  rig.hand.add(h);
  return h;
}

/** ด้ามยาวจับสองมือ : หมุนที่จับให้ด้าม (+y ของเครื่องมือ) ชี้จากมือขวาไปหามืออีกข้าง (คณิตเดียวกับภาพตรวจใน Blender) */
export function aimHolder(rig, h, other) {
  h.quaternion.fromArray(rig.skin.grip.quat);
  rig.root.updateMatrixWorld(true);
  h.getWorldPosition(_a);
  _b.fromArray(rig.skin.grip.other ?? rig.skin.grip.pos); rig.bones[other].localToWorld(_b);
  const d = _b.sub(_a);
  if (d.lengthSq() < 1e-8) return;
  rig.hand.worldToLocal(d.add(rig.hand.getWorldPosition(_a))).normalize();     // ทิศในกรอบมือ
  _q.setFromUnitVectors(_a.copy(_y).applyQuaternion(h.quaternion), d);
  h.quaternion.premultiply(_q);
}

/** ตัวคุมท่าของ rig หนึ่งตัว : weight ทุกท่าตั้งเองทุกเฟรม (ไม่ใช้ crossFade ของ three ให้ผลแน่นอน) */
export function createMotion(rig) {
  const CLIPS = clipsFor(rig.skin);
  const act = (name) => { const a = rig.mixer.clipAction(CLIPS[name]); a.setLoop(LoopRepeat, Infinity); a.play(); a.setEffectiveWeight(0); return a; };
  const idle = act('idle'), walk = act('walk'), run = CLIPS.run && act('run'), legs = act('walk_legs'), work = new Map();   // action → { w, on }
  let current = null;
  const m = {
    /** เริ่มท่างาน name ให้จบใน secs วินาที → { hitAt (วินาที), aim (ดัชนีกระดูกมืออีกข้าง หรือ -1), name } */
    play(name, secs) {
      const clip = CLIPS[name] ?? CLIPS.gather, L = clip.duration, n = Math.max(1, Math.round(secs / L)), a = rig.mixer.clipAction(clip);
      if (current) work.get(current).on = false;
      a.reset(); a.setLoop(LoopRepeat, Infinity); a.timeScale = (n * L) / secs; a.play();
      if (!work.has(a)) work.set(a, { w: 0 });
      Object.assign(work.get(a), { on: true, fade: clip.meta.fade ?? 0.15 }); current = a;
      return { hitAt: ((n - 1 + clip.meta.hit) / n) * secs, aim: clip.meta.aim, name: clip.name };
    },
    end() { if (current) work.get(current).on = false; current = null; },
    /** pace 0–1 ความเร็วเดินตามคันบังคับ · speed หน่วยเกม/วินาที · reapWalk = ถางไปเดินไป */
    update(dt, pace, speed, reapWalk) {
      let busy = 0;
      for (const [a, s] of work) {
        s.w = s.on ? Math.min(1, s.w + dt / s.fade) : Math.max(0, s.w - dt / (s.fade * FADE_OUT));
        const w = s.w * s.w * (3 - 2 * s.w);           // เข้าออกท่าแบบนุ่ม (smoothstep)
        a.setEffectiveWeight(w); busy += w;
        if (!s.on && s.w <= 0) { a.stop(); work.delete(a); }
      }
      const base = Math.max(0, 1 - busy), k = Math.min(1, Math.max(0, (pace - 0.05) / 0.35)), walkK = k * k * (3 - 2 * k);
      const rate = Math.min(WALK_MAX, Math.max(WALK_MIN, speed / CLIPS.walk.meta.speed));
      const r = Math.min(1, Math.max(0, (speed - RULE.walk * RUN_FROM) / (RULE.walk * (RUN_TO - RUN_FROM)))), runK = r * r * (3 - 2 * r);   // เร็วกว่าเดินเกินช่วงนี้ → ค่อย ๆ เปลี่ยนเป็นท่าวิ่ง
      const runWeight = run ? base * walkK * runK : 0;
      idle.setEffectiveWeight(base * (1 - walkK)); walk.setEffectiveWeight(base * walkK * (run ? 1 - runK : 1));
      run?.setEffectiveWeight(runWeight); legs.setEffectiveWeight(reapWalk ? busy * walkK * LEGS_PULL : 0);
      walk.timeScale = legs.timeScale = rate;
      if (run) run.timeScale = Math.min(RUN_MAX, Math.max(RUN_MIN, speed / CLIPS.run.meta.speed));
      rig.mixer.update(dt);
      return runWeight;
    },
  };
  return m;
}
