// foeView.js — ภาพคนเฝ้าลัง : ตัวคน ท่าตามสมอง (foeRules.js) ไม้ในมือ เลือด คำพูด และลังที่ถูกเปิด · ไม่ตัดสินใจเอง ไม่แก้สถานะเกม
import { CylinderGeometry, BoxGeometry, Color, Group, Mesh, MeshStandardMaterial } from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { buildSkin, createMotion, holder, loadFoeMotion } from '../heroSkin.js';
import { createHandPose } from '../handPose.js';
import { WILD } from '../configHunting.js';
import { FOE_CLIP as C, FOE_SPOT, FOE_TEXT as T, FOE_VIEW as V } from './configFoe.js';
import { WOUND_VIEW as W } from './configWound.js';
import { paintBody } from './woundBlood.js';
import { createFoeSound } from '../sounds/foeSound.js';

const WORLD = 0.46, MOVES = Object.freeze({ work: C.work, step: C.step, back: C.back, limp: C.limp });
const ONCE = Object.freeze({ swing: C.swing, shove: C.shove, yield: C.yield, dead: C.dead }), STANDS = Object.freeze({ warn: C.warn, look: null, work: null, flee: null });
const flat = (color) => new MeshStandardMaterial({ color, roughness: 0.95, flatShading: true });

/** ท่อนไม้ : ด้ามเรียวอยู่ในมือ ปลายหนา · แกน +y เหมือนเครื่องมือทุกชิ้น */
function makeClub() {
  const { len, top, grip, hold, color } = V.club, box = new Group(), stick = new Mesh(new CylinderGeometry(top * WORLD, grip * WORLD, len * WORLD, 7), flat(color));
  stick.position.y = (len / 2 - hold) * WORLD; stick.castShadow = true; box.add(stick);
  return box;
}
/** ลัง · open() = งัดแล้ว */
async function makeCrate(m) {
  const K = V.crate, { x, z, yaw } = FOE_SPOT.crate, { scene } = await new GLTFLoader().loadAsync(new URL(K.file, import.meta.url).href), box = new Group(), body = scene.getObjectByName(K.node);
  body.position.set(0, 0, 0); body.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); box.add(body);
  const open = new Group(), hole = new Mesh(new BoxGeometry(0.48, 0.006, 0.33), flat(K.dark)); hole.position.y = K.top; open.add(hole);
  for (const [px, pz, rx, ry] of [[0.02, 0.33, -1.05, 0.06], [0.12, 0.42, -1.5, -0.35]]) { const plank = new Mesh(new BoxGeometry(0.58, 0.02, 0.15), flat(K.wood)); plank.position.set(px, rx < -1.4 ? 0.03 : 0.1, pz); plank.rotation.set(rx < -1.4 ? 0 : rx, ry, 0); plank.castShadow = plank.receiveShadow = true; open.add(plank); }
  open.visible = false; box.add(open); box.scale.setScalar(K.scale); box.position.set(x, m.foot(x, z), z); box.rotation.y = yaw; m.v.scene.add(box);
  return (on) => { open.visible = on; };
}

/** ท่าตามสมอง : ท่าครั้งเดียวเริ่มใหม่เมื่อ turn เปลี่ยน · ก้าว ถอย งัด เร่งตามความเร็วจริง · วิ่งและยืนเฉยใช้ท่าพื้นของตัว */
function createActor(motion) {
  let key = '', held = 0;
  const pick = (s) => {
    if (s.mode === 'stun') return [C[s.hit] ?? C.stun, true];
    if (s.mode === 'dead' && s.fwd) return [C.fell, true];
    if (ONCE[s.mode]) return [ONCE[s.mode], true];
    return [MOVES[s.moved] ?? (s.moved === 'run' ? null : s.mode in STANDS ? STANDS[s.mode] : C.stand), false];
  };
  return (s, dt) => {
    const [name, once] = pick(s), now = once ? `${name}${s.turn}` : name ?? '';
    held += dt;
    if (now !== key && (once || held > V.settle)) {
      key = now; held = 0;
      if (!name) motion.end(); else { const stride = motion.strideOf(name); motion.once(name, once, stride ? Math.min(V.rate, s.speed / stride) : 1); }
    }
    const run = s.moved === 'run';
    motion.update(dt, run ? 1 : 0, run ? s.speed : 0, false);
  };
}

export async function createFoeView(m) {
  const { g, v, hud, foot, rules: { foe } } = m, s = foe.state;
  const skin = await fetch(new URL(V.skin, import.meta.url)).then((r) => r.json()), opened = await makeCrate(m);
  await loadFoeMotion(skin);
  const rig = buildSkin(V.outfit, v.solid, skin), motion = createMotion(rig), act = createActor(motion), grip = holder(rig), hands = createHandPose(rig, skin.hands), club = makeClub(), blood = paintBody(rig.mesh, v.solid);
  rig.mesh.castShadow = true; grip.add(club); v.scene.add(rig.root);
  const voice = createFoeSound(m);
  let wet = 0, drip = 0, dropped = false, clock = 0, turn = -1;

  /** ไม้หลุดมือลงพื้นข้างตัว */
  function letGo() {
    dropped = true; voice.dropped(); grip.remove(club); v.scene.add(club);
    club.position.set(s.x - Math.cos(s.yaw) * 0.2, foot(s.x, s.z) + V.club.top * WORLD, s.z + Math.sin(s.yaw) * 0.2); club.rotation.set(Math.PI / 2, 0, s.yaw + 0.7);
  }
  function bleed(dt) {
    const w = s.wound, on = w?.left > 0 && !s.end;
    wet += ((w ? 0.45 + 0.3 * w.level : 0) - wet) * Math.min(1, dt / W.grow); blood.set([wet, w?.level > 1 ? wet : 0], false);
    if (!on || (drip -= dt) > 0) return;
    drip = W.drop.every[w.level]; m.blood?.drop({ x: s.x + (Math.random() - 0.5) * 0.14, z: s.z + (Math.random() - 0.5) * 0.14 }, W.drop.r * (0.6 + Math.random()));
  }
  function place() { rig.root.position.set(s.x, foot(s.x, s.z), s.z); rig.root.rotation.y = s.yaw; }
  const line = (key, n) => { const list = T[key]; if (list) hud.say(list[n % list.length]); };
  const puff = (e, what, n, size) => v.burst({ x: e.x, y: foot(e.x, e.z) + 0.38, z: e.z }, what, n, size);
  opened(s.crate);
  const ON = {
    'foe-say': (e) => line(e.key, e.n),
    'foe-hit': (e) => (e.level ? puff(e, W.wet, V.splash, V.size) : puff(e, WILD.puff, 4)),
    parry: (e) => puff(e, WILD.puff, 5),
    foeCrate: () => opened(true),
    'foe-end'(e) { if (e.end === 'dead') m.blood?.drop({ x: s.x, z: s.z }, V.pool.r, V.pool.secs, 999); },
  };
  return {
    event(e) { ON[e.type]?.(e); voice.event(e); },
    update(dt) {
      const now = foe.view(); voice.update(dt, now);
      rig.root.visible = now.mode !== 'gone'; if (!rig.root.visible) { if (!dropped) club.visible = false; return; }
      if (now.turn !== turn) { turn = now.turn; clock = 0; } clock += dt;
      if (!dropped && V.drop[now.mode] !== undefined && clock > V.drop[now.mode]) letGo();
      place(); act(now, dt); bleed(dt);
      hands.update(dt, { right: dropped ? undefined : 1, tool: !dropped, working: false, runWeight: 0 });
    },
  };
}
