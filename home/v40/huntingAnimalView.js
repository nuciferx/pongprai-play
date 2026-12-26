// huntingAnimalView.js — ภาพสัตว์ป่าของทุ่งรอยเท้า : วาดตาม R.herd และซากตาม R.carcass (ไม่ตัดสินใจเอง) · ก้าวเท้าตามความเร็วจริง · ไก่ป่าลอยตาม h.lift · วงใต้เท้าตัวที่จะพุ่ง · ป้าย ! เมื่อสัตว์ระแวง
// รุ่น 6 : หมูป่า/หมาป่า (wolf ไม่มีไฟล์ = ใช้ boar ย้อมเทาชั่วคราว) · คลิป stalk warn charge hit recover · ซากหลายตัว (carcasses) · hit เล่นซ้ำเมื่อโดนซ้ำ
// รุ่น 7 : โหลด <ชนิด>3.glb → 2 → เดิม (เงียบเมื่อไม่มี · เจอรุ่นไหนแล้วไม่ขอรุ่นถัดไป) · คลิปใหม่ drink scratch root rest howl eat sniff groom มีตัวแทน · maul (ตัวโจมตีเล่น fight + ฝุ่นเล็ก) · eaten (ซากจาง 0.6 วิ) · ตัวไกล/นอกจอ อัปเดตท่า 1 ใน 4 เฟรมและไม่ทอดเงา
// โหลด animals/<ชนิด>3.glb ก่อน ไม่มีค่อยใช้ <ชนิด>2.glb แล้ว <ชนิด>.glb · คลิปที่ไฟล์ไม่มีใช้ตัวแทน (CLIP_FALLBACK) · ระยะก้าวอ่านจาก extras <คลิป>Stride ถ้ามี ไม่มีใช้ WILD.stride
import { AnimationMixer, Box3, Color, Frustum, Group, LoopOnce, LoopRepeat, Matrix4, Mesh, MeshBasicMaterial, OctahedronGeometry, RingGeometry, SphereGeometry, Sphere, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { ANIMALS, CARCASS, CLIP, CLIP_FALLBACK, SPEAR } from './configHuntPlay.js';
import { WILD } from './configHunting.js';
import { ANIMAL_PERF as PERF, MAUL_VIEW as MAUL, PRED_VIEW } from './configHuntView.js';

const ONCE = new Set(PRED_VIEW.once), LAY_SEC = 0.35, FALLBACK = { ...CLIP_FALLBACK, ...PRED_VIEW.clipFallback };
const KINDS = [...new Set([...Object.keys(ANIMALS), ...PRED_VIEW.kinds])], sizeOf = (kind) => ANIMALS[kind]?.size ?? PRED_VIEW.size[kind] ?? { len: 0.5, h: 0.4 };
const loads = new Map();
const url = (file) => new URL(`./animals/${file}.glb`, import.meta.url).href;
/** ระยะก้าวจาก extras ของโหนดใดก็ได้ในไฟล์ : { walkStride: 0.18, ... } → { walk: 0.18, ... } */
function stridesOf(scene) {
  const out = {};
  scene.traverse((o) => { for (const [k, v] of Object.entries(o.userData ?? {})) if (/Stride$/.test(k) && Number.isFinite(v)) out[k.slice(0, -6)] = v; });
  return out;
}
/** โหลดไฟล์เดียว (รุ่น 2 ก่อนรุ่นเดิม) · ไม่ได้ = null */
async function fetchFile(loader, kind) {
  const files = PRED_VIEW.files[kind] ?? [`${kind}3`, `${kind}2`, kind];
  for (const [i, file] of files.entries()) {
    try {
      const gltf = await loader.loadAsync(url(file));
      const have = new Set(gltf.animations.map((c) => c.name)), lost = Object.values(CLIP).filter((n) => !have.has(n) && !(n in FALLBACK));
      if (lost.length) console.warn(`[hunting] ${file}.glb ขาดคลิป ${lost.join()}`);
      return { gltf, strides: stridesOf(gltf.scene), file };
    } catch (e) { if (i === files.length - 1) console.warn(`[hunting] โหลด ${file}.glb ไม่ได้:`, e?.message ?? e); }
  }
  return null;
}
/** โหลดรุ่น 2 ก่อน ไม่มี/เสีย = รุ่นเดิม · ไม่มีเลยแต่มีตัวแทน (PRED_VIEW.stand) = ใช้ตัวแทนย้อมสี · ไม่ได้ทั้งหมด = null (ไม่วาดตัวนั้น) */
async function load(kind) {
  const loader = new GLTFLoader(), own = await fetchFile(loader, kind), alt = PRED_VIEW.stand[kind];
  if (own) return { ...own, lit: PRED_VIEW.lit[kind] };
  if (!alt) return null;
  const m = await fetchFile(loader, alt.use);
  if (m) console.warn(`[hunting] ใช้ ${m.file}.glb แทน ${kind} ชั่วคราว`);
  return m && { ...m, tint: alt.tint, scale: alt.scale };
}
const model = (kind) => { if (!loads.has(kind)) loads.set(kind, load(kind)); return loads.get(kind); };

/** วัสดุสำเนาที่ย้อมสี (ตัวแทนชั่วคราว) : คูณสีเดิมด้วยสีที่ให้ */
function tinted(mat, color) {
  const list = Array.isArray(mat) ? mat : [mat], out = list.map((x) => { const c = x.clone(); c.color?.multiply(new Color(color)); return c; });
  return Array.isArray(mat) ? out : out[0];
}
/** วัสดุสำเนาที่สว่างขึ้น (PRED_VIEW.lit) */
function brighten(mat, { gain, glow }) {
  const c = mat.clone(); c.color.multiplyScalar(gain); c.emissive.copy(c.color); c.emissiveIntensity = glow;
  return c;
}
/** ตัวหนึ่งตัวจากโมเดลที่โหลดแล้ว → { root, model, mixer, actions, strides } */
function body(m) {
  const root = new Group(), obj = clone(m.gltf.scene), mixer = new AnimationMixer(obj), actions = {};
  const meshes = [];
  obj.traverse((o) => { if (o.isMesh) { meshes.push(o); o.castShadow = true; o.frustumCulled = false; if (m.tint) o.material = tinted(o.material, m.tint); if (m.lit) o.material = brighten(o.material, m.lit); } });
  if (m.scale) obj.scale.setScalar(m.scale);
  for (const c of m.gltf.animations) actions[c.name] = mixer.clipAction(c);
  root.add(obj);
  return { root, obj, mixer, actions, strides: m.strides, cur: null, name: null, acc: 0, slot: slots++, shadow: true, meshes };
}
/** เล่นคลิป (ผสม WILD.fade · die/takeoff/hit ครั้งเดียวค้างเฟรมสุดท้าย) · คืนชื่อคลิปที่เล่นจริง (ใช้หาระยะก้าว) */
function clipName(b, want) {
  for (let n = want, i = 0; n && i < 4; n = FALLBACK[n], i++) if (b.actions[n]) return n;
  return 'idle';
}
function play(b, want) {
  const name = clipName(b, want), next = b.actions[name];
  if (!next || (next === b.cur && !b.replay)) return b.name;
  const again = next === b.cur; b.replay = false;
  const once = ONCE.has(name);
  next.reset().setLoop(once ? LoopOnce : LoopRepeat, Infinity).setEffectiveWeight(1); next.clampWhenFinished = once; next.play();
  if (b.cur && !again) b.cur.crossFadeTo(next, WILD.fade, false);
  b.cur = next; b.name = name;
  return name;
}
/** เท้าไม่ไถล : หนึ่งรอบคลิปเดินได้เท่าก้าวของชนิดนั้น */
function pace(b, h, name) {
  const stride = b.strides[name] ?? WILD.stride[h.kind]?.[name];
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
  const m = new Mesh(new RingGeometry(0.86, 1, 40), new MeshBasicMaterial({ color: WILD.mark.target, transparent: true, opacity: 0.8, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m);
  return m;
}
const BITE = PRED_VIEW.bite;
let slots = 0;
const hitOf = (kind) => ANIMALS[kind]?.hit ?? SPEAR.hit;

/* ---------- ซาก ---------- */
/** ซากหนึ่งตัว : เล่น die ครั้งเดียวค้างเฟรมสุดท้าย (เพิ่งโดน = ตั้งแต่ต้น · เปิดเซฟใหม่ = เฟรมสุดท้ายเลย) · ไม่มีคลิป die = พลิกตัวนอนตะแคงแนบพื้นด้วยโค้ด */
function carcassBody(m, c) {
  const b = body(m), die = b.actions[CARCASS.clip];
  b.lay = 1; b.dead = true;
  if (die) {
    die.reset().setLoop(LoopOnce, 1); die.clampWhenFinished = true; die.play();
    if (!c.fresh) { die.time = die.getClip().duration; b.mixer.update(0); }
    b.cur = die; return b;
  }
  b.actions.idle?.reset().play(); b.mixer.update(0);
  b.lay = c.fresh ? 0 : 1; b.flat = flatLift(b);
  return b;
}
/** ยกตัวที่พลิกนอนตะแคงแล้วให้แนบพื้นพอดี (ไม่จม ไม่ลอย) */
function flatLift(b) {
  b.obj.rotation.z = CARCASS.lay; b.obj.position.y = 0; b.root.updateMatrixWorld(true);
  const low = -new Box3().setFromObject(b.obj).min.y;
  b.obj.rotation.z = 0;
  return low;
}
function poseCarcass(b, c, y, dt, tick) {
  b.root.position.set(c.x, y, c.z); b.root.rotation.y = c.yaw;
  if (b.flat === undefined) { tick(b, dt, c.x, y, c.z); return; }
  b.lay = Math.min(1, b.lay + dt / LAY_SEC);
  b.obj.rotation.z = CARCASS.lay * b.lay; b.obj.position.y = b.flat * b.lay;
}

/** ซากจางหาย (eaten) : วัสดุสำเนาโปร่งแสง ค่อย ๆ ใสนุ่ม ๆ */
const fadable = (mat) => (Array.isArray(mat) ? mat.map(fadable) : Object.assign(mat.clone(), { transparent: true, depthWrite: false }));
const setOpacity = (mat, k) => (Array.isArray(mat) ? mat : [mat]).forEach((x) => { x.opacity = k; });
function startFade(b) { b.fade = 0; b.meshes.forEach((o) => { o.material = fadable(o.material); o.castShadow = false; }); }
function fadeStep(b, dt) {
  b.fade += dt;
  const k = Math.max(0, 1 - b.fade / MAUL.fadeSec), soft = k * k * (3 - 2 * k);
  b.meshes.forEach((o) => setOpacity(o.material, soft));
  if (k <= 0) { b.root.visible = false; b.done = true; }
}

/** → { ready, update(dt, t, herd, targetId, carcasses), event(e) } · targetId = ตัวที่ปุ่มพุ่งจะเล็ง (null = ไม่มีวง) · carcasses = รายการซาก (R.carcasses) ไม่ส่ง = [herd.carcass] เดิม */
export function createAnimalView(v, S) {
  const bodies = new Map(), dead = new Map(), ring = footRing(v.scene);
  const cull = { frustum: new Frustum(), pv: new Matrix4(), sph: new Sphere(), p: new Vector3(), n: 0 };
  let models = {};
  const ready = Promise.all(KINDS.map(async (k) => [k, await model(k)])).then((list) => { models = Object.fromEntries(list); });
  function bodyOf(h) {
    if (!bodies.has(h.id) && models[h.kind]) {
      const b = body(models[h.kind]); b.mark = warning(); v.scene.add(b.root, b.mark.g); bodies.set(h.id, b);
    }
    return bodies.get(h.id);
  }
  function mark(b, h, y, t) {
    const color = h.visible ? WILD.mark[h.state] : null;
    b.mark.g.visible = !!color; if (!color) return;
    b.mark.mat.color.set(color); b.mark.g.position.set(h.x, y + sizeOf(h.kind).h + 0.16 + Math.sin(t * 9) * 0.025, h.z);
  }
  function target(h, y) {
    ring.visible = true; ring.position.set(h.x, y + 0.03, h.z); ring.scale.setScalar(hitOf(h.kind));
  }
  /** ตัวไกลกล้อง/นอกจอ : ไม่ทอดเงา · ขยับท่า 1 ใน PERF.skip เฟรม (เก็บ dt ไว้ชดเชย) */
  function tick(b, dt, x, y, z) {
    cull.p.set(x, y + 0.3, z);
    const far = cull.p.distanceTo(v.camera.position) > PERF.far || !cull.frustum.intersectsSphere(cull.sph.set(cull.p, PERF.radius));
    if (b.shadow === far && b.fade === undefined) { b.shadow = !far; b.meshes.forEach((o) => { o.castShadow = !far; }); }
    b.acc += dt; if (far && (cull.n + b.slot) % PERF.skip) return;
    b.mixer.update(b.acc); b.acc = 0;
  }
  function refreshCull() {
    const c = v.camera; c.updateMatrixWorld(); cull.pv.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); cull.frustum.setFromProjectionMatrix(cull.pv); cull.n++;
  }
  /** ซากบนพื้นตอนนี้ (หลายตัว) : ตัวที่ id ไม่อยู่ในรายการแล้ว = เก็บไปแล้วหรือเก่าสุดหาย ถอดออกจากฉาก */
  function carcasses(dt, list) {
    const ids = new Set(list.map((c) => c.id));
    for (const [id, b] of dead) if (!ids.has(id) && (b.fade === undefined || b.done)) { v.scene.remove(b.root); dead.delete(id); }
    for (const b of dead.values()) if (b.fade !== undefined && !b.done) fadeStep(b, dt);
    for (const c of list) {
      if (!models[c.kind]) continue;
      if (!dead.has(c.id)) { const b = carcassBody(models[c.kind], c); v.scene.add(b.root); dead.set(c.id, b); }
      const b = dead.get(c.id); if (!b.done) poseCarcass(b, c, S.footY(c.x, c.z), dt, tick);
    }
  }
  /** สัตว์ล้อมกัดสัตว์ (maul) : ตัวโจมตี (by) เล่น fight MAUL.sec วินาที + ฝุ่นเล็ก ที่ตัวเหยื่อ (ไม่มีเลือด) */
  function maul(e) {
    const a = bodies.get(e.by); if (a) a.maul = MAUL.sec;
    if (Number.isFinite(e.x) && Number.isFinite(e.z)) v.burst({ x: e.x, y: S.footY(e.x, e.z), z: e.z }, MAUL.dust.color, MAUL.dust.n);
  }
  /** โดนอาวุธแต่ไม่ล้ม (wound) : เล่น hit ซ้ำแม้คลิปเดิมกำลังค้างอยู่ · maul · eaten (ซากหมด จางหาย) */
  function event(e) {
    if (e.type === 'maul') return maul(e);
    if (e.type === 'eaten') { const c = dead.get(e.id); if (c && c.fade === undefined) startFade(c); return; }
    const b = e.type === 'wound' || e.type === 'hurt' ? bodies.get(e.id) : null; if (!b) return;
    if (e.type === 'wound') { b.replay = true; b.bite = 0; } else b.bite = BITE.sec;
  }
  /** ชนโดนคนแล้วตั้งหลักอยู่ = ท่างับ/ขวิด · นอกนั้นตามสมอง */
  function clipFor(b, h, dt) {
    if (b.maul > 0) { b.maul -= dt; return MAUL.clip; }
    b.bite = h.state === 'recover' ? Math.max(0, (b.bite ?? 0) - dt) : h.state === 'charge' ? b.bite : 0;
    return b.bite > 0 ? BITE.clip : h.clip;
  }
  function update(dt, t, herd, targetId, list) {
    ring.visible = false; refreshCull();
    for (const [id, b] of bodies) if (b.root.visible && !herd.some((h) => h.id === id)) { b.root.visible = false; b.mark.g.visible = false; }   // ตัวที่หลุดจากรายการ (ล้มแล้ว/ถูกเอาออก) ไม่ค้างบนจอ
    for (const h of herd) {
      const b = bodyOf(h); if (!b) continue;
      const y = S.footY(h.x, h.z);
      b.root.visible = h.visible; mark(b, h, y + (h.lift ?? 0), t); if (!h.visible) continue;
      b.root.position.set(h.x, y + (h.lift ?? 0), h.z); b.root.rotation.y = h.yaw;
      pace(b, h, play(b, clipFor(b, h, dt))); tick(b, dt, h.x, y, h.z);
      if (h.id === targetId && !(h.lift > 0) && !PRED_VIEW.kinds.includes(h.kind)) target(h, y);
    }
    carcasses(dt, list ?? (herd.carcass ? [herd.carcass] : []));
  }
  return { ready, update, event };
}
