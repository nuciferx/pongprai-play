// wheelRules.js — เรขาคณิตของวงเลือกกลางจอ : ชี้อยู่ช่องไหน และรูปของแต่ละช่อง · ตรรกะล้วน (หน่วย = viewBox −200..200 มุม 0 = บน ตามเข็ม)
import { WHEEL as W } from './configPlay.js';

const RAD = Math.PI / 180;
export const polar = (deg, r) => [Math.sin(deg * RAD) * r, -Math.cos(deg * RAD) * r];
/** แบ่งวงเป็นกี่ช่อง : ของน้อยก็ไม่กว้างเกินไป */
export const slotsOf = (n) => Math.max(W.least, n);
/** จุด (x, y) จากกลางวง ตอนมีของ n ช่อง → ช่อง | −1 (กลางวง หรือช่องว่าง) */
export function pickAt(x, y, n) {
  if (Math.hypot(x, y) < W.inner) return -1;
  const slots = slotsOf(n), i = (Math.round(Math.atan2(x, -y) / RAD / (360 / slots)) + slots) % slots;
  return i < n ? i : -1;
}
/** เมาส์ขยับ (dx, dy) จากจุดเดิม : เดินได้ไม่เกินขอบวง ลากกลับจึงเปลี่ยนช่องทันที */
export function nudge([x, y], dx, dy) {
  const nx = x + dx, ny = y + dy, k = Math.min(1, W.outer / (Math.hypot(nx, ny) || 1));
  return [nx * k, ny * k];
}
/** เส้นรอบช่อง : กว้าง w องศา จากรัศมี r ถึง R */
export function segment(deg, w, r, R) {
  const p = (a, d) => polar(a, d).map((n) => n.toFixed(2)).join(' '), a = deg - w / 2, b = deg + w / 2, big = w > 180 ? 1 : 0;
  return `M${p(a, r)}L${p(a, R)}A${R} ${R} 0 ${big} 1 ${p(b, R)}L${p(b, r)}A${r} ${r} 0 ${big} 0 ${p(a, r)}Z`;
}
