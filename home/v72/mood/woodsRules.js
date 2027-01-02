// woodsRules.js — ต้นไหนได้สีแบบไหน (0 1 2 ใน DRY_WOODS) : ลายคลื่นกว้างให้เป็นหย่อม ผสมสุ่มต่อต้น · ทิ้งคำตอบเดิมเสมอสำหรับต้นเดิม · ไม่รู้จัก three
import { WOODS_LOOK as W } from './configWoods.js';

const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const ease = (k) => k * k * (3 - 2 * k), mix = (a, b, k) => a + (b - a) * k;
function patch(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = ease(x - i), v = ease(z - j);
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
/** ยืดลายคลื่น (กองอยู่แถวกลาง) ให้กระจายเกือบเท่ากัน 0–1 */
const spread = (k) => Math.min(1, Math.max(0, 0.5 + (k - 0.5) * 1.35));
/** share = สัดส่วน 3 แบบ · t = { x, y, z } */
export function toneOf(share, t) {
  const at = spread(mix(patch(t.x / W.patch, t.z / W.patch), hash(t.x, t.z), W.mix)) + (t.y < W.flat ? W.low : -W.low / 2);
  return at < share[0] ? 0 : at < share[0] + share[1] ? 1 : 2;
}
