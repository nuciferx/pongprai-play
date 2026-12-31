// heroMove.js — เดินหนึ่งเฟรมแบบแบ่งก้าวย่อย : ชนทุก step หน่วย → เฟรมยาวหรือควบเร็วก็ไม่ทะลุต้นไม้ ผนัง ลำธารบาง · ตรรกะล้วน (hero.js เรียก)
/** รัศมีตัวเรา (หน่วยเกม) */
export const RADIUS = 0.24;
/**
 * เลื่อน at ไปตามทิศ dir (x, z) รวมระยะ dist แล้วให้ collide(p, from) ดันออกจากสิ่งกีดขวางทุกก้าวย่อย
 * dir ไม่ต้องเป็นเวกเตอร์หนึ่งหน่วย (dist คือระยะรวมจริง) · คืนจำนวนก้าวย่อย
 */
export function advance(at, dir, dist, collide, step) {
  const len = Math.hypot(dir.x, dir.z);
  if (!len || dist <= 0) return 0;
  const n = Math.max(1, Math.ceil(dist / step)), sx = dir.x / len * dist / n, sz = dir.z / len * dist / n;
  for (let i = 0; i < n; i++) { const from = { x: at.x, z: at.z }; at.x += sx; at.z += sz; collide(at, from); }
  return n;
}
