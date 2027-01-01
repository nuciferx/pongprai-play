// dayRules.js — เวลาและทิศเป็นมุมบนจอ · ตรรกะล้วน
const FULL = 1440;
/** ดวงอาทิตย์บนวงโคจร (รัศมี R) : 06:00 ซ้าย เที่ยงบนสุด 18:00 ขวา · ดวงจันทร์อยู่ตรงข้าม */
export function orbitAt(min, R) {
  const a = min / FULL * 2 * Math.PI, x = -Math.sin(a) * R, y = Math.cos(a) * R;
  return { sun: [x, y], moon: [-x, -y], turn: min / FULL * 360 };
}
/** เข็มเหนือหมุนกี่องศา (ตามเข็ม) เมื่อกล้องหันไปทาง yaw · เหนือของแผนที่ = −z */
export const needleDeg = (yaw) => yaw * 180 / Math.PI;
