// backFit.js — เป้ทาบหลัง (ตรรกะล้วน ไม่รู้จัก three/DOM) : จุดบนหลัง → เป้ต้องเอนและเลื่อนเท่าไร · เป้เป็นก้อนแข็ง จึงเลือกแนวที่ใกล้หลังที่สุดโดยไม่จมเกิน sink

/** เส้นตรง z = a + b·y ที่ผ่านกลางจุดมากที่สุด · b ไม่เกิน ±lean */
export function backLine(points, lean) {
  const n = points.length, my = points.reduce((s, p) => s + p[1], 0) / n, mz = points.reduce((s, p) => s + p[2], 0) / n;
  let yy = 0, yz = 0;
  for (const p of points) { yy += (p[1] - my) ** 2; yz += (p[1] - my) * (p[2] - mz); }
  const b = Math.max(-lean, Math.min(lean, yy > 1e-12 ? yz / yy : 0));
  return { a: mz - b * my, b };
}

/** แถวละจุดที่นูนไปหลังสุด */
export const rearmost = (rows) => rows.filter((r) => r.length).map((r) => r.reduce((m, p) => (p[2] < m[2] ? p : m)));

/**
 * rows = [[จุดบนหลัง]] ต่อระดับความสูง · plane = ผิวหลังของเป้ { base, back, tilt } · fit = { sink, lean, pivot } (หน่วยเดียวกันทั้งหมด)
 * → { pitch (rad หมุนรอบแกนข้าง), y, z } : จุด q ของเป้ไปอยู่ที่ หมุน(q) + (0, y, z)
 */
export function seatPose(rows, plane, fit) {
  const points = rearmost(rows);
  if (points.length < 2) return { pitch: 0, y: 0, z: 0 };
  const { a, b } = backLine(points, fit.lean), over = Math.max(...points.map((p) => a + b * p[1] - p[2]));
  const line = a - Math.max(0, over - fit.sink), pitch = Math.atan(b) - Math.atan(plane.tilt);
  const from = plane.back + plane.tilt * (fit.pivot - plane.base), c = Math.cos(pitch), s = Math.sin(pitch);
  return { pitch, y: fit.pivot - (fit.pivot * c - from * s), z: line + b * fit.pivot - (fit.pivot * s + from * c) };
}
