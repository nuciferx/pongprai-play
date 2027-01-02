// climbRules.js — กติกาเหนื่อยตามทางชัน : วัดความชันตามทิศที่เดิน และแรงที่เปลี่ยนต่อวินาที · ตรรกะล้วน ไม่รู้จักภาพและสถานะเกม
import { CLIMB, CLIMB_POSE as POSE, PANT } from './configClimb.js';

const unit = (v) => Math.max(0, Math.min(1, v));
/** ค่าในตาราง [[x, y], …] ที่จุด x */
function along(rows, x) {
  if (x <= rows[0][0]) return rows[0][1];
  const k = rows.findIndex(([at]) => at >= x); if (k < 0) return rows[rows.length - 1][1];
  const [a, p] = rows[k - 1], [b, q] = rows[k];
  return p + (q - p) * (x - a) / (b - a);
}
/** แรงที่เปลี่ยนต่อวินาที : flat = อัตราบนทางราบ · grade = ความชัน (0 = ราบ ได้ flat เดิม) · kg = น้ำหนักที่แบก */
export function paceCost(flat, grade, running, kg) {
  const extra = along(running ? CLIMB.run : CLIMB.walk, grade) * CLIMB.scale, rate = flat + extra, L = CLIMB.load;
  return rate >= 0 ? rate : rate * (1 + L.more * unit((kg - L.from) / (L.full - L.from)) * unit(Math.abs(grade) / L.slope));
}
/** วัดความชันจากตำแหน่งทุกเฟรม (x, ความสูง, z หน่วยเดียวกัน) → เฉลี่ยตามระยะที่เพิ่งเดิน · ยืนนิ่งคงค่าเดิม */
export function createGrade() {
  let was = null, rise = 0, run = 0;
  return (x, y, z) => {
    const from = was; was = { x, y, z }; if (!from) return 0;
    const d = Math.hypot(x - from.x, z - from.z);
    if (d > CLIMB.jump) { rise = run = 0; return 0; }
    const keep = Math.exp(-d / CLIMB.avg); rise = rise * keep + y - from.y; run = run * keep + d;
    return run > 1e-4 ? rise / Math.max(run, CLIMB.avg / 4) : 0;
  };
}
/** มุมโน้มตัวที่ความชันนี้ (+ ไปข้างหน้า) */
export const leanAt = (grade) => (grade > 0 ? POSE.up : POSE.down) * unit(Math.abs(grade) / POSE.full);
/** หอบ : null = ยังไม่หอบ · { every วินาที, loud 0–1 } */
export function pantAt(energy) {
  if (energy >= PANT.from) return null;
  const k = 1 - energy / PANT.from, mix = ([a, b]) => a + (b - a) * k;
  return { every: mix(PANT.every), loud: mix(PANT.loud) };
}
