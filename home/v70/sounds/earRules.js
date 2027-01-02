// earRules.js — เสียงที่อยู่ในฉากดังแค่ไหนและมาจากข้างไหน · ตรรกะล้วน
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
/** ซ้ายขวาตามมุมกล้อง (−0.9..0.9) : ใกล้กว่า soft ค่อย ๆ เข้ากลาง */
export function panOf(ear, yaw, { x, z }, soft) {
  const dx = x - ear.x, dz = z - ear.z, d = Math.hypot(dx, dz) || 1;
  return clamp(((dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d) * clamp(d / soft, 0, 1), -0.9, 0.9);
}
/** ความดังตามระยะ : 1 ข้างตัว → floor ที่ hear → เงียบเกินนั้น */
export const nearOf = (ear, { x, z }, { hear, floor }) => { const d = Math.hypot(x - ear.x, z - ear.z); return d > hear ? 0 : floor + (1 - floor) * (1 - d / hear) ** 1.5; };
