// heroSkin.js — ตัวเราแบบผิวต่อเนื่อง + กระดูก Mixamo + ท่าจริง (hero_skin.json จาก tools/art/blender/hero_skin.py)
// สร้าง SkinnedMesh Skeleton AnimationClip AnimationMixer จาก three core เอง (ไม่ใช้ loader · ทำงานออฟไลน์)
// ท่าหลัก : ยืน ↔ เดิน ผสมตามความเร็ว · ท่างานหนึ่งท่าต่อการกด (ยืดหดให้พอดีเวลา ms) · ถางหญ้าเดินไปด้วยได้ (ขาเดิน ตัวทำงาน)
import { AnimationClip, AnimationMixer, Bone, BufferGeometry, Color, Float32BufferAttribute, Group, LoopOnce, LoopRepeat, Quaternion, QuaternionKeyframeTrack, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3, VectorKeyframeTrack } from 'three';
import { HERO_SKIN, RULE } from './config.js';
import { BEAST } from './configAnimals.js';
import { WOUND_CLIP } from './ch1/configWound.js';
import { palmHolder } from './handGrip.js';
import { frameSkin } from './heroFrame.js';
import { squareBody, squareClips } from './heroShoulders.js';

/** ไฟล์ท่าเสริมของตัวนี้ : ชุดที่ทำคู่กับไฟล์ผิว (HERO_SKIN.motion ตามชื่อ glb ต้นทาง) · ตัวที่ไม่มีต้นทาง = ชุด 2 */
const extraFile = (skin, kind) => `./hero_${kind}${HERO_SKIN.motion[skin.source?.glb] ?? HERO_SKIN.motionOld}.json`;

/** ไฟล์ตัวเรา : ค่าเริ่มต้น HERO_SKIN.base (hero_skin4 แจ็กเก็ตช่าง) · ?hero=fx → hero_skin3.json ตัวฮู้ด · ?hero=old → hero_skin2.json ตัวเดิม · โหลดไม่ได้ → ตัวหลัก */
async function loadSkin() {
  const key = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get(HERO_SKIN.param), want = HERO_SKIN.files[key];
  const read = (file) => fetch(new URL(file, import.meta.url)).then((r) => { if (!r.ok) throw new Error(file); return r.json(); });
  const get = async (file) => { const [skin, frame] = await Promise.all([read(file), read(HERO_SKIN.frame)]); return skin.source?.glb === frame.skin ? frameSkin(skin, frame) : skin; };
  if (!want) return get(HERO_SKIN.base);
  try { return await get(want); } catch { console.warn(`hero=${key}: โหลด ${want} ไม่ได้ ใช้ตัวเดิม`); return get(HERO_SKIN.base); }
}
// หน้าที่ส่งสกินเข้า createHero เองไม่ต้องโหลดหรือเก็บสกินเริ่มต้นไว้
export const SKIN = globalThis.document?.documentElement.hasAttribute('data-custom-skin') ? null : await loadSkin();
const FADE_OUT = 1.4, WALK_MIN = 0.45, WALK_MAX = 1.8, LEGS_PULL = 3, RUN_MIN = 0.6, RUN_MAX = 1.6, RUN_FROM = 1.15, RUN_TO = 1.5;   // RUN_FROM/TO = ช่วงความเร็ว (เท่าของ RULE.walk) ที่ผสมท่าเดินเป็นวิ่ง   // ออกจากท่า = เวลาเข้าท่า (meta.fade) × FADE_OUT · RULE.walk ≈ ความเร็วคลิปเดิน
const LEGS = /^(Hips\.position|(Left|Right)(UpLeg|Leg|Foot|ToeBase)\.)/;   // ส่วนของท่าเดินที่ใช้ตอนถางไปเดินไป
const _a = new Vector3(), _b = new Vector3(), _q = new Quaternion(), _y = new Vector3(0, 1, 0);

/** สามเหลี่ยมแยกจุด (สีต่อหน้า flat) พร้อม skinIndex/skinWeight */
export function skinGeometry(outfit, skin) {
  const o = squareBody(outfit, skin);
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
function makeClips(skin, data) {
  const out = {};
  for (const [name, c] of Object.entries(data)) {
    const times = c.q.map((_, i) => i / c.fps), tracks = [];
    const animated = skin.bones.slice(0, c.q[0].length / 4);
    animated.forEach((b, j) => tracks.push(new QuaternionKeyframeTrack(`${b.name}.quaternion`, times, c.q.flatMap((row) => row.slice(j * 4, j * 4 + 4).map((v) => v / 1e4)))));
    tracks.push(new VectorKeyframeTrack('Hips.position', times, c.hips.flat().map((v) => v / 1e4)));
    out[name] = Object.assign(new AnimationClip(name, -1, tracks), { meta: c });
  }
  return out;
}

const clipsBySkin = new WeakMap();
function clipsFor(skin) {
  if (clipsBySkin.has(skin)) return clipsBySkin.get(skin);
  const out = makeClips(skin, skin.clips);
  out.walk_legs = Object.assign(new AnimationClip('walk_legs', -1, out.walk.tracks.filter((t) => LEGS.test(t.name))), { meta: skin.clips.walk });
  clipsBySkin.set(skin, out);
  return out;
}

// โหลดเมื่อเริ่มล่าเท่านั้น · รุ่น Effigy กับรุ่นเดิมมีแกนกระดูกต่างกัน
const huntLoads = new WeakMap();
export function loadHuntMotion(skin) {
  return loadExtra(skin, huntLoads, extraFile(skin, 'hunt'));
}

const fishLoads = new WeakMap();
export function loadFishMotion(skin) {
  return loadExtra(skin, fishLoads, extraFile(skin, 'fish'));
}

const sitLoads = new WeakMap();
export function loadSitMotion(skin) {
  return loadExtra(skin, sitLoads, extraFile(skin, 'sit'));
}

// ท่านั่งกับพื้นราบ หมอบนิ่ง และคลานหมอบ (hero_rest4.json จาก tools/art/blender/rest_moves.py)
const restLoads = new WeakMap();
export const loadRestMotion = (skin) => loadExtra(skin, restLoads, extraFile(skin, 'rest'));

// ท่าขึ้น/ลงม้า นั่งขี่ และท่าโจมตี (hero_act2/3.json) · ไฟล์ยังไม่มี = เงียบ ๆ ใช้ท่านั่งในโค้ดแทน
const actLoads = new WeakMap();
export function loadActMotion(skin) {
  return loadExtra(skin, actLoads, extraFile(skin, 'act'));
}

// ท่าเซตอนโดนสัตว์ป่าชน (hurtFront hurtBack) และล้มหมดแรง (fall) : hero_hurt2/3.json · ไม่มีไฟล์ = โค้ดเอนตัวแทน
const hurtLoads = new WeakMap();
export function loadHurtMotion(skin) {
  return loadExtra(skin, hurtLoads, extraFile(skin, 'hurt'));
}

// ท่าบาดแผล : ยืนกุมแผล เดินกะเผลก โดนจากข้าง ล้ม ลุก พันแผล ตาย (hero_wound4.json) · โหลดเมื่อเปิดระบบบาดแผล (ch1/woundView.js)
const woundLoads = new WeakMap();
export function loadWoundMotion(skin) {
  return loadExtra(skin, woundLoads, extraFile(skin, 'wound'));
}

// ท่าต่อสู้กับคน : ตั้งการ์ด ต่อย แทง กัน ถอยหลบ (hero_fight4.json) · ท่าของคนเฝ้าลัง (hero_foe<ชุด>.json) · โหลดเมื่อมีศัตรูในแผนที่ (ch1/foeView.js)
const fightLoads = new WeakMap(), foeLoads = new WeakMap();
export const loadFightMotion = (skin) => loadExtra(skin, fightLoads, extraFile(skin, 'fight')), loadFoeMotion = (skin) => loadExtra(skin, foeLoads, extraFile(skin, 'foe'));

function loadExtra(skin, loads, file) {
  if (!loads.has(skin)) {
    const load = fetch(new URL(file, import.meta.url)).then(r => r.json()).then(data => {
      Object.assign(clipsFor(skin), makeClips(skin, squareClips(data, skin)));
    }).catch(e => { loads.delete(skin); console.warn(file, e); });
    loads.set(skin, load);
  }
  return loads.get(skin);
}

function fishMotion(act) {
  const idle = act('fishIdle'), cast = act('fishCast'), pull = act('fishPull');
  let previous, weight = 0;
  return (dt, mode, base) => {
    if (mode !== previous) {
      if (mode === 'cast') cast.time = 0;
      if (mode === 'reel') pull.time = 0;
      previous = mode;
    }
    weight = mode ? Math.min(1, weight + dt * 8) : Math.max(0, weight - dt * 8);
    const w = base * weight;
    if (mode === 'land') pull.time = pull.getClip().duration / 2;
    pull.paused = mode === 'land';
    cast.setEffectiveWeight(mode === 'cast' ? w : 0);
    pull.setEffectiveWeight(mode === 'reel' || mode === 'land' ? w : 0);
    idle.setEffectiveWeight(mode === 'wait' || !mode ? w : 0);
    return base - w;
  };
}

const PRONE_TIME = 0.55, CRAWL_MAX = 2.6;
const toward = (w, to, k) => w + (to - w) * k;
/**
 * นั่งขี่ : rideIdle / rideWalk / rideGallop ผสมตามท่าที่ม้าเล่นอยู่ · ride = { sync: { gait, phase } | null }
 * ท่าเดินกับควบล็อกจังหวะตามม้า (เวลาของคลิป = จังหวะม้า 0–1 × ความยาวคลิป) → ตัวเราโยกพร้อมม้า · เดินและเหยาะใช้ rideWalk · ไม่มี sync = เล่นตามเวลาปกติ
 */
function rideMotion(act, clips) {
  const K = BEAST.mount.clips, idle = act(K.idle), walk = clips[K.walk] && act(K.walk), gallop = clips[K.gallop] && act(K.gallop);
  const w = { on: 0, walk: 0, gallop: 0 };
  const lock = (a, name, sync, dt) => { a.paused = false; a.timeScale = sync ? 0 : 1; if (sync) a.time = sync.phase * clips[name].duration; else a.time = (a.time + dt) % clips[name].duration; };
  return (dt, ride, base) => {
    const sync = ride?.sync, gait = sync?.gait, k = Math.min(1, dt * 9);
    w.on = toward(w.on, ride ? 1 : 0, Math.min(1, dt * 6));
    w.gallop = toward(w.gallop, gallop && gait === 'gallop' ? 1 : 0, k);
    w.walk = toward(w.walk, walk && (gait === 'walk' || gait === 'trot') ? 1 : 0, k);
    const live = base * w.on, still = Math.max(0, 1 - w.walk - w.gallop);
    idle.setEffectiveWeight(live * still); walk?.setEffectiveWeight(live * w.walk); gallop?.setEffectiveWeight(live * w.gallop);
    if (walk) lock(walk, K.walk, sync && (gait === 'walk' || gait === 'trot') ? sync : null, dt);
    if (gallop) lock(gallop, K.gallop, sync && gait === 'gallop' ? sync : null, dt);
    return base - live;
  };
}

// ปล่อยใช้เวลา 0.36 วิ รวมจังหวะคืนท่ายืน · ง้างใช้ตำแหน่งจากกติกาโดยตรง
function huntMotion(act) {
  const idle = act('lowIdle'), walk = act('lowWalk'), draw = act('draw'), release = act('release');
  draw.paused = release.paused = true;
  let low = 0;
  return (dt, state, base, walkK, speed) => {
    low = state?.low ? Math.min(1, low + dt * 6) : Math.max(0, low - dt * 6);
    const k = state?.draw, t = state?.release ?? Infinity;
    const casting = t < release.getClip().duration;
    const weight = casting ? Math.min(1, (release.getClip().duration - t) / .12) : 0;
    const aiming = k == null ? 0 : Math.min(1, k * 4);
    draw.time = (k ?? 0) * draw.getClip().duration;
    release.time = casting ? t : 0;
    draw.setEffectiveWeight(base * aiming);
    release.setEffectiveWeight(base * weight);
    const free = base * (1 - aiming - weight);
    idle.setEffectiveWeight(free * low * (1 - walkK));
    walk.setEffectiveWeight(free * low * walkK);
    walk.timeScale = Math.min(2.5, Math.max(WALK_MIN, speed / walk.getClip().meta.speed));
    return free * (1 - low);
  };
}

/** เจ็บหนัก : ยืนกุมแผลและเดินกะเผลกแทนยืนเดินปกติ (ค่อย ๆ เข้าออก) */
/** หมอบ : นิ่ง ↔ คลาน · ลงกับลุกใช้เวลา PRONE_TIME วินาที */
function proneMotion(act) {
  const idle = act('proneIdle'), crawl = act('proneCrawl');
  let w = 0;
  return (dt, on, base, walkK, speed) => {
    w = on ? Math.min(1, w + dt / PRONE_TIME) : Math.max(0, w - dt / PRONE_TIME);
    const k = w * w * (3 - 2 * w);
    idle.setEffectiveWeight(base * k * (1 - walkK)); crawl.setEffectiveWeight(base * k * walkK);
    crawl.timeScale = Math.min(CRAWL_MAX, speed / crawl.getClip().meta.speed);
    return base * (1 - k);
  };
}

function limpMotion(act) {
  const idle = act(WOUND_CLIP.idle), walk = act(WOUND_CLIP.walk);
  let w = 0;
  return (dt, on, base, walkK, speed) => {
    w = on ? Math.min(1, w + dt * 2.5) : Math.max(0, w - dt * 2.5);
    idle.setEffectiveWeight(base * w * (1 - walkK)); walk.setEffectiveWeight(base * w * walkK);
    walk.timeScale = Math.min(WALK_MAX, Math.max(WALK_MIN, speed / walk.getClip().meta.speed));
    return base * (1 - w);
  };
}

// กางแขนขวาเมื่อจุดจับหอกชิดกลางตัว กันด้ามสอดเข้าผ้าคลุม · คืนค่าก่อน mixer รอบถัดไป
function spearArm(rig) {
  const arm = rig.root.getObjectByName('RightArm'), shoulder = new Vector3();
  const joints = [arm, rig.hand.parent].map(bone => ({
    rotation: bone.quaternion, saved: new Quaternion(),
    rest: new Quaternion().fromArray(rig.skin.clips.idle.q[0], rig.bones.indexOf(bone) * 4).normalize(),
  }));
  let changed = false;
  return {
    restore() {
      if (changed) for (const j of joints) j.rotation.copy(j.saved);
      changed = false;
    },
    spread(runWeight) {
      for (const j of joints) {
        j.saved.copy(j.rotation);
        j.rotation.slerp(j.rest, runWeight * .8);
      }
      changed = true;
      rig.root.worldToLocal(rig.hand.localToWorld(_a.fromArray(rig.skin.grip.pos)));
      if (_a.x <= -.145) return;
      rig.root.worldToLocal(arm.getWorldPosition(shoulder));
      _b.copy(_a).setX(-.15).sub(shoulder).normalize();
      _a.sub(shoulder).normalize();
      arm.parent.getWorldQuaternion(_q).invert().multiply(rig.root.quaternion);
      _a.applyQuaternion(_q); _b.applyQuaternion(_q);
      arm.quaternion.premultiply(_q.setFromUnitVectors(_a, _b));
    },
  };
}

/** ตัวเราชุดหนึ่ง → { root, mesh, bones, hand, mixer } · root วางที่พื้น หมุนตาม yaw (หน้า = +z) */
export function buildSkin(outfit, mat, skin = SKIN) {
  const root = new Group(), bones = makeBones(skin), mesh = new SkinnedMesh(skinGeometry(skin.outfits[outfit] ?? skin.outfits[HERO_SKIN.fallbackOutfit], skin), mat);
  mesh.add(bones[0]); mesh.updateMatrixWorld(true); mesh.bind(new Skeleton(bones));
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  root.add(mesh);
  return { skin, root, mesh, bones, hand: bones[skin.grip.bone], mixer: new AnimationMixer(mesh) };
}

/** ที่จับเครื่องมือในมือขวา : ลูกของกระดูกมือ ที่กลางกำปั้น (handGrip.js) · ตัวที่ไม่มีข้อนิ้ว = จุด grip จาก Blender */
export function holder(rig) {
  const palm = palmHolder(rig.skin, rig.hand, 'Right');
  if (palm) return palm;
  const h = new Group();
  h.position.fromArray(rig.skin.grip.pos); h.quaternion.fromArray(rig.skin.grip.quat); h.userData.rest = h.quaternion.clone();
  rig.hand.add(h);
  return h;
}

/** ด้ามยาวจับสองมือ : หมุนที่จับให้ด้าม (+y ของเครื่องมือ) ชี้จากมือขวาไปหามืออีกข้าง (คณิตเดียวกับภาพตรวจใน Blender) */
export function aimHolder(rig, h, other) {
  h.quaternion.copy(h.userData.rest);
  rig.root.updateMatrixWorld(true);
  h.getWorldPosition(_a);
  if (rig.leftGrip) rig.leftGrip.getWorldPosition(_b); else rig.bones[other].localToWorld(_b.fromArray(rig.skin.grip.other ?? rig.skin.grip.pos));
  const d = _b.sub(_a);   // จากมือขวาไปมือซ้าย
  if (d.lengthSq() < 1e-8) return;
  d.applyQuaternion(rig.hand.getWorldQuaternion(_q).invert()).normalize();     // ทิศในกรอบมือ
  _q.setFromUnitVectors(_a.copy(_y).applyQuaternion(h.quaternion), d);
  h.quaternion.premultiply(_q);
}

/** ตัวคุมท่าของ rig หนึ่งตัว : weight ทุกท่าตั้งเองทุกเฟรม (ไม่ใช้ crossFade ของ three ให้ผลแน่นอน) */
export function createMotion(rig) {
  const CLIPS = clipsFor(rig.skin);
  const act = (name) => { const a = rig.mixer.clipAction(CLIPS[name]); a.setLoop(LoopRepeat, Infinity); a.play(); a.setEffectiveWeight(0); return a; };
  const idle = act('idle'), walk = act('walk'), run = CLIPS.run && act('run'), legs = act('walk_legs'), work = new Map();   // action → { w, on }
  let current = null, hunt = null, limp = null, guard = null, stood = null, guardW = 0, arm = null, fish = null, chair = null, flat = null, ride = null;
  const seats = new Map();   // ท่านั่งแต่ละแบบ : 'sit' บนขอน · 'sitFloor' บนพื้น
  /** เริ่มท่างานหนึ่งท่า (ท่าเก่าค่อยจางออก) */
  const launch = (clip, scale, hold = false) => {
    const a = rig.mixer.clipAction(clip);
    if (current) work.get(current).on = false;
    a.reset(); a.setLoop(hold ? LoopOnce : LoopRepeat, hold ? 1 : Infinity); a.clampWhenFinished = hold; a.timeScale = scale; a.play();
    if (!work.has(a)) work.set(a, { w: 0 });
    Object.assign(work.get(a), { on: true, fade: clip.meta.fade ?? 0.15 }); current = a;
  };
  const m = {
    floor: false,    // ที่นั่งเป็นพื้นราบ
    prone: false,    // หมอบ (ต้องโหลดชุด rest แล้ว)
    stance: null,    // ชื่อท่ายืนตั้งการ์ด | null (ต้องโหลดชุด fight แล้ว)
    /** เริ่มท่างาน name ให้จบใน secs วินาที → { hitAt (วินาที), aim (ดัชนีกระดูกมืออีกข้าง หรือ -1), name } */
    play(name, secs) {
      const clip = CLIPS[name] ?? CLIPS.gather, L = clip.duration, n = Math.max(1, Math.round(secs / L));
      launch(clip, (n * L) / secs);
      return { hitAt: ((n - 1 + (clip.meta.hit ?? 1)) / n) * secs, aim: clip.meta.aim ?? -1, name: clip.name };
    },
    has: (name) => !!CLIPS[name],
    strideOf: (name) => CLIPS[name]?.meta.speed ?? 0,
    info: (name) => (CLIPS[name] ? { dur: CLIPS[name].duration, start: CLIPS[name].meta.start ?? null } : null),
    /** เล่นท่าครั้งเดียวด้วยความเร็วจริง (ขึ้นม้า ลงม้า โจมตี) · hold = ค้างท่าสุดท้ายไว้ → { dur, hitAt (วินาที ตาม meta.hit), aim, start } | null ถ้าไม่มีคลิป */
    once(name, hold, rate = 1) {
      const clip = CLIPS[name];
      if (!clip) return null;
      launch(clip, rate, hold);
      return { dur: clip.duration, hitAt: clip.meta.hit ?? Infinity, aim: clip.meta.aim ?? -1, start: clip.meta.start ?? null, frame: clip.meta.frame ?? null };
    },
    end() { if (current) work.get(current).on = false; current = null; },
    /** pace 0–1 ความเร็วเดินตามคันบังคับ · speed หน่วยเกม/วินาที · reapWalk = ถางไปเดินไป · seated 0–1 = นั่งลงแล้วแค่ไหน · riding = { sync: { gait, phase } | null } เมื่อมีคลิป rideIdle (นั่งขี่ล็อกจังหวะตามม้า) */
    update(dt, pace, speed, reapWalk, hunting, seated = 0, riding = null, hurt = false) {
      let busy = 0;
      for (const [a, s] of work) {
        s.w = s.on ? Math.min(1, s.w + dt / s.fade) : Math.max(0, s.w - dt / (s.fade * FADE_OUT));
        const w = s.w * s.w * (3 - 2 * s.w);           // เข้าออกท่าแบบนุ่ม (smoothstep)
        a.setEffectiveWeight(w); busy += w;
        if (!s.on && s.w <= 0) { a.stop(); work.delete(a); }
      }
      const k = Math.min(1, Math.max(0, (pace - 0.05) / 0.35)), walkK = k * k * (3 - 2 * k);
      if (hunting && CLIPS.lowIdle) hunt ??= huntMotion(act);
      let base = Math.max(0, 1 - busy);
      if (seated) chair = m.floor && CLIPS.sitFloor ? 'sitFloor' : 'sit';
      if (seated && CLIPS[chair] && !seats.has(chair)) seats.set(chair, act(chair));
      for (const [name, a] of seats) a.setEffectiveWeight(name === chair ? base * seated : 0);
      if (seats.has(chair)) base *= 1 - seated;
      if (m.prone && CLIPS.proneIdle) flat ??= proneMotion(act);
      if (flat) base = flat(dt, m.prone, base, walkK, speed);
      if (riding && CLIPS[BEAST.mount.clips.idle]) ride ??= rideMotion(act, CLIPS);
      if (ride) base = ride(dt, riding, base);
      if (hunting?.fish && CLIPS.fishIdle) fish ??= fishMotion(act);
      if (fish) base = fish(dt, hunting?.fish, base);
      if (hunt) base = hunt(dt, hunting, base, walkK, speed);
      if (hurt && CLIPS[WOUND_CLIP.walk]) limp ??= limpMotion(act);
      if (limp) base = limp(dt, hurt, base, walkK, speed);
      const rate = Math.min(WALK_MAX, Math.max(WALK_MIN, speed / CLIPS.walk.meta.speed));
      const r = Math.min(1, Math.max(0, (speed - RULE.walk * RUN_FROM) / (RULE.walk * (RUN_TO - RUN_FROM)))), runK = r * r * (3 - 2 * r);   // เร็วกว่าเดินเกินช่วงนี้ → ค่อย ๆ เปลี่ยนเป็นท่าวิ่ง
      const runWeight = run ? base * walkK * runK : 0;
      if (m.stance && CLIPS[m.stance] && stood !== m.stance) { guard?.stop(); stood = m.stance; guard = act(stood); }
      guardW = guard ? toward(guardW, m.stance ? 1 : 0, Math.min(1, dt * 8)) : 0; guard?.setEffectiveWeight(base * (1 - walkK) * guardW);   // ยืนตั้งการ์ดแทนยืนปกติ
      idle.setEffectiveWeight(base * (1 - walkK) * (1 - guardW)); walk.setEffectiveWeight(base * walkK * (run ? 1 - runK : 1));
      run?.setEffectiveWeight(runWeight); legs.setEffectiveWeight(reapWalk ? busy * walkK * LEGS_PULL : 0);
      walk.timeScale = legs.timeScale = rate;
      if (run) run.timeScale = Math.min(RUN_MAX, Math.max(RUN_MIN, speed / CLIPS.run.meta.speed));
      arm?.restore();
      rig.mixer.update(dt);
      if (hunting?.holding && !hunting.fish) (arm ??= spearArm(rig)).spread(runWeight);
      return runWeight;
    },
  };
  return m;
}
