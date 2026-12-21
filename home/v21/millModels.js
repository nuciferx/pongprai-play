// millModels.js — วางโมเดล Blender ชุด bl_mill ลงหุบโรงสี (scale 1 เสมอ) : อาคาร สะพาน ของประกอบ ภาพของที่ค้นได้
import { Bucket, rgb, tint, noise } from 'quad/mesh.js';
import { MILL, PROPS, height } from './millPlan.js';

const { bridge, hall, houses } = MILL;
const p = (x, y, z) => ({ x, y, z });
const reed = rgb('#99bd37'), head = rgb('#7a4a2a');
const REED = { n: 16, low: 0.34, tall: 0.3, spread: 0.3 };   // กอกกสูงราว 1.5 ม.

/** โมเดล key ของชุด bl_mill ที่จุด {x, z, yaw} บนพื้น (หรือที่ y ที่ให้มา) */
function put(b, art, key, at, y = height(at.x, at.z)) {
  const m = art.bl_mill?.[key];
  if (m) b.model(m, p(at.x, y, at.z), 1, at.yaw ?? 0);
}
/** อาคาร (วัสดุโปร่งเมื่อบังตัวเรา) */
export function buildings(art) {
  const b = new Bucket();
  put(b, art, hall.key, hall);
  for (const h of houses) put(b, art, h.key, h);
  return b;
}
/** สะพาน ท่าน้ำ ป้าย ลัง รั้ว เกวียน แปลงผัก */
export function props(art) {
  const b = new Bucket();
  put(b, art, 'mill_bridge', { x: 0, z: bridge, yaw: 0 }, 0);
  for (const o of PROPS) put(b, art, o.key, o, o.key === 'mill_jetty' ? 0 : undefined);
  return b;
}
function reeds(b, { x, z }) {
  const y = height(x, z);
  for (let i = 0; i < REED.n; i++) {
    const a = Math.sin(i * 2.4) * REED.spread, d = Math.cos(i * 2.4) * REED.spread, top = REED.low + noise(i) * REED.tall;
    b.beam(p(x + a * 0.4, y - 0.1, z + d * 0.4), p(x + a, y + top, z + d), 0.018, tint(reed, 0.85 + noise(i, 2) * 0.3));
    if (i % 2) b.box(p(x + a, y + top - 0.02, z + d), 0.05, 0.13, 0.05, head);
  }
}
/** ภาพของที่ยังไม่ได้เก็บ */
export function pickups(art, S, got) {
  const b = new Bucket();
  S.finds.forEach((f, i) => {
    if (!got[i]) return;
    if (f.look) put(b, art, f.look, f);
    else reeds(b, f);
  });
  return b;
}
