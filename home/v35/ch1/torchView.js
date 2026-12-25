// torchView.js — ภาพคบเพลิง : ด้ามในมือซ้าย ชูปลายแขนขึ้นตอนเดินหรือยืน เปลวกับแสงที่ปลาย (ใช้เปลวตัวเดียวกับกองไฟ) · ไม่แก้สถานะเกม
import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { createFires } from '../fire.js';
import { TORCH_VIEW as V } from './configTorch.js';
import { torchLit } from './torchRules.js';

const _a = new Vector3(), _b = new Vector3(), _q = new Quaternion(), _p = new Quaternion(), UP = new Vector3(0, 1, 0);

function stick() {
  const g = new Group(), rod = new Mesh(new CylinderGeometry(V.r, V.r * 1.15, V.long, 6), new MeshStandardMaterial({ color: V.wood, flatShading: true, roughness: 0.9 }));
  const head = new Mesh(new CylinderGeometry(V.headR, V.headR * 0.8, V.head, 6), new MeshStandardMaterial({ color: V.wrap, flatShading: true, roughness: 1 }));
  rod.position.y = V.long / 2 - V.grip; head.position.y = V.long - V.grip - V.head / 2;
  rod.castShadow = head.castShadow = false; g.add(rod, head);
  return g;
}
/** หมุนกระดูก bone ให้ท่อนที่ชี้ไปหา child ชี้ทาง want (ทิศในโลก) */
function point(bone, child, want) {
  bone.getWorldPosition(_a); child.getWorldPosition(_b); _b.sub(_a).normalize();
  _q.setFromUnitVectors(_b, want).multiply(bone.getWorldQuaternion(_p));
  bone.quaternion.copy(bone.parent.getWorldQuaternion(_p).invert().multiply(_q));
}

export function createTorchView({ v, g, hero }) {
  const rod = stick(), spot = { x: 0, y: 0, z: 0, size: V.size, glow: V.glow, light: V.light, smoke: V.smoke, on: () => rod.visible };
  const fires = createFires(v.scene, [spot]), want = new Vector3();
  rod.visible = false; v.scene.add(rod);
  /** ชูปลายแขนซ้าย (เฉพาะตอนไม่ได้ทำงาน ขี่ หรือนั่ง) แล้ววางด้ามตั้งที่มือ */
  function carry() {
    const root = hero.root, fore = root.getObjectByName(V.bones.fore), hand = root.getObjectByName(V.bones.hand);
    if (!fore || !hand) return false;
    root.updateMatrixWorld(true);
    if (!hero.busy && !hero.seat && !hero.sit && !g.ride) { point(fore, hand, want.fromArray(V.aim).normalize().applyQuaternion(root.getWorldQuaternion(_p))); root.updateMatrixWorld(true); }
    hand.getWorldPosition(rod.position); rod.quaternion.setFromUnitVectors(UP, _a.set(0, 1, 0.12).normalize().applyQuaternion(root.getWorldQuaternion(_p)));
    _a.set(0, V.long - V.grip + V.tip, 0).applyQuaternion(rod.quaternion).add(rod.position);
    Object.assign(spot, { x: _a.x, y: _a.y, z: _a.z });
    return true;
  }
  return {
    update(dt, t, dark) {
      rod.visible = torchLit(g) && carry();
      fires.update(dt, t, dark, v.camera);
    },
  };
}
