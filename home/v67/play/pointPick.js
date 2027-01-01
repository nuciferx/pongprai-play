// pointPick.js — ของชิ้นไหนอยู่ใต้จุดบนจอ (นิ้วแตะ หรือจุดขาวของเมาส์) : เทียบกับตัวของทั้งชิ้นบนจอ
import { hitOf, tallOf } from './tapRules.js';
import { touchThings } from './tapThings.js';

/** ตัวของบนจอ : เฉพาะที่อยู่หน้ากล้อง */
function onGlass(m, t) {
  const { v, foot } = m, c = v.camera.position, a = v.cam.at, far = Math.hypot(t.x - c.x, foot(t.x, t.z) - c.y, t.z - c.z);
  if ((t.x - c.x) * (a.x - c.x) + (t.z - c.z) * (a.z - c.z) <= 0) return null;
  const base = v.onScreen(t, 0), side = v.onScreen({ x: t.x + Math.cos(v.cam.yaw) * 0.5, z: t.z - Math.sin(v.cam.yaw) * 0.5 }, 0);
  return { thing: t, foot: base, head: v.onScreen(t, tallOf(t)), wide: Math.hypot(side[0] - base[0], side[1] - base[1]) * 2 * t.r, far };
}
/** → { thing, spot } · usable(t) = นับชิ้นนี้ไหม · slack = เผื่อพลาดกี่พิกเซล (ไม่ใส่ = นิ้ว) · more = ของเพิ่ม */
export function pickAt(m, x, y, usable, slack, more = []) {
  const spot = m.tap.ground(x, y), list = [];
  let water = null;
  for (const t of [...touchThings(m), ...more]) {
    if (t.wet) { if (spot && t.wet(spot)) water = t; continue; }
    const c = usable(t) ? onGlass(m, t) : null; if (c) list.push(c);
  }
  return { thing: hitOf(x, y, list, slack) ?? water, spot };
}
