// tinderView.js — ภาพกิ่งไม้และหญ้าแห้งริมทาง : วาดใหม่เมื่อจุดที่เหลือเปลี่ยน (เก็บไป หรือขึ้นวันใหม่)
import { Bucket, rgb } from 'quad/mesh.js';
import { FUEL } from './configFire.js';
import { TINDER_VIEW as VIEW } from './configTinder.js';
import { tinderAt } from './tinderRules.js';

const STICK = rgb(VIEW.stick), BARK = rgb(VIEW.bark), STRAW = rgb(VIEW.straw), DRY = rgb(VIEW.dry);
function sticks(b, c) {
  VIEW.sticks.forEach(([dx, dz, long, turn, r], k) => {
    const x = Math.cos(turn) * long / 2, z = Math.sin(turn) * long / 2, y = c.y + r + k * 0.012;
    b.beam({ x: c.x + dx - x, y, z: c.z + dz - z }, { x: c.x + dx + x, y: y + 0.015, z: c.z + dz + z }, r, k % 2 ? BARK : STICK);
  });
}
/** กอหญ้าแห้งตั้ง ปลายบานออก */
function straw(b, c) {
  for (let k = 0; k < VIEW.blades; k++) {
    const u = Math.sqrt((k + 0.5) / VIEW.blades), a = k * 2.4, dx = Math.cos(a) * u * VIEW.wide, dz = Math.sin(a) * u * VIEW.wide;
    const top = VIEW.tall * (1 - 0.45 * u * u) * (0.85 + 0.15 * (k % 3) / 2);
    b.beam({ x: c.x + dx * 0.3, y: c.y - 0.03, z: c.z + dz * 0.3 }, { x: c.x + dx, y: c.y + top, z: c.z + dz }, VIEW.thick, k % 3 ? STRAW : DRY);
  }
}
export function createTinderView({ v, g, S }) {
  let shown = null;
  function draw(spots) {
    const b = new Bucket();
    for (const { item, x, z } of spots) (item === FUEL ? sticks : straw)(b, { x, y: S.height(x, z), z });
    v.put(VIEW.part, b);
  }
  const update = () => { const spots = tinderAt(g, S.id), key = spots.map((p) => p.i).join(); if (key !== shown) { shown = key; draw(spots); } };
  update();
  return { update };
}
