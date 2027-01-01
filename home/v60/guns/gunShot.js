// gunShot.js — แนวกระสุนและลูกที่บิน : หาจุดที่ชน (ต้นไม้ สันดิน ขอบทุ่ง) และตัวสัตว์ที่ขวางแนว · ตรรกะล้วน ไม่สุ่ม
import { STATE } from '../huntingBrain.js';
import { SHOT } from './configGuns.js';

const mix = (a, b, k) => a + (b - a) * k;
export const ahead = (from, yaw, d) => ({ x: from.x + Math.sin(yaw) * d, z: from.z + Math.cos(yaw) * d });
export const bodyOf = (a, def) => (def.radius ?? 0.2) + SHOT.body;

/** แนวตรงจากคน : ลาดลงหาจุดที่ชี้ (สูงจากพื้น aimUp) แล้วขนานพื้นต่อ → { x, z, y, d, on: 'tree' | 'ground' | null } */
export function traceRay(S, from, yaw, range, aimAt = range) {
  const y0 = S.footY(from.x, from.z) + SHOT.hand, mark = ahead(from, yaw, Math.min(aimAt, range)), y1 = S.footY(mark.x, mark.z) + SHOT.aimUp, height = (d) => mix(y0, y1, Math.min(1, d / Math.max(0.5, aimAt)));
  let last = { ...ahead(from, yaw, 0), y: y0, d: 0 };
  for (let d = SHOT.step; d <= range + 1e-9; d += SHOT.step) {
    const p = ahead(from, yaw, d), y = height(d), out = Math.abs(p.x) > SHOT.edge || Math.abs(p.z) > SHOT.edge;
    if (out) return { ...last, on: null };
    if (S.trees.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < t.r)) return { ...last, on: 'tree' };
    if (S.footY(p.x, p.z) > y) return { ...last, on: 'ground' };
    last = { ...p, y, d };
  }
  return { ...last, on: null };
}
/** ตัวแรกที่แนวจาก from ไป end ผ่าน · defOf(a) = ชนิด · lift = สูงเกินนี้ไม่โดน → { a, d } | null */
export function firstHit(animals, from, yaw, reach, defOf, lift) {
  const sx = Math.sin(yaw), cz = Math.cos(yaw);
  let best = null;
  for (const a of animals) {
    if (!a || a.state === STATE.taken || (a.lift ?? 0) > lift) continue;
    const dx = a.x - from.x, dz = a.z - from.z, d = dx * sx + dz * cz, off = Math.abs(dx * cz - dz * sx);
    if (d > 0 && d <= reach + 1e-9 && off <= bodyOf(a, defOf(a)) && (!best || d < best.d - 1e-9)) best = { a, d };
  }
  return best;
}

/** เริ่มบิน : ธนูโค้งไปตกที่ away · หน้าไม้พุ่งตรงจนชนหรือสุดระยะ */
export function launch(S, from, o) {
  const y0 = S.footY(from.x, from.z) + SHOT.hand, end = o.flat ? traceRay(S, from, o.yaw, o.away, o.aimAt) : ahead(from, o.yaw, o.away);
  const d = Math.max(0.2, Math.hypot(end.x - from.x, end.z - from.z));
  return { from: { x: from.x, z: from.z, y: y0 }, to: { x: end.x, z: end.z, y: o.flat ? end.y : S.footY(end.x, end.z) }, arc: o.arc, yaw: o.yaw, d, t: 0, T: d / o.speed, flat: !!o.flat };
}
/** ตำแหน่งตอนบินไปแล้วส่วน u */
export function flyAt(f, u) {
  return { x: mix(f.from.x, f.to.x, u), z: mix(f.from.z, f.to.z, u), y: mix(f.from.y, f.to.y, u) + 4 * u * (1 - u) * f.arc };
}
/** เดินลูกที่บินไป dt : null = ยังบิน · { a } โดนสัตว์ · { on: 'tree' | 'ground' | 'end' } จบ · f.t ขยับในนี้ */
export function flyStep(S, f, dt, animals, defOf) {
  const u0 = f.t / f.T, u1 = Math.min(1, (f.t + dt) / f.T), n = Math.max(1, Math.ceil(((u1 - u0) * f.d) / SHOT.step));
  f.t += dt;
  for (let i = 1; i <= n; i++) {
    const u = mix(u0, u1, i / n), p = flyAt(f, u); f.at = { ...p, u };
    const a = animals.find((q) => q && q.state !== STATE.taken && Math.hypot(q.x - p.x, q.z - p.z) <= bodyOf(q, defOf(q)) && p.y <= S.footY(q.x, q.z) + (q.lift ?? 0) + (defOf(q).size?.h ?? 0.3) + SHOT.body);
    if (a) return { a };
    if (S.trees.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < t.r)) return { on: 'tree' };
    if (!f.flat && u < 0.98 && S.footY(p.x, p.z) > p.y) return { on: 'ground' };
  }
  return u1 >= 1 ? { on: 'end' } : null;
}
