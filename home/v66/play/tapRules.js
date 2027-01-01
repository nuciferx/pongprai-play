// tapRules.js — แตะโดนของชิ้นไหน : เทียบบนจอกับตัวของทั้งชิ้น (พื้นถึงหัว) ไม่ใช่จุดบนพื้นข้างหลัง · ตรรกะล้วน
import { FINGER } from './configPlay.js';

const clamp01 = (k) => Math.max(0, Math.min(1, k));
/** ระยะจากจุด p ถึงเส้น a–b บนจอ */
export function toLine(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = dx * dx + dy * dy, k = len ? clamp01(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len) : 0;
  return Math.hypot(p[0] - a[0] - dx * k, p[1] - a[1] - dy * k);
}
export const tallOf = (t) => t.h ?? FINGER.tall[t.kind] ?? FINGER.low;
/** list = [{ thing, foot: [x, y], head: [x, y], wide: รัศมีเป็นพิกเซล, far: ระยะจากกล้อง }] → thing ที่นิ้วหรือจุดเมาส์โดน | null · slack = เผื่อพลาดกี่พิกเซล
 *  แตะโดนตัว (ไม่ต้องเผื่อนิ้ว) ชนะของที่แค่ใกล้นิ้ว · โดนหลายชิ้น = ชิ้นเล็กกว่า แล้วชิ้นที่อยู่หน้ากว่า */
export function hitOf(x, y, list, slack = FINGER.slack) {
  const hits = list.map((c) => ({ ...c, miss: Math.max(0, toLine([x, y], c.foot, c.head) - c.wide) })).filter((c) => c.miss <= slack);
  hits.sort((a, b) => a.miss - b.miss || a.wide - b.wide || a.far - b.far);
  return hits[0]?.thing ?? null;
}
