// heroGhost.js — เงาตัวเราทะลุสิ่งบัง (พง ลำต้น) : ส่วนของตัวที่ถูกบังวาดเป็นสีจาง ส่วนที่มองเห็นอยู่แล้ววาดปกติ
// ใช้ stencil : ตัวจริงเขียนค่า 1 ตรงที่มองเห็น · เงาวาดเฉพาะจุดที่ลึกกว่าของที่บังและไม่ใช่ตัวเราเอง (กันแขนซ้อนลำตัวเรืองแสง)
import { AlwaysStencilFunc, GreaterDepth, KeepStencilOp, Mesh, MeshBasicMaterial, NotEqualStencilFunc, ReplaceStencilOp, SkinnedMesh } from 'three';
import { GHOST } from './config.js';

const ghostMat = () => new MeshBasicMaterial({
  color: GHOST.color, transparent: true, opacity: GHOST.opacity, depthWrite: false, depthFunc: GreaterDepth, fog: false,
  stencilWrite: true, stencilRef: 1, stencilFunc: NotEqualStencilFunc, stencilZPass: KeepStencilOp,
});

/** ผูกเงากับตัว mesh (SkinnedMesh ของ buildSkin) · ใช้กระดูกชุดเดียวกัน ท่าจึงตามกันทุกเฟรม */
export function addGhost(mesh) {
  const own = mesh.material.clone();
  Object.assign(own, { stencilWrite: true, stencilRef: 1, stencilFunc: AlwaysStencilFunc, stencilZPass: ReplaceStencilOp });
  mesh.material = own; mesh.renderOrder = 8;   // วาดตัวจริงหลังพงและลำต้น stencil จึงเหลือ 1 เฉพาะส่วนที่มองเห็นจริง
  const ghost = new SkinnedMesh(mesh.geometry, ghostMat());
  ghost.bind(mesh.skeleton, mesh.bindMatrix);
  ghost.frustumCulled = false; ghost.renderOrder = 9; ghost.name = 'heroGhost';
  mesh.parent.add(ghost);
  return ghost;
}

/** เงาของชิ้นที่ไม่ใช่ผิวผูกกระดูก (ของติดตัว heroGear.js) : mesh ธรรมดาในพ่อแม่ที่ตามกระดูก · เงาอยู่ข้างกันด้วยตำแหน่งท่าเดียวกัน */
export function addGhostStatic(mesh) {
  const own = mesh.material.clone();
  Object.assign(own, { stencilWrite: true, stencilRef: 1, stencilFunc: AlwaysStencilFunc, stencilZPass: ReplaceStencilOp });
  mesh.material = own; mesh.renderOrder = 8;
  const ghost = new Mesh(mesh.geometry, ghostMat());
  ghost.position.copy(mesh.position); ghost.quaternion.copy(mesh.quaternion); ghost.scale.copy(mesh.scale);
  ghost.frustumCulled = false; ghost.renderOrder = 9; ghost.name = 'gearGhost';
  mesh.parent.add(ghost);
  return ghost;
}
