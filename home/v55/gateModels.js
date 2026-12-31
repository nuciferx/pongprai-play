// วางโมเดลชุด bl_gate (scale 1) ลงลานหน้าประตู · คีย์ที่ยังไม่มีโมเดลใช้กล่องสีขนาดตาม MODEL ในผัง
import { Bucket, rgb, tint, noise } from 'quad/mesh.js';
import { placeCrop } from './cropView.js';
import { BUILDINGS, MODEL, PROPS, SAPLINGS, WALL, height } from './gatePlan.js';

const p = (x, y, z) => ({ x, y, z });
const straw = rgb('#c2ab5c'), amber = rgb('#d9912f');

export function put(b, art, key, o, y = height(o.x, o.z)) {
  const m = art.bl_gate?.[key], where = p(o.x, y, o.z), yaw = o.yaw ?? 0;
  if (m) return b.model(m, where, 1, yaw);
  const [w, d, h, color] = MODEL[key], c = rgb(color);
  b.box(where, w, h, d, c, yaw, tint(c, 1.18));
}
/** ช่วงของกำแพงท่อน a→z2 หลังตัดช่องประตูออก */
function spans(a, b) {
  let out = [[a.z, b.z]];
  for (const [from, to] of WALL.openings) {
    out = out.flatMap(([u, w]) => [[u, Math.min(w, from)], [Math.max(u, to), w]].filter(([s, e]) => e - s > 0.3));
  }
  return out;
}
/** วางกำแพงต่อกันตามแนว : แกน x ของโมเดลไปตามกำแพง ด้านหน้าหันออกนอกเมือง (ตะวันตก) */
function wallRun(a, c) {
  const dx = c.x - a.x, dz = c.z - a.z, yaw = Math.atan2(-dz, dx);
  return spans(a, c).flatMap(([from, to]) => {
    const len = Math.hypot(dx, dz) * (to - from) / dz, n = Math.max(1, Math.ceil(len / WALL.piece));
    return Array.from({ length: n }, (_, i) => { const t = (from + (to - from) * (i + 0.5) / n - a.z) / dz; return { x: a.x + dx * t, z: a.z + dz * t, yaw }; });
  });
}
/** กำแพงทุกท่อน → [{ x, z, yaw }] */
export const wallSpots = () => WALL.points.slice(1).flatMap((c, i) => wallRun(WALL.points[i], c));
export function buildings(art) {
  const b = new Bucket();
  for (const o of BUILDINGS) put(b, art, o.key, o);
  for (const o of wallSpots()) put(b, art, 'gate_wall', o);
  return b;
}
/** skip = ชุดคีย์ที่ไม่วาด (เช่น gate_ox เมื่อวัวจริงโหลดได้แล้ว) */
export function props(art, skip = new Set()) {
  const b = new Bucket();
  for (const o of PROPS) if (!o.rig && !skip.has(o.key)) put(b, art, o.key, o);
  for (const s of SAPLINGS) placeCrop(b, art.crops, 'orange', s.stage, p(s.x, height(s.x, s.z) + s.y, s.z), s.size, s.yaw);
  return b;
}
function hay(b, { x, z }) {
  const y = height(x, z);
  for (let i = 0; i < 14; i++) {
    const a = Math.sin(i * 2.4) * 0.28, d = Math.cos(i * 2.4) * 0.28;
    b.beam(p(x + a * 0.3, y - 0.05, z + d * 0.3), p(x + a, y + 0.18 + noise(i) * 0.14, z + d), 0.016, tint(straw, 0.85 + noise(i, 2) * 0.3));
  }
}
/** ก้อนยางบนลำต้นสน (หันใต้ เข้าหากล้อง) */
function sap(b, { x, z }) {
  const y = height(x, z);
  for (let i = 0; i < 3; i++) b.lump(p(x + (i - 1) * 0.07, y + 0.45 + noise(i, 4) * 0.2, z + 0.19), 0.05, 0.07, amber, i);
}
/** ภาพของที่ยังไม่ได้เก็บ */
export function pickups(art, S, got) {
  const b = new Bucket();
  S.finds.forEach((f, i) => {
    if (!got[i]) return;
    if (f.look) put(b, art, f.look, f);
    else if (f.item === 'resin') sap(b, f);
    else hay(b, f);
  });
  return b;
}
