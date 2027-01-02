// heroFrame.js — หุ่นตัวเรา (ตรรกะล้วน ไม่รู้จัก three/DOM) : ยกข้อไหล่ และสนามดัดผิวรอบไหล่กับอก
// ตัวเลขอยู่ใน hero_frame.json ใช้ร่วมกับ tools/art/wearBulk.py ผิว กระดูก และสายสะพายจึงขยับเท่ากัน
import { squareClips, widenBones } from './heroShoulders.js';

const SHOULDERS = ['LeftShoulder', 'RightShoulder'];

const smooth = (v, [a, b]) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

/** หมุนเวกเตอร์ด้วย quaternion กลับด้าน */
function unturn([x, y, z, w], v) {
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const u = [-x, -y, -z], c = cross(u, v).map((n, i) => n + w * v[i]), d = cross(u, c);
  return v.map((n, i) => n + 2 * d[i]);
}

/** ข้อไหล่สองข้างสูงขึ้นในท่าพัก → รายการกระดูกใหม่ (ของเดิมไม่ถูกแก้) */
export function raiseShoulders(bones, frame) {
  return bones.map((b) => {
    if (!SHOULDERS.includes(b.name)) return b;
    let up = [0, frame.raise, 0];
    const line = [];
    for (let p = b.parent; p >= 0; p = bones[p].parent) line.unshift(bones[p].quat);
    for (const q of line) up = unturn(q, up);
    return { ...b, pos: b.pos.map((v, i) => v + up[i]) };
  });
}

/** จุดบนตัวในท่าพัก → [dy, dz] ที่ผิวตรงนั้นขยับ */
export function frameShift(x, y, z, frame) {
  const { yoke, chest } = frame, near = Math.exp(-(((y - chest.y) / chest.span) ** 2) - ((x / chest.x) ** 2));
  return [frame.raise * smooth(Math.abs(x), yoke.x) * smooth(y, yoke.y) * smooth(z, yoke.z) * (1 - smooth(y, yoke.head)), z > 0 ? chest.push * near * Math.min(1, z / 0.03) : 0];
}

/** ไฟล์ผิวดิบ + หุ่น → ผิวที่เกมใช้ : ยกข้อไหล่ (ผิวในไฟล์ดัดรอไว้แล้ว) ขยายไหล่ และแก้ทุกท่าในไฟล์ */
export function frameSkin(raw, frame) {
  const unwide = raiseShoulders(raw.bones, frame);
  if (!frame.square) return { ...raw, bones: unwide, frame };
  const skin = { ...raw, bones: widenBones(unwide, frame), unwide, frame };
  return { ...skin, clips: squareClips(raw.clips, skin) };
}
