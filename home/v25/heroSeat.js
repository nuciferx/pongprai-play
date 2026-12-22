// heroSeat.js — ท่านั่งคร่อมม้าของตัวเรา : หมุนกระดูกขาทับท่า idle ด้วยโค้ด (ไม่ต้องมีคลิปใหม่) · ชั้นแสดงผล
// หมุนในกรอบโลก (ไม่พึ่งแกนกระดูกของ Mixamo) : ต้นขายกไปข้างหน้า กางออกข้างลำตัว · หน้าแข้งงอลงห้อยลง
import { Quaternion, Vector3 } from 'three';
import { BEAST } from './configAnimals.js';

const R = BEAST.ride, X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
const _w = new Quaternion(), _p = new Quaternion(), _r = new Quaternion(), _v = new Vector3();
const rot = (axis, a) => new Quaternion().setFromAxisAngle(axis, a);

/** หมุนกระดูกด้วยการหมุน delta ในกรอบโลก แล้วอัปเดตกระดูกลูก */
function swing(bone, delta) {
  bone.updateWorldMatrix(true, false);
  bone.getWorldQuaternion(_w); bone.parent.getWorldQuaternion(_p);
  bone.quaternion.copy(_p.invert().multiply(_r.copy(delta).multiply(_w)));
  bone.updateMatrixWorld(true);
}
/** side = +1 ขาซ้าย (ตัวเราหัน +z ซ้ายอยู่ฝั่ง +x) · −1 ขาขวา · yaw = ทิศหันของตัวเรา */
function leg(root, side, yaw) {
  const up = root.getObjectByName(side > 0 ? 'LeftUpLeg' : 'RightUpLeg'), low = root.getObjectByName(side > 0 ? 'LeftLeg' : 'RightLeg');
  if (!up || !low) return;
  const face = rot(Y, yaw), unface = face.clone().invert();
  const world = (local) => face.clone().multiply(local).multiply(unface);
  swing(up, world(rot(Y, side * R.splay).multiply(rot(X, -R.thigh))));      // ไปข้างหน้าก่อน แล้วกางออก
  swing(low, world(rot(Y, -side * R.splay * 0.7).multiply(rot(X, R.shin))));
}
/**
 * ใส่ท่านั่งให้ตัวเรา (เรียกหลัง mixer อัปเดตแล้วทุกเฟรม) → ความสูงสะโพกเหนือ root (เมตรของเกม)
 * root = rig.root ของตัวเรา (กลุ่มที่หมุนตาม yaw)
 */
export function sitPose(root) {
  root.updateMatrixWorld(true);
  const yaw = root.rotation.y;
  leg(root, 1, yaw); leg(root, -1, yaw);
  const hips = root.getObjectByName('Hips');
  if (!hips) return 0;
  hips.getWorldPosition(_v);
  return _v.y - root.position.y;
}
