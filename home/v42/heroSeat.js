// heroSeat.js — ท่านั่งคร่อมม้าของตัวเรา (โค้ดล้วน ไม่ต้องมีคลิป) + วัดผิวก้นจริงของตัวผิว · ชั้นแสดงผล
// ขาชี้ตามทิศที่ตั้งใจในกรอบม้า (ซ้าย/ขวาสมมาตร ไม่พึ่งท่าเดิมของกระดูก) : ต้นขายกไปข้างหน้ากางออก · หน้าแข้งห้อยลงแนบข้างลำตัวม้า
// seatBottom(rig) = ความสูงของผิวก้นต่ำสุดเหนือ root → ผู้เรียกวางตัวให้ผิวก้นแตะอาน (แทนการเดาจากข้อต่อ Hips ที่สูงกว่าผิวก้น)
import { Matrix4, Quaternion, Vector3 } from 'three';
import { BEAST } from './configAnimals.js';

const R = BEAST.ride;
const _w = new Quaternion(), _p = new Quaternion(), _r = new Quaternion(), _d = new Quaternion(), _a = new Vector3(), _b = new Vector3(), _m = new Matrix4();
const ID = new Quaternion(), Y = new Vector3(0, 1, 0);

/** หมุนกระดูกด้วยการหมุน delta ในกรอบโลก แล้วอัปเดตกระดูกลูก */
function swing(bone, delta) {
  bone.updateWorldMatrix(true, false);
  bone.getWorldQuaternion(_w); bone.parent.getWorldQuaternion(_p);
  bone.quaternion.copy(_p.invert().multiply(_r.copy(delta).multiply(_w)));
  bone.updateMatrixWorld(true);
}
/** หมุนกระดูกให้เส้นจากข้อต่อไปข้อลูกชี้ทิศ want (กรอบโลก) · k = 0–1 สัดส่วนที่หมุนจากท่าเดิม */
export function aim(bone, child, want, k) {
  bone.updateWorldMatrix(true, false); child.updateWorldMatrix(true, false);
  bone.getWorldPosition(_a); child.getWorldPosition(_b);
  const cur = _b.sub(_a).normalize();
  if (cur.lengthSq() < 0.5) return;
  _d.setFromUnitVectors(cur, want);
  swing(bone, k >= 1 ? _d : _d.slerp(ID, 1 - k));
}
const toWorld = (d, side, yaw) => new Vector3(side * d[0], d[1], d[2]).normalize().applyAxisAngle(Y, yaw);

/** side = +1 ขาซ้าย (ตัวเราหัน +z ซ้ายอยู่ฝั่ง +x) · −1 ขาขวา · yaw = ทิศหันของตัวเรา */
function leg(root, side, yaw, k) {
  const up = root.getObjectByName(side > 0 ? 'LeftUpLeg' : 'RightUpLeg'), low = root.getObjectByName(side > 0 ? 'LeftLeg' : 'RightLeg'), foot = root.getObjectByName(side > 0 ? 'LeftFoot' : 'RightFoot');
  if (!up || !low || !foot) return;
  aim(up, low, toWorld(R.thighDir, side, yaw), k);
  aim(low, foot, toWorld(R.shinDir, side, yaw), k);
}
/**
 * ใส่ท่านั่งให้ตัวเรา (เรียกหลัง mixer อัปเดตแล้วทุกเฟรม) · k = 0–1 นั่งเต็มแค่ไหน (ขึ้น/ลงม้าแบบไม่มีคลิปไล่ค่า)
 * root = rig.root ของตัวเรา (กลุ่มที่หมุนตาม yaw)
 */
export function sitPose(root, k = 1) {
  root.updateMatrixWorld(true);
  const yaw = root.rotation.y;
  leg(root, 1, yaw, k); leg(root, -1, yaw, k);
}

const pelvis = new WeakMap();
/** จุดยอดบริเวณก้น : ผูกกับ Hips/ต้นขา และอยู่ในรัศมีรอบข้อต่อสะโพกตอนยืน (หาครั้งเดียวต่อตัวผิว) */
function pelvisOf(mesh) {
  if (pelvis.has(mesh)) return pelvis.get(mesh);
  const bones = mesh.skeleton.bones, names = new Set(['Hips', 'LeftUpLeg', 'RightUpLeg']);
  const ids = new Set(bones.map((b, i) => (names.has(b.name) ? i : -1)).filter((i) => i >= 0));
  const hi = bones.findIndex((b) => b.name === 'Hips'), rest = _a.setFromMatrixPosition(_m.copy(mesh.skeleton.boneInverses[hi]).invert()).clone();
  const g = mesh.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, out = [];
  for (let i = 0; i < pos.count; i++) {
    let w = 0;
    for (let k = 0; k < 4; k++) if (ids.has(si.getComponent(i, k))) w += sw.getComponent(i, k);
    if (w < 0.5) continue;
    if (Math.abs(pos.getX(i) - rest.x) < R.pelvisR && Math.abs(pos.getZ(i) - rest.z) < R.pelvisR && Math.abs(pos.getY(i) - rest.y) < R.pelvisH) out.push(i);
  }
  pelvis.set(mesh, out);
  return out;
}
/** ผิวก้นต่ำสุดของตัวผิว สูงเหนือ root กี่หน่วย (เรียกหลังวางท่าแล้ว) · ไม่มีตัวผิว = 0 */
export function seatBottom(root) {
  const mesh = root.children.find((c) => c.isSkinnedMesh);
  if (!mesh) return 0;
  root.updateMatrixWorld(true); mesh.skeleton.update();
  let low = Infinity;
  for (const i of pelvisOf(mesh)) { mesh.getVertexPosition(i, _b); low = Math.min(low, _b.applyMatrix4(mesh.matrixWorld).y); }
  return Number.isFinite(low) ? low - root.position.y : 0;
}
