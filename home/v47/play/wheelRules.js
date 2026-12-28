// wheelRules.js — เรขาคณิตของวงล้อสองชั้น : นิ้วอยู่ช่องไหน และรูปของแต่ละช่อง · ตรรกะล้วน (หน่วย = viewBox −200..200 มุม 0 = บน ตามเข็ม)
import { WHEEL as W } from './configPlay.js';

const RAD = Math.PI / 180;
export const polar = (deg, r) => [Math.sin(deg * RAD) * r, -Math.cos(deg * RAD) * r];
const wrap = (deg) => ((deg % 360) + 540) % 360 - 180;
/** มุมกลางของช่องนอก i จาก n ช่อง ของหมวด cat */
export const itemAngle = (cat, i, n) => cat * W.step + (i - (n - 1) / 2) * W.itemStep;
/** จุด (x, y) จากกลางวง · now = หมวดที่กางอยู่ (−1 = ยัง) · count(หมวด) = มีกี่ช่องนอก → { cat, item } (−1 = ไม่มี) */
export function pickAt(x, y, now, count) {
  const d = Math.hypot(x, y), a = Math.atan2(x, -y) / RAD;
  if (d < W.cancel) return { cat: -1, item: -1 };
  if (d < W.inner || now < 0) return { cat: (Math.round(a / W.step) + W.cats) % W.cats, item: -1 };
  if (d > W.outer) return { cat: now, item: -1 };
  const n = count(now);
  return { cat: now, item: Array.from({ length: n }, (_, i) => i).findIndex((i) => Math.abs(wrap(a - itemAngle(now, i, n))) < W.half) };
}
/** เส้นรอบช่อง : กว้าง w องศา จากรัศมี r ถึง R */
export function segment(deg, w, r, R) {
  const p = (a, d) => polar(a, d).map((n) => n.toFixed(2)).join(' '), a = deg - w / 2, b = deg + w / 2;
  return `M${p(a, r)}L${p(a, R)}A${R} ${R} 0 0 1 ${p(b, R)}L${p(b, r)}A${r} ${r} 0 0 0 ${p(a, r)}Z`;
}
