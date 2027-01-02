// gunPose.js — ท่าของตัวเรากับอาวุธยิง : วางอาวุธเทียบอก บิดอก แล้วให้สองแขนเอื้อมไปจับ (armIk.js) ทับบนท่ายืน เดิน ย่อ ที่มีอยู่
// hero.overlay = { left, right (แรงกำ), restore(), apply(dt) } เรียกจาก hero.js · ตำแหน่งอาวุธเป็นลูกของ hero.root จึงไม่สั่นตามมือ
import { Group, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { ANCHOR, BODY, ELBOW, FEEL, KICK, TRAVEL } from './configGunPose.js';
import { createArm, turnWorld } from './armIk.js';
import { createGunBody } from './gunBody.js';
import { LOWER } from './configGunMoves.js';
import { BOW, CROSSBOW, SHOTGUN } from './configGuns.js';

const RAD = Math.PI / 180, CM = 0.01 * FEEL.world, UP = new Vector3(0, 1, 0), MODEL = new Quaternion().setFromAxisAngle(UP, -Math.PI / 2), SIDES = Object.freeze({ r: 'Right', l: 'Left' });
const root3 = ([right, up, fwd]) => new Vector3(-right, up, fwd);
/** กรอบมือจากแนวด้ามกับทิศปลายนิ้ว */
function facing(up, tip) {
  const y = up.clone().normalize(), z = tip.clone().addScaledVector(y, -tip.dot(y)).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(y, z), y, z));
}
const onGun = Object.fromEntries(Object.entries(ANCHOR).map(([id, set]) => [id, Object.fromEntries(Object.entries(set).map(([k, a]) => [k, { p: new Vector3(...a.p), q: facing(new Vector3(...a.up), new Vector3(...a.tip)) }]))]));
const onBody = Object.fromEntries(Object.entries(BODY).map(([k, a]) => [k, { p: root3(a.p).multiplyScalar(FEEL.world), q: facing(root3(a.up), root3(a.tip)) }]));
const NONE = Object.freeze([0, 0, 0]), damp = (k, dt) => 1 - Math.exp(-k * dt);

export function createGunPose(hero) {
  const mount = new Group(), rigs = new Map(), hands = { r: { p: new Vector3(), q: new Quaternion(), w: 0, fresh: true }, l: { p: new Vector3(), q: new Quaternion(), w: 0, fresh: true } };
  const now = { p: new Vector3(), q: new Quaternion(), twist: 0, lean: 0, tilt: 0, seat: 0, cheek: new Vector3(), press: [0, 0] }, pocket = new Vector3(), chest = new Vector3(), v1 = new Vector3(), v2 = new Vector3(), q1 = new Quaternion(), q2 = new Quaternion(), wrist = new Vector3();
  const clip = createGunBody(hero), palm = new Vector3();
  let frame = null, id = null, show = 0, saved = null;
  mount.visible = false;

  function parts() {
    if (!rigs.has(hero.root)) {
      const bone = (n) => hero.root.getObjectByName(n), all = new Map([...LOWER, 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...['Left', 'Right'].flatMap((s) => ['Arm', 'ForeArm', 'Hand'].map((n) => s + n))].map((n) => [n, bone(n)])), rig = { root: hero.root, skin: hero.skin };
      rigs.set(hero.root, { all, spine: ['Spine1', 'Spine2'].map(bone), neck: bone('Neck'), head: bone('Head'), arms: { r: createArm(rig, 'Right'), l: createArm(rig, 'Left') } });
    }
    return rigs.get(hero.root);
  }
  /** จุดจับที่เลื่อนตามชิ้นที่ขยับ */
  function anchor(name) {
    const a = onGun[id][name]; v1.copy(a.p);
    if (id === SHOTGUN && name === 'pump') v1.x -= TRAVEL.pump * (frame.pump ?? 0);
    if (id === BOW && name === 'string') v1.x = MathUtils.lerp(...TRAVEL.draw, frame.draw ?? 0);
    if (id === CROSSBOW && name.startsWith('rope')) v1.x += MathUtils.lerp(...TRAVEL.cock, frame.cock ?? 0) - TRAVEL.rope;
    return a;
  }
  /** จุดที่มือควรอยู่ ในกรอบอาวุธ (ซม.) */
  function want(name) {
    if (onGun[id][name]) { const a = anchor(name); return { p: v1.clone(), q: a.q }; }
    const b = onBody[name], inv = q1.copy(now.q).invert(), k = CM * FEEL.scale[id];
    return { p: b.p.clone().add(chest).sub(now.p).applyQuaternion(inv).divideScalar(k), q: inv.clone().multiply(b.q) };
  }
  /** ตำแหน่งอาวุธที่มือในคลิปกำอยู่ (กรอบตัว) */
  function carried(arms, q) {
    const grip = onGun[id].grip, side = frame.hold; arms[side].palm(palm); hero.root.worldToLocal(palm);
    return palm.sub(v2.copy(grip.p).multiplyScalar(CM * FEEL.scale[id]).applyQuaternion(q));
  }
  /** อาวุธเลื่อนเข้าท่า + แรงถีบ + ปลายก้มเงยตามจุดเล็ง */
  function place(dt, first, arms) {
    const o = frame.pose, k = first ? 1 : damp(FEEL.move, dt), kick = KICK[id];
    v1.copy(root3(o.p)).multiplyScalar(FEEL.world); if (!o.ground) v1.add(chest);
    q1.setFromAxisAngle(UP, o.yaw * RAD + (frame.name === 'aim' ? frame.sway : 0)).multiply(q2.setFromAxisAngle(v2.set(1, 0, 0), (o.pitch + (frame.name === 'aim' ? frame.dip : 0)) * RAD)).multiply(q2.setFromAxisAngle(v2.set(0, 0, 1), o.roll * RAD)).multiply(MODEL);
    if (frame.move && frame.hold && !o.ground && clip.ready()) v1.lerp(carried(arms, q1), clip.weight());
    now.p.lerp(v1, k); now.q.slerp(q1, k);
    const push = frame.kick * kick.back * FEEL.world, b = first ? 1 : damp(FEEL.body, dt);
    now.twist = MathUtils.lerp(now.twist, o.twist, b); now.lean = MathUtils.lerp(now.lean, o.lean, b); now.tilt = MathUtils.lerp(now.tilt, o.tilt, b); ease(o, b);
    mount.quaternion.copy(now.q).premultiply(q2.setFromAxisAngle(v2.set(1, 0, 0), -frame.kick * kick.up * RAD));
    mount.position.copy(now.p).addScaledVector(v2.set(1, 0, 0).applyQuaternion(mount.quaternion), -push);
    mount.scale.setScalar(CM * FEEL.scale[id]);
    if (now.seat > 0 && onGun[id].butt) mount.position.lerp(shouldered(arms), now.seat);
  }
  /** ตำแหน่งอาวุธที่พานท้ายแนบร่องไหล่ขวาพอดี */
  function shouldered(arms) {
    hero.root.worldToLocal(arms.r.shoulder(v1)).add(pocket);
    return v1.sub(v2.copy(onGun[id].butt.p).multiplyScalar(CM * FEEL.scale[id]).applyQuaternion(mount.quaternion));
  }
  /** ค่าประทับบ่าค่อย ๆ เข้าและออก */
  function ease(o, b) {
    now.seat = MathUtils.lerp(now.seat, o.seat ? 1 : 0, b); if (o.seat) pocket.copy(root3(o.seat)).multiplyScalar(FEEL.world);
    now.cheek.lerp(v2.fromArray(o.cheek ?? NONE), b); now.press = now.press.map((x, i) => MathUtils.lerp(x, (o.press?.[i] ?? 0) * FEEL.world, b));
  }
  /** ก้มและเอียงคอให้แก้มแนบปืน */
  function cheek(bones, k) {
    const [nod, tilt, turn] = now.cheek.toArray().map((d) => d * k * RAD), q = hero.root.quaternion, right = new Vector3(-1, 0, 0).applyQuaternion(q), fwd = new Vector3(0, 0, 1).applyQuaternion(q);
    for (const [bone, part] of [[bones.neck, 0.6], [bones.head, 0.4]]) turnWorld(bone, new Quaternion().setFromAxisAngle(right, -nod * part).multiply(q1.setFromAxisAngle(fwd, tilt * part)).multiply(q1.setFromAxisAngle(UP, -turn * part)));
  }
  /** บิดและก้มลำตัว หัวยังมองไปข้างหน้า */
  function body(bones, k) {
    const yaw = -(now.twist * k * RAD) / 2, lean = ((now.lean - (frame?.kick ?? 0) * (KICK[id].rock ?? 0) * now.seat) * k * RAD) / 2, look = bones.head.getWorldQuaternion(new Quaternion()), right = v2.set(1, 0, 0).applyQuaternion(hero.root.quaternion).clone();
    for (const b of bones.spine) { turnWorld(b, q1.setFromAxisAngle(UP, yaw).clone()); turnWorld(b, q1.setFromAxisAngle(right, lean).clone()); }
    const fwd = v2.set(0, 0, 1).applyQuaternion(hero.root.quaternion).clone();
    look.premultiply(q1.setFromAxisAngle(fwd, now.tilt * k * RAD));
    bones.head.quaternion.copy(bones.neck.getWorldQuaternion(q1).invert().multiply(look)); bones.head.updateMatrixWorld(true);
  }
  /** มือเอื้อมไม่ถึง = ดึงอาวุธเข้าหาตัวเท่าที่ขาด */
  function pullIn(arms) {
    const worldQ = q2.copy(hero.root.quaternion).multiply(mount.quaternion);
    let worst = 0; const move = new Vector3();
    for (const [key, h] of Object.entries(hands)) {
      if (h.w < 0.5 || !onGun[id][frame[key]]) continue;
      const arm = arms[key], palm = mount.localToWorld(h.p.clone()), from = arm.shoulder(new Vector3()), gap = arm.wristAt(palm, worldQ.clone().multiply(h.q), wrist).distanceTo(from) - arm.length * FEEL.reach;
      if (gap > worst) { worst = gap; move.copy(from).sub(wrist).normalize().multiplyScalar(gap * (1 - now.seat)); }
    }
    worst *= 1 - now.seat;
    if (worst > 0) { mount.position.add(move.applyQuaternion(q1.copy(hero.root.quaternion).invert())); mount.updateMatrixWorld(true); }
  }
  function reach(arms, k, dt, first) {
    const world = q2.copy(hero.root.quaternion).multiply(mount.quaternion).clone();
    for (const key of ['r', 'l']) {
      const h = hands[key], name = frame[key]; h.w = MathUtils.clamp(h.w + (name ? dt : -dt) / FEEL.show, 0, 1); if (first) h.w = name ? 1 : 0;
      if (name) { const w = want(name), go = first || h.fresh ? 1 : damp(FEEL.hand, dt); h.p.lerp(w.p, go); h.q.slerp(w.q, go); }
      h.fresh = h.w <= 0;
    }
    pullIn(arms);
    for (const key of ['l', 'r']) {
      const h = hands[key], pole = key === 'l' ? ELBOW.left : id === BOW && frame.name === 'aim' ? ELBOW.draw : ELBOW.right, e = h.w * h.w * (3 - 2 * h.w);
      arms[key].solve(mount.localToWorld(h.p.clone()), world.clone().multiply(h.q), root3(pole).applyQuaternion(hero.root.quaternion).normalize(), e * k);
    }
  }
  const touched = (b) => [...b.all.values()];
  const over = {
    left: undefined, right: undefined, mount, hands,
    restore() { if (saved) for (const [b, q, p] of saved) { b.quaternion.copy(q); b.position.copy(p); } saved = null; },
    apply(dt) {
      show = MathUtils.clamp(show + (frame ? dt : -dt) / FEEL.show, 0, 1); mount.visible = show > 0;
      const live = !!frame; over.left = live && frame.l ? FEEL.fist : undefined; over.right = live && frame.r ? FEEL.fist : undefined;
      if (!id || show <= 0) return;
      const b = parts(), k = show * show * (3 - 2 * show), first = over.first; over.first = false;
      if (mount.parent !== hero.root) hero.root.add(mount);
      saved = touched(b).map((x) => [x, x.quaternion.clone(), x.position.clone()]);
      hero.root.updateMatrixWorld(true);
      clip.apply(b.all, live ? frame.move : null, dt, k); const own = k * (1 - clip.weight() * (1 - now.seat)); if (now.seat > 0.01) clip.press(b.all, now.press, k);
      if (live) { body(b, own); cheek(b, k); hero.root.worldToLocal(b.spine[1].getWorldPosition(chest)); place(dt, first, b.arms); mount.updateMatrixWorld(true); reach(b.arms, k, dt, first); } else { body(b, own); cheek(b, k); mount.updateMatrixWorld(true); for (const key of ['l', 'r']) { const h = hands[key]; b.arms[key].solve(mount.localToWorld(h.p.clone()), q2.copy(hero.root.quaternion).multiply(mount.quaternion).clone().multiply(h.q), root3(ELBOW[key === 'l' ? 'left' : 'right']).applyQuaternion(hero.root.quaternion), h.w * k); } }
      hero.root.updateMatrixWorld(true);
    },
    /** f = ผลจาก gunMotion + { sway (เรเดียน), dip (องศา) } | null = เก็บอาวุธ */
    set(gun, f) { if (gun && gun !== id) { id = gun; over.first = true; show = 0; for (const h of Object.values(hands)) h.fresh = true; } frame = f; },
    shown: () => show > 0,
  };
  return over;
}
