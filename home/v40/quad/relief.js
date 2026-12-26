// relief.js — ความสูงภูเขาแบบลาดต่อเนื่อง (ไม่เป็นขั้น) · ฟังก์ชันล้วน ไม่รู้จักตารางและภาพ
const noise = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const smooth = (t) => t * t * (3 - 2 * t);
export const ramp = (a, b, x) => smooth(Math.max(0, Math.min(1, (x - a) / (b - a))));
/** นอยส์นุ่ม 0–1 */
export function soft(x, z, salt = 0) {
  const i = Math.floor(x), j = Math.floor(z), u = smooth(x - i), v = smooth(z - j), n = (a, b) => noise(i + a + salt * 57, j + b - salt * 31);
  return (n(0, 0) * (1 - u) + n(1, 0) * u) * (1 - v) + (n(0, 1) * (1 - u) + n(1, 1) * u) * v;
}
/** สันเขา 0–1 : คมตรงกลาง */
const ridge = (x, z, salt) => 1 - Math.abs(2 * soft(x, z, salt) - 1);

/** ภูเขา : r = รัศมีเชิงเขา h = สูง · เชิงเขาบานออก ยอดแหลม มีสันและร่อง */
const PEAKS = [{ x: -9.5, z: -11, r: 10, h: 7.2 }, { x: -15.5, z: -5.5, r: 6, h: 3.1 }, { x: -2.6, z: -15.5, r: 6, h: 3 }, { x: 14, z: -10, r: 7.2, h: 4.6 }];
export const SUMMIT = PEAKS[0];
/** → height(x, z) : 0 = ที่ราบ · dry(x, z) = ระยะพ้นตลิ่ง (ใกล้น้ำภูเขาราบลง) */
export function makeHeight(seed, dry) {
  return (x, z) => {
    const free = ramp(0.6, 4.2, dry(x, z));
    let y = 0;
    if (free) PEAKS.forEach((m, i) => {
      const d = Math.hypot(x - m.x, z - m.z), k = 1 - d * (0.88 + 0.28 * soft(x * 0.35, z * 0.35, seed + i)) / m.r;
      if (k > 0) y += m.h * Math.pow(k, 1.5) * (0.66 + 0.55 * ridge(x * 0.45, z * 0.45, seed + i + 9));
    });
    return y * free;
  };
}
