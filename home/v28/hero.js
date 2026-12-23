// hero.js — ตัวเรา : เดิน ชนสิ่งกีดขวาง ท่าทำงานหนึ่งครั้งต่อการกด และเครื่องมือในมือ
// ตัวเป็นผิวต่อเนื่องผูกกระดูก Mixamo ขยับด้วยท่าจริงจากไลบรารี (heroSkin.js · ปั้นและส่งออกจาก tools/art/blender/hero_skin.py)
// ความสูงคน 0.805 หน่วย (1.75 ม. × 0.46) ตัวส่งออกคูณให้แล้ว ในเกมวางสเกล 1
import { boundsOf, buildStaticModel, lerp } from 'rig3d';
import { LAND, OUTFIT, PLACE, RULE, TREES } from './config.js';
import { SKIN, aimHolder, buildSkin, createMotion, holder, loadFishMotion, loadHuntMotion, loadSitMotion } from './heroSkin.js';
import { createHandPose } from './handPose.js';
import { addGhost } from './heroGhost.js';
import { sitPose } from './heroSeat.js';
import { height, isWet } from './plot.js';

export const RADIUS = 0.24;
const TURN = 11, REAP_WALK = 0.7, SIT_TIME = 0.45;   // SIT_TIME = วินาทีที่ใช้นั่งลงหรือลุกขึ้น

/** สิ่งกีดขวาง : วงกลม { x, z, r } หรือกล่องตั้งฉาก { x, z, w, d } · rooms = กล่องผนัง บานประตู เฟอร์นิเจอร์ของบ้านและโรงเก็บของ (walkIn.js) */
export function createBlocks(P, g, extra, rooms) {
  const circles = [...extra, ...TREES.map(([x, z]) => ({ x, z, r: 0.16 })), { ...PLACE.pump, r: 0.4 }, { ...PLACE.car, r: 0.55 }, { x: PLACE.car.x + 0.35, z: PLACE.car.z + 0.55, r: 0.4 }];
  const boxes = rooms;
  const live = [...P.rocks.map((p, i) => ({ ...p, r: 0.34, on: () => g.rocks[i] })), ...P.logs.map((p, i) => ({ ...p, r: 0.34, on: () => g.logs[i] }))];
  const edge = (p) => {
    const A = LAND.plot - 0.3, open = g.gate <= 0 && Math.abs(p.z - PLACE.gate.z) < 0.75;
    p.x = Math.min(open ? A + 1.6 : A, Math.max(-A, p.x)); p.z = Math.min(A, Math.max(-A, p.z));
  };
  return (p, from) => {
    for (const b of boxes) {
      if (b.on && !b.on()) continue;
      const dx = p.x - b.x, dz = p.z - b.z, ox = b.w / 2 + RADIUS - Math.abs(dx), oz = b.d / 2 + RADIUS - Math.abs(dz);
      if (ox > 0 && oz > 0) { if (ox < oz) p.x += Math.sign(dx) * ox; else p.z += Math.sign(dz) * oz; }
    }
    for (const c of [...circles, ...live.filter((l) => l.on())]) { const d = Math.hypot(p.x - c.x, p.z - c.z) || 1e-6, r = c.r + RADIUS; if (d < r) { p.x = c.x + (p.x - c.x) / d * r; p.z = c.z + (p.z - c.z) / d * r; } }
    edge(p);
    if (isWet(p.x, p.z)) { if (!isWet(p.x, from.z)) p.z = from.z; else if (!isWet(from.x, p.z)) p.x = from.x; else { p.x = from.x; p.z = from.z; } }
  };
}

/** ด้านยาวสุดของโมเดล (หน่วยเกม) */
function longest(model) {
  let b = null;
  for (const part of Object.values(model.parts)) { const p = boundsOf(part); b = b ? b.map((v, i) => (i < 3 ? Math.min(v, p[i]) : Math.max(v, p[i]))) : p; }
  return Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]);
}

/** ชุดหนึ่ง : ตัวผิว+กระดูก ตัวคุมท่า และเครื่องมือทุกชิ้นในที่จับมือขวา (ซ่อนไว้ ย่อเป็นขนาดจริงตาม skin.tools เมตร) */
function dress(art, mat, id, fixedGrip, skin) {
  const rig = buildSkin(OUTFIT[id].model, mat, skin), grip = holder(rig), tools = {};
  for (const [key, metres] of Object.entries(skin.tools)) {
    const m = buildStaticModel(art.tools[key], mat, { scale: 1 });
    m.scale.setScalar((metres * skin.world) / longest(art.tools[key])); m.visible = false;
    grip.add(m); tools[key] = m;
  }
  return { rig, grip, tools, motion: createMotion(rig), hands: createHandPose(rig, skin.hands, fixedGrip) };
}

/** ground = { collide(p, from), height(x,z) } · outfit = คีย์ใน OUTFIT → { at, yaw, busy, outfit, root, move(dir, dt, slow), start(offer, onHit), update(dt, t), wear(id) } */
export function createHero(scene, art, mat, at, { collide, height: floor = height, outfit = 'scavenger', fixedGrip, skin = SKIN, ghost = false }) {
  const worn = {}, hero = { at: { x: at.x, z: at.z }, yaw: at.yaw ?? 0, busy: null, pace: 0, speed: 0, outfit: null, root: null, sit: false, hipsY: 0, seat: null };
  let cur = null, y = floor(at.x, at.z), seated = 0, bench = null;
  const hunt = huntingPose(hero, skin);
  /** เปลี่ยนชุดทันที : ตำแหน่งและท่าตามมาเอง (update ทุกเฟรมวางให้ใหม่) */
  hero.wear = (id) => {
    if (!OUTFIT[id] || id === hero.outfit) return;
    if (cur) { scene.remove(cur.rig.root); cur.motion.end(); }
    if (!worn[id]) { worn[id] = dress(art, mat, id, fixedGrip, skin); if (ghost) addGhost(worn[id].rig.mesh); }
    cur = worn[id]; hero.outfit = id; hero.root = cur.rig.root; hero.spearGrip = cur.grip;
    scene.add(cur.rig.root); place();
  };
  const ease = () => seated * seated * (3 - 2 * seated);
  /** นั่งอยู่ : ภาพเลื่อนไปที่ที่นั่ง ส่วน hero.at คงอยู่จุดที่ยืนก่อนนั่ง (ลุกแล้วกลับมายืนที่เดิม ไม่ติดในขอน) */
  const place = () => { const k = ease(), s = bench ?? hero.at; cur.rig.root.position.set(lerp(hero.at.x, s.x, k), y, lerp(hero.at.z, s.z, k)); cur.rig.root.rotation.y = hero.yaw; };
  hero.prepareSit = () => loadSitMotion(skin);
  /** hero.seat = { x, z, yaw } ที่นั่ง | null = ลุก */
  const settle = (dt) => {
    if (hero.seat) { bench = hero.seat; turnTo(bench.yaw, dt * 0.8); }
    seated = Math.min(1, Math.max(0, seated + (hero.seat ? dt : -dt) / SIT_TIME));
    if (!seated) bench = null;
  };
  const turnTo = (want, dt) => { const d = Math.atan2(Math.sin(want - hero.yaw), Math.cos(want - hero.yaw)); hero.yaw += d * Math.min(1, dt * TURN); };
  hero.move = (dir, dt, slow) => {
    const reaping = hero.busy?.offer.anim === 'reap', k = reaping ? REAP_WALK : 1, len = hero.busy && !reaping ? 0 : Math.min(1, Math.hypot(dir.x, dir.z)) * k;   // ถางไปเดินไปได้ งานอื่นต้องยืนทำ
    hero.pace = lerp(hero.pace, len, Math.min(1, dt * 10));
    hero.speed = RULE.walk * slow * hero.pace;
    if (len < 0.05) return;
    const from = { ...hero.at }, v = RULE.walk * slow * dt * k;
    hero.at.x += dir.x * v; hero.at.z += dir.z * v; collide(hero.at, from);
    if (!reaping) turnTo(Math.atan2(dir.x, dir.z), dt);
  };
  /** เล่นท่าตาม offer.anim นาน offer.ms · onHit ตรงจังหวะกระทบของท่า (จากตารางท่าใน hero_moves.py) */
  hero.start = (offer, onHit) => {
    const plan = cur.motion.play(offer.anim, offer.ms / 1000);
    hero.busy = { offer, onHit, t: 0, hit: false, need: offer.ms / 1000, hitAt: plan.hitAt, aim: plan.aim };
  };
  hero.update = (dt) => {
    const b = hero.busy;
    if (b) {
      b.t += dt;
      turnTo(Math.atan2(b.offer.at.x - hero.at.x, b.offer.at.z - hero.at.z), dt * 1.6);
      if (!b.hit && b.t >= b.hitAt) { b.hit = true; b.onHit(); }
      if (b.t >= b.need) { hero.busy = null; cur.motion.end(); }
    }
    y = lerp(y, floor(hero.at.x, hero.at.z), Math.min(1, dt * 12)); settle(dt); place();
    const sit = hero.sit && !b, pose = hunt(dt, sit || b);
    const runWeight = cur.motion.update(dt, sit ? 0 : hero.pace, sit ? 0 : hero.speed, b?.offer.anim === 'reap', pose, ease());
    if (sit) hero.hipsY = sitPose(cur.rig.root);   // นั่งบนม้า : ท่า idle + ขาคร่อม (ใช้เมื่อกำลังขี่ ไม่ได้ทำงาน)
    cur.hands.update(dt, { tool: hero.busy?.offer.tool || pose?.holding || pose?.fish, aim: hero.busy?.aim, working: !!hero.busy, runWeight });
    hold(cur, hero.busy);
  };
  hero.wear(OUTFIT[outfit] ? outfit : 'scavenger');
  return hero;
}

function huntingPose(hero, skin) {
  const state = { low: false, draw: null, release: Infinity, holding: false };
  let ready, fishReady;
  hero.prepareFish = () => fishReady ??= loadFishMotion(skin);
  hero.fish = (mode, yaw) => {
    state.fish = mode;
    if (!mode) return;
    hero.prepareFish();
    hero.yaw = yaw;
  };
  hero.prepareSpear = () => ready ??= loadHuntMotion(skin);
  hero.crouch = on => { if (on) hero.prepareSpear(); state.low = on; };
  hero.aim = (k, yaw) => {
    state.draw = k == null ? null : Math.max(0, Math.min(1, k));
    if (k == null) return;
    hero.prepareSpear();
    hero.yaw = yaw;
    state.release = Infinity;
  };
  hero.throwSpear = () => {
    hero.prepareSpear();
    state.draw = null;
    state.release = 0;
    state.holding = false;
  };
  hero.holdSpear = on => { state.holding = on; };
  return (dt, blocked) => {
    if (!ready && !state.fish) return;
    state.release += dt;
    return blocked ? undefined : state;
  };
}

/** เครื่องมือของงานที่ทำอยู่ปรากฏในมือ · ด้ามยาวสองมือหันด้ามหามืออีกข้าง */
function hold(cur, b) {
  for (const [key, m] of Object.entries(cur.tools)) m.visible = b?.offer.tool === key;
  if (b?.offer.tool && b.aim >= 0) aimHolder(cur.rig, cur.grip, b.aim);
  else cur.grip.quaternion.fromArray(cur.rig.skin.grip.quat);
}
