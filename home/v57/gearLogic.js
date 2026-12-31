// gearLogic.js — ตรรกะล้วนของของติดตัว (ไม่รู้จัก three/DOM/กติกา) : สัดส่วนน้ำหนัก → ระดับเป้พอง → ขนาด · ชุดไหนใส่ชิ้นไหน · ตำแหน่งกระดูกท่าพัก
import { GEAR, GEAR_OUTFIT } from './configGear.js';
import { PACK_SEAT } from './configPackFit.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (k) => k * k * (3 - 2 * k);

/** น้ำหนักที่แบก (กก.) ÷ พิกัด (กก.) → ระดับเป้พอง 0..1 (0 = ยังไม่ถึง from · 1 = เต็ม) นุ่มแบบ smoothstep */
export function loadLevel(weightKg, carryKg, cfg = GEAR.load) {
  if (!(carryKg > 0)) return 0;
  return smooth(clamp01((weightKg / carryKg - cfg.from) / (cfg.to - cfg.from)));
}

/** ระดับที่แสดงอยู่ → เข้าหาเป้า (ไม่ขึ้นกับเฟรมเรต) */
export const approach = (cur, target, dt, rate) => cur + (target - cur) * (1 - Math.exp(-rate * Math.max(0, dt)));

/** ระดับ 0..1 → { visible, scale } ของชิ้น pack_load · ต่ำกว่า hide = ซ่อน */
export function loadView(level, cfg = GEAR.load) {
  return { visible: level > cfg.hide, scale: cfg.min + (1 - cfg.min) * clamp01(level) };
}

/** ชุดนี้ใส่ชิ้นไหนบ้าง (ชุดที่ไม่อยู่ในตาราง = ใส่ครบ) */
export function piecesFor(outfit, slot = GEAR.slot, table = GEAR_OUTFIT) {
  const row = table[outfit];
  return Object.keys(slot).filter((p) => row?.[p] !== false);
}

/** ชิ้นนี้เห็นอยู่ไหม : ผู้เล่นไม่ได้ถอด (off = { ชิ้น: true }) และชิ้นที่มันเกาะอยู่ (needs) ก็ไม่ได้ถอด */
export function worn(piece, off = {}, needs = GEAR.needs) {
  return !off?.[piece] && !(needs[piece] && off?.[needs[piece]]);
}

/** ตำแหน่งกระดูกในพื้นที่ตัวละครท่ายืนพัก : คูณ matrix (แถวตามคอลัมน์ 16 ค่า แบบ three) จากข้อมูลกระดูก [{ parent, pos, quat }] */
export function restWorlds(bones) {
  const out = [];
  bones.forEach((b, i) => {
    const local = composeTQ(b.pos, b.quat);
    out[i] = b.parent >= 0 ? mul(out[b.parent], local) : local;
  });
  return out;
}

/** matrix 4×4 (column-major) จากตำแหน่ง + ควอเทอร์เนียน [x,y,z,w] */
export function composeTQ(p, q) {
  const [x, y, z, w] = q, n = Math.hypot(x, y, z, w) || 1, a = x / n, b = y / n, c = z / n, d = w / n;
  return [
    1 - 2 * (b * b + c * c), 2 * (a * b + c * d), 2 * (a * c - b * d), 0,
    2 * (a * b - c * d), 1 - 2 * (a * a + c * c), 2 * (b * c + a * d), 0,
    2 * (a * c + b * d), 2 * (b * c - a * d), 1 - 2 * (a * a + b * b), 0,
    p[0], p[1], p[2], 1,
  ];
}

export function mul(A, B) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += A[k * 4 + r] * B[c * 4 + k];
  return o;
}

/** inverse ของ matrix เคลื่อนที่+หมุน (ไม่มีสเกล) : Rᵀ และ −Rᵀ·t */
export function invRigid(M) {
  const dot = (c) => M[c * 4] * M[12] + M[c * 4 + 1] * M[13] + M[c * 4 + 2] * M[14];   // คอลัมน์ c ของ R · t
  return [M[0], M[4], M[8], 0, M[1], M[5], M[9], 0, M[2], M[6], M[10], 0, -dot(0), -dot(1), -dot(2), 1];
}

/** inverse ของกระดูกท่าพักตามชื่อ (ใช้เป็นพื้นที่ติดของ) → 16 ค่า หรือ null ถ้าไม่มีกระดูกชื่อนั้น */
export function restInverseOf(bones, name) {
  const i = bones.findIndex((b) => b.name === name);
  return i < 0 ? null : invRigid(restWorlds(bones)[i]);
}

/** inverse ของจุดที่ของเกาะ : กระดูก หรือที่นั่งเป้ (packFit.js · พิกัดข้างในเป็นพื้นที่ตัวละครอยู่แล้ว) */
export const mountInverseOf = (bones, name) => (name === PACK_SEAT ? composeTQ([0, 0, 0], [0, 0, 0, 1]) : restInverseOf(bones, name));
