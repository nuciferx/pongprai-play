// look.js — ภาพเฉพาะที่ 1 : ของที่หยิบได้ สะพานที่ซ่อม ขอนไม้ล้มทางใต้ กองหินบนเนิน · ไม่รู้จักกติกา
import { Bucket, rgb, tint } from 'quad/mesh.js';
import { EP } from './config.js';
import { height } from './plan.js';

const bark = rgb('#55392e'), wood = rgb('#a27650'), pale = rgb('#c9a46b'), iron = rgb('#3f4547'), zinc = rgb('#7d9592');
const red = rgb('#b8452f'), cream = rgb('#efe3c2'), rope = rgb('#c2a061'), olive = rgb('#5f6b3a'), stone = rgb('#8e8a80');
const pt = (x, y, z) => ({ x, y, z });

/** รูปของแต่ละชนิด วางที่จุดกำเนิด */
const ITEM_LOOK = {
  radio: (b) => { b.box(pt(0, 0, 0), 0.42, 0.24, 0.3, olive); b.box(pt(0.1, 0.24, 0), 0.12, 0.05, 0.12, iron); b.beam(pt(-0.15, 0.24, 0), pt(-0.22, 0.6, 0.05), 0.012, iron); },
  battery: (b) => { b.box(pt(0, 0, 0), 0.34, 0.22, 0.2, iron); b.box(pt(-0.09, 0.22, 0), 0.05, 0.04, 0.05, red); b.box(pt(0.09, 0.22, 0), 0.05, 0.04, 0.05, zinc); },
  lamp: (b) => { b.box(pt(0, 0, 0), 0.18, 0.06, 0.18, iron); b.box(pt(0, 0.06, 0), 0.13, 0.2, 0.13, cream); b.box(pt(0, 0.26, 0), 0.16, 0.05, 0.16, iron); },
  rope: (b) => { for (let i = 0; i < 4; i++) b.box(pt(0, i * 0.04, 0), 0.34 - i * 0.03, 0.04, 0.34 - i * 0.03, tint(rope, 0.85 + i * 0.06), i * 0.4); },
  aid: (b) => { b.box(pt(0, 0, 0), 0.3, 0.14, 0.22, cream); b.box(pt(0, 0.14, 0), 0.12, 0.01, 0.04, red); b.box(pt(0, 0.14, 0), 0.04, 0.01, 0.12, red); },
  wrench: (b) => { b.box(pt(0, 0, 0), 0.4, 0.03, 0.05, zinc); b.box(pt(0.2, 0, 0), 0.08, 0.03, 0.1, zinc); },
  notebook: (b) => { b.box(pt(0, 0, 0), 0.2, 0.04, 0.27, rgb('#2f5a7a')); b.box(pt(0.005, 0.04, 0), 0.18, 0.005, 0.25, cream); },
  plank: (b) => { b.box(pt(0, 0, 0), 1.9, 0.05, 0.24, wood, 0, pale); },
  lunch: (b) => { b.box(pt(0, 0, 0), 0.2, 0.1, 0.14, rgb('#3e7fb0')); },
};
/** ของบนพื้นทั้งหมดเป็นก้อนเดียว · items = [{ id, x, z, on, shown }] */
export function items(list) {
  const b = new Bucket();
  list.forEach((it, i) => {
    if (!it.on || !it.shown) return;
    const one = new Bucket(); ITEM_LOOK[it.id](one);
    b.model({ parts: { m: one } }, pt(it.x, height(it.x, it.z) + 0.01, it.z), 1, (i * 1.7) % 6.28);
  });
  return b;
}

/** สะพานที่พาดใหม่ : ไม้กระดานสองแผ่นบนเสาค้ำ ผูกเชือก */
export function fixedBridge() {
  const b = new Bucket(), B = EP.bridge, y = EP.waterY + EP.fixedDeck, h = B.len / 2 + 0.25;
  for (const s of [-1, 1]) {
    b.box(pt(B.x, y - 0.06, B.z + s * 0.2), h * 2, 0.06, 0.34, wood, 0, pale);
    for (const e of [-1, 1]) b.box(pt(B.x + e * (h - 0.2), height(B.x + e * (h - 0.2), B.z + s * 0.3) - 0.3, B.z + s * 0.32), 0.12, y - height(B.x + e * (h - 0.2), B.z) + 0.3, 0.12, bark);
    b.beam(pt(B.x - h + 0.1, y + 0.02, B.z + s * 0.36), pt(B.x + h - 0.1, y + 0.02, B.z + s * 0.36), 0.02, rope);
  }
  return b;
}
/** ต้นไม้ล้มพาดห้วยทางใต้ (ทางอ้อม) */
export function southLog() {
  const b = new Bucket(), L = EP.log, y = EP.waterY + L.deck;
  b.beam(pt(L.x0 - 0.6, y - 0.42, L.z), pt(L.x1 + 0.6, y - 0.36, L.z + 0.1), 0.34, bark);
  for (let i = 0; i < 5; i++) { const x = L.x0 + 0.8 + i * 1.4; b.beam(pt(x, y - 0.2, L.z), pt(x + 0.5, y + 0.3, L.z + (i % 2 ? 0.7 : -0.7)), 0.05, bark); }
  for (const [x, s] of [[L.x0 - 0.7, -1], [L.x1 + 0.7, 1]]) b.box(pt(x, height(x, L.z) - 0.2, L.z), 1.2, y - height(x, L.z) - 0.1, 0.9, tint(stone, 0.8), s * 0.3);
  return b;
}
/** กองหินบนเนินปลายทาง */
export function cairn() {
  const b = new Bucket(), { x, z } = EP.hill, y = height(x, z);
  [0.5, 0.38, 0.27, 0.18].reduce((h, r, i) => { b.lump(pt(x, y + h, z), r, r * 0.8, tint(stone, 0.85 + i * 0.07), i, 7); return h + r * 0.7; }, -0.05);
  return b;
}
