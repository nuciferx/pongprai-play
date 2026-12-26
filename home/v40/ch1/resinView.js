// resinView.js — ภาพยางไม้ : ก้อนยางสีอำพันเกาะรอบลำต้นสนที่ยังไม่ได้ขูด · วาดใหม่เมื่อต้นที่เหลือเปลี่ยน
import { Bucket, rgb } from 'quad/mesh.js';
import { RESIN_VIEW as VIEW } from './configTorch.js';
import { resinAt } from './resinRules.js';

const AMBER = rgb(VIEW.amber), GLINT = rgb(VIEW.glint);
/** ก้อนยางห้าก้อนรอบลำต้น สูงต่ำสลับกัน เห็นได้ทุกมุมกล้อง */
function lumps(b, { x, z, r }, y) {
  for (let k = 0; k < 5; k++) {
    const a = k * 1.2566 + 0.4, up = y + VIEW.y + (k % 3) * 0.11, at = { x: x + Math.cos(a) * r, y: up, z: z + Math.sin(a) * r };
    b.beam(at, { x: at.x, y: up - 0.07 - (k % 2) * 0.04, z: at.z }, VIEW.lump * (1 - 0.2 * (k % 2)), k % 2 ? GLINT : AMBER);
  }
}
export function createResinView({ v, g, S }) {
  let shown = null;
  function draw(trees) {
    const b = new Bucket();
    for (const t of trees) lumps(b, t, S.height(t.x, t.z));
    v.put(VIEW.part, b);
  }
  const update = () => { const trees = resinAt(g, S), key = trees.map((t) => t.i).join(); if (key !== shown) { shown = key; draw(trees); } };
  update();
  return { update };
}
