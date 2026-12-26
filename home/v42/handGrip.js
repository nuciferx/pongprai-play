// handGrip.js — ที่กำของในมือ : จุดกลางกำปั้นคำนวณจากข้อนิ้วของตัวผิวเอง (ไม่ใช่จุดที่ข้อมือ) · ใช้ได้กับทุกตัว
import { Group, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { GRIP } from './configGrip.js';

const X = new Vector3(1, 0, 0), _tilt = new Quaternion();
const KNUCKLES = ['Index1', 'Middle1', 'Ring1', 'Pinky1'];

/** side = 'Left' | 'Right' → { pos, quat } ในกรอบกระดูกมือ : +y = แนวด้ามออกทางนิ้วชี้ · +z = ทิศปลายนิ้ว */
export function palmOf(skin, side) {
  const at = (name) => new Vector3().fromArray(skin.bones.find((b) => b.name === `${side}Hand${name}`).pos);
  const joints = KNUCKLES.map(at), mid = joints.reduce((a, p) => a.add(p), new Vector3()).multiplyScalar(1 / joints.length);
  const along = joints[0].clone().sub(joints[3]).normalize(), tip = mid.clone().addScaledVector(along, -mid.dot(along)).normalize();
  const palm = new Vector3().crossVectors(along, tip).multiplyScalar(side === 'Right' ? 1 : -1);
  const pos = mid.clone().addScaledVector(palm, GRIP.palm * GRIP.world).addScaledVector(tip, -GRIP.heel * GRIP.world);
  const quat = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(along, tip), along, tip));
  return { pos, quat };
}
/** กลุ่มที่กำ ต่อเข้ากระดูกมือ · ไม่มีข้อนิ้ว = null */
export function palmHolder(skin, hand, side) {
  if (!skin.hands) return null;
  const h = new Group(), { pos, quat } = palmOf(skin, side);
  h.position.copy(pos); h.quaternion.copy(quat); h.userData.rest = quat.clone(); hand.add(h);
  return h;
}
/** ท่ากำของนิ้วโป้ง (สามข้อ) ให้โอบทับด้าม แทนที่จะชี้ออก · fist = ท่ากำเดิม [q1, q2, q3] แก้ในที่ */
export function wrapThumb(rig, bones, fist, side) {
  const next = [1, 2, 2].map((k) => rig.bones[bones[k]].position.clone().normalize()), whole = new Quaternion();
  GRIP.thumb.forEach((d, k) => {
    const want = new Vector3(side === 'Right' ? d[0] : -d[0], d[1], d[2]).normalize(), turned = whole.clone().multiply(fist[k]);
    turned.premultiply(new Quaternion().setFromUnitVectors(next[k].clone().applyQuaternion(turned), want));
    fist[k].copy(whole.invert().multiply(turned)); whole.copy(turned);
  });
}
/** ของชิ้นที่มองเห็นอยู่ในที่กำ → ค่าใน HELD ที่ผู้สร้างแปะไว้ (userData.held) | null */
export const heldIn = (grip) => grip.children.find((c) => c.visible && c.userData.held)?.userData.held ?? null;
/** เอียงของในมือ (องศา) แบบค่อย ๆ ปรับ */
export function tiltGrip(grip, degrees, dt) {
  const u = grip.userData;
  u.tilt = MathUtils.damp(u.tilt ?? 0, degrees, GRIP.tiltSpeed, dt);
  grip.quaternion.copy(u.rest).multiply(_tilt.setFromAxisAngle(X, MathUtils.degToRad(u.tilt)));
}
