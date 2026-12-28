// stoneView.js — ภาพก้อนหินที่เก็บได้ : วาดใหม่เมื่อจุดที่เหลือเปลี่ยน (เก็บไป หรือขึ้นวันใหม่)
import { Bucket, rgb } from 'quad/mesh.js';
import { STONE_VIEW as VIEW } from './configStone.js';
import { stonesAt } from './stoneRules.js';

const COLOR = rgb(VIEW.color);
export function createStoneView({ v, g, S }) {
  let shown = null;
  function draw(spots) {
    const b = new Bucket();
    for (const { i, x, z } of spots) for (const [dx, dz, r, h] of VIEW.lumps) b.lump({ x: x + dx, y: S.height(x, z), z: z + dz }, r, h, COLOR, i + r * 50);
    v.put(VIEW.part, b);
  }
  const update = () => { const spots = stonesAt(g, S.id), key = spots.map((p) => p.i).join(); if (key !== shown) { shown = key; draw(spots); } };
  update();
  return { update };
}
