// ridge.js — ลายสันเขา : noise แบบทิศทาง (ไม่เห็นลายตาราง) แล้วพับเป็นสันคม · ตรรกะล้วน
const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
function turnAt(i, j, salt) { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(salt, 2147483629); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 * 6.283185; }
/** −1…1 โดยประมาณ */
export function wander(x, z, salt) {
  const i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j, u = ease(a), w = ease(b);
  const p = (m, n) => { const t = turnAt(i + m, j + n, salt); return Math.cos(t) * (a - m) + Math.sin(t) * (b - n); };
  return 1.5 * ((p(0, 0) * (1 - u) + p(1, 0) * u) * (1 - w) + (p(0, 1) * (1 - u) + p(1, 1) * u) * w);
}
/** สันเขา 0–1 : 1 = บนสัน · สองชั้น สันใหญ่บิดตัวกับสันย่อย */
export function crest(x, z, salt) {
  const bx = x + 0.45 * wander(x * 0.7, z * 0.7, salt + 1), bz = z + 0.45 * wander(x * 0.7 + 9, z * 0.7 + 9, salt + 2);
  return (1 - Math.abs(wander(bx, bz, salt))) * 0.7 + (1 - Math.abs(wander(bx * 2.1 + 5, bz * 2.1 + 5, salt + 3))) * 0.3;
}
