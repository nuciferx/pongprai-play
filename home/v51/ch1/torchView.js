// torchView.js — ภาพคบเพลิง : ด้ามในมือซ้าย ชูปลายแขนขึ้นตอนเดินหรือยืน เปลวกับแสงที่ปลาย (ใช้เปลวตัวเดียวกับกองไฟ) · ไม่แก้สถานะเกม
import { CylinderGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { HELD } from '../configGrip.js';
import { createFires } from '../fire.js';
import { aim } from '../heroSeat.js';
import { TORCH_VIEW as V } from './configTorch.js';
import { torchLit } from './torchRules.js';

const _a = new Vector3(), _x = new Vector3(), _z = new Vector3(), _m = new Matrix4(), _q = new Quaternion(), _p = new Quaternion(), UP = new Vector3(0, 1, 0);

function stick() {
  const g = new Group(), rod = new Mesh(new CylinderGeometry(V.r, V.r * 1.15, V.long, 6), new MeshStandardMaterial({ color: V.wood, flatShading: true, roughness: 0.9 }));
  const head = new Mesh(new CylinderGeometry(V.headR, V.headR * 0.8, V.head, 6), new MeshStandardMaterial({ color: V.wrap, flatShading: true, roughness: 1 }));
  rod.position.y = V.long / 2 - V.grip; head.position.y = V.long - V.grip - V.head / 2;
  rod.castShadow = head.castShadow = false; g.add(rod, head);
  return g;
}
/** หันมือให้ช่องกำ (แนวด้าม +y ของ grip) ชี้ตาม up โดยปลายนิ้วยังไปทางปลายแขน */
function turnHand(hand, grip, up, tip) {
  _x.crossVectors(up, tip).normalize(); _z.crossVectors(_x, up);
  _q.setFromRotationMatrix(_m.makeBasis(_x, up, _z)).multiply(_p.copy(grip.userData.rest).invert());
  hand.quaternion.copy(hand.parent.getWorldQuaternion(_p).invert().multiply(_q)); hand.updateMatrixWorld(true);
}

export function createTorchView({ v, g, hero }) {
  const rod = stick(), spot = { x: 0, y: 0, z: 0, size: V.size, glow: V.glow, light: V.light, smoke: V.smoke, on: () => rod.visible };
  const fires = createFires(v.scene, [spot]), up = new Vector3(), dir = (d, out) => out.fromArray(d).normalize().applyQuaternion(hero.root.getWorldQuaternion(_p));
  rod.visible = false; v.scene.add(rod);
  /** ชูแขนซ้ายออกข้างตัว (ก้มเก็บของก็ยังชูไว้ให้พ้นตัว · งานสองมือกับขี่ม้า = ตามท่า) แล้ววางด้ามในช่องกำ */
  function carry() {
    const root = hero.root, grip = hero.leftGrip, [arm, fore, hand] = [V.bones.arm, V.bones.fore, V.bones.hand].map((n) => root.getObjectByName(n));
    if (!grip || !arm || !fore || !hand) return false;
    root.updateMatrixWorld(true); dir(V.lean, up);
    if (!(hero.busy?.aim >= 0) && !hero.sit && !g.ride) { aim(arm, fore, dir(V.arm, _a).clone(), 1); aim(fore, hand, dir(V.fore, _a).clone(), 1); turnHand(hand, grip, up, dir(V.fore, _a)); }
    grip.getWorldPosition(rod.position); rod.quaternion.setFromUnitVectors(UP, up);
    _a.set(0, V.long - V.grip + V.tip, 0).applyQuaternion(rod.quaternion).add(rod.position);
    Object.assign(spot, { x: _a.x, y: _a.y, z: _a.z });
    return true;
  }
  return {
    update(dt, t, dark) {
      rod.visible = torchLit(g) && carry(); hero.leftHeld = rod.visible ? HELD.torch : null;
      fires.update(dt, t, dark, v.camera);
    },
  };
}
