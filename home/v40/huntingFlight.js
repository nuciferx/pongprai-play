// huntingFlight.js — การบินของไก่ป่า : ความสูงจากพื้นตามเวลาและทางที่เหลือ · ตรรกะล้วน ไม่รู้จักภาพ
// ขึ้นช่วง takeoff (ลอยขึ้นเต็มสูงเมื่อครบเวลา) → บินระดับ height → ลดระดับตลอดช่วงทางที่เหลือเท่ากับ land วินาทีของการบิน · ทางหมด = ลงพื้น
// a = สัตว์ { x, z, t, path } (t = tick ตั้งแต่เริ่มหนี) · def = ANIMALS[kind] ที่มี fly

/** ความสูงจากพื้น (หน่วยเกม) · ตัวที่บินไม่ได้ = 0 */
export function liftOf(a, def) {
  const fly = def?.fly;
  if (!fly || !a.path?.length) return 0;
  const up = Math.min(1, a.t / Math.max(1, fly.takeoff * 60));
  const down = Math.min(1, remaining(a) / Math.max(1e-9, def.flee * fly.land));
  return fly.height * Math.min(up, down);
}
/** ความยาวทางที่เหลือถึงปลาย */
export function remaining(a) {
  let at = a, sum = 0;
  for (const p of a.path) { sum += Math.hypot(p.x - at.x, p.z - at.z); at = p; }
  return sum;
}
/** คลิปตอนหนี : takeoff จนครบเวลา แล้ว fly */
export const flightClip = (a, def) => (a.t < def.fly.takeoff * 60 ? 'takeoff' : 'fly');
