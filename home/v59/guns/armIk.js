// armIk.js — แขนสองท่อนเอื้อมไปจับจุดในโลก ทับท่าที่คลิปวางไว้ · ข้อมือหันตามของที่จับ แบ่งการบิดให้ปลายแขน · คืนกระดูกได้ก่อนคลิปเฟรมถัดไป
import { MathUtils, Quaternion, Vector3 } from 'three';
import { palmOf } from '../handGrip.js';

const Y = new Vector3(0, 1, 0), _q = new Quaternion(), _p = new Quaternion(), _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _d = new Vector3();

/** หมุนกระดูก bone ในโลกด้วย turn (คูณหน้า) */
export function turnWorld(bone, turn) {
  bone.parent.getWorldQuaternion(_p);
  bone.quaternion.premultiply(_p).premultiply(turn).premultiply(_p.invert());
  bone.updateMatrixWorld(true);
}
/** หมุน bone ให้ทิศ now ไปทาง want (โลก หน่วยเดียว) */
const swing = (bone, now, want) => turnWorld(bone, _q.setFromUnitVectors(now, want));

/** side = 'Left' | 'Right' → { bones, shoulder(out), length, solve(palmPos, palmQuat, pole, k) } */
export function createArm(rig, side) {
  const bones = ['Arm', 'ForeArm', 'Hand'].map((n) => rig.root.getObjectByName(side + n)), [upper, lower, hand] = bones, palm = palmOf(rig.skin, side), undo = palm.quat.clone().invert();
  const l1 = lower.position.length(), l2 = hand.position.length(), wrist = new Vector3(), turn = new Quaternion(), saved = bones.map(() => new Quaternion()), local = new Quaternion();
  /** บิดรอบแกนแขน : ครึ่งหนึ่งอยู่ที่ปลายแขน ครึ่งหนึ่งที่ข้อมือ */
  function shareTwist() {
    local.copy(lower.getWorldQuaternion(_q).invert()).multiply(turn);
    const half = MathUtils.euclideanModulo(2 * Math.atan2(local.y, local.w) + Math.PI, Math.PI * 2) - Math.PI;
    _q.setFromAxisAngle(Y, half * 0.55); lower.quaternion.multiply(_q); hand.quaternion.copy(_q.invert().multiply(local));
  }
  return {
    bones, length: l1 + l2,
    shoulder: (out) => upper.getWorldPosition(out),
    /** กลางฝ่ามือตอนนี้ (โลก) */
    palm: (out) => hand.localToWorld(out.copy(palm.pos)),
    /** จุดที่ข้อมือต้องอยู่เมื่อฝ่ามืออยู่ที่ pos หัน quat */
    wristAt(pos, quat, out) { turn.copy(quat).multiply(undo); return out.copy(palm.pos).applyQuaternion(turn).multiplyScalar(-1).add(pos); },
    solve(pos, quat, pole, k) {
      if (k <= 0) return;
      this.wristAt(pos, quat, wrist); bones.forEach((b, i) => saved[i].copy(b.quaternion));
      upper.getWorldPosition(_a); lower.getWorldPosition(_b);
      const dir = _c.copy(wrist).sub(_a), d = MathUtils.clamp(dir.length(), Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.999); dir.normalize();
      const bend = _d.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize(), cos = MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
      const want = dir.clone().multiplyScalar(cos).addScaledVector(bend, Math.sqrt(1 - cos * cos)), end = _a.clone().addScaledVector(dir, d);
      swing(upper, _b.sub(_a).normalize(), want.normalize());
      lower.getWorldPosition(_b); hand.getWorldPosition(_a);
      swing(lower, _a.sub(_b).normalize(), end.sub(_b).normalize());
      shareTwist();
      if (k < 1) bones.forEach((b, i) => { local.copy(b.quaternion); b.quaternion.copy(saved[i]).slerp(local, k); });
      upper.updateMatrixWorld(true);
    },
  };
}
