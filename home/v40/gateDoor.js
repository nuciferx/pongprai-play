// gateDoor.js — บานประตูตะวันตกของลานหน้าประตู : โมเดล gate_door (หรือกล่องแทน) หมุนเปิดรอบบานพับเมื่อซ่อมทางเกวียนแล้ว · ไม่แก้ไฟล์โมเดล
import { Bucket } from 'quad/mesh.js';
import { DOOR, gateOpen, height } from './gatePlan.js';
import { put } from './gateModels.js';

const EASE = 2.5;

/** → { update(dt) } · วางบานให้ศูนย์กลางอยู่กลางช่องตอนปิด แล้วหมุนทั้งก้อนรอบบานพับ */
export function createDoor(v, art, g) {
  const b = new Bucket();
  put(b, art, DOOR.key, { x: DOOR.x - DOOR.hinge.x, z: DOOR.z - DOOR.hinge.z, yaw: DOOR.yaw }, 0);
  const mesh = v.put('door', b), want = () => (gateOpen(g) ? DOOR.swing : 0);
  let angle = want();
  mesh.position.set(DOOR.hinge.x, height(DOOR.hinge.x, DOOR.hinge.z), DOOR.hinge.z); mesh.rotation.y = angle;
  return { update(dt) { angle += (want() - angle) * Math.min(1, dt * EASE); mesh.rotation.y = angle; } };
}
