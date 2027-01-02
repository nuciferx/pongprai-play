// packRules.js — ของในเป้และของบนพื้นลงตารางแบบต่อช่อง : ขนาดชิ้นตามรูปทรง จำที่ที่ผู้เล่นวางไว้ และบอกว่าใส่เพิ่มได้อีกกี่ชิ้น · ตรรกะล้วน
// จำนวนของอยู่ใน g.bag กับ g.lights ที่เดียว · g.packed กับ กอง.laid จำแค่ตำแหน่ง (เซฟเก่าไม่มี = จัดให้เอง)
import { strapsWorn } from '../ch1/mendRules.js';
import { has } from '../bag.js';
import { ITEM } from '../config.js';
import { MATCH } from '../ch1/configShop.js';
import { GROUND, OUTSIDE, PACK, SHAPE } from './configPack.js';
import { fill, lay, same, settle, turnAt } from './spotRules.js';

/** ชื่อของในตารางรูปทรง : wear:jeans → jeans */
const bare = (key) => key.slice(key.indexOf(':') + 1);
export const shapeOf = (key) => SHAPE[bare(key)] ?? SHAPE.other;
export const isOutside = (id) => id in OUTSIDE;
/** ของ { รหัส: จำนวน } → กอง [{ key, n, w, h }] ชิ้นใหญ่ก่อน */
export function piecesOf(goods) {
  const out = [];
  for (const [key, total] of Object.entries(goods)) {
    const [w, h, most] = shapeOf(key);
    for (let left = total; left > 0; left -= most) out.push({ key, n: Math.min(most, left), w, h });
  }
  return out.sort((a, b) => b.w * b.h - a.w * a.h || b.w - a.w || a.key.localeCompare(b.key) || b.n - a.n);
}
/** วางทุกกองลงตารางเปล่า w × h → { placed: [{ key, n, x, y, w, h }], over: [กองที่ใส่ไม่ลง] } */
export const arrange = (pieces, w = PACK.w, h = PACK.h) => fill([], pieces, w, h);

const IN_PACK = Object.freeze({ shape: shapeOf, split: piecesOf, w: PACK.w, h: PACK.h }), ON_GROUND = Object.freeze({ shape: shapeOf, split: piecesOf, w: GROUND.w, h: GROUND.most });

/** ของที่อยู่ในช่องเป้ */
export const insideOf = (g) => ({ ...Object.fromEntries(Object.keys(ITEM).filter((id) => has(g, id) > 0 && !isOutside(id)).map((id) => [id, has(g, id)])), ...(g.lights > 0 ? { [MATCH]: g.lights } : {}) });
/** ของที่มัดข้างเป้ → [{ key, n }] */
export const outsideOf = (g) => Object.keys(OUTSIDE).filter((id) => has(g, id) > 0).map((key) => ({ key, n: has(g, key) }));
/** ใส่ id เพิ่มได้อีกกี่ชิ้นจากที่ขอ n · เป้ล้นอยู่แล้ว (เซฟเก่า) = 0 เว้นแต่ซ้อนลงกองเดิมได้ */
export function roomFor(g, id, n) {
  if (isOutside(id)) return strapsWorn(g) ? 0 : Math.min(n, Math.max(0, OUTSIDE[id] - has(g, id)));
  const now = insideOf(g), spill = settle(g.packed, now, IN_PACK).over.length;
  for (let k = n; k > 0; k--) if (settle(g.packed, { ...now, [id]: (now[id] ?? 0) + k }, IN_PACK).over.length <= spill) return k;
  return 0;
}

/** ตารางที่จัดเองได้ : box = { all() → { placed, over } และจำตำแหน่งไว้, lay(ชิ้น, จาก) → ตารางใหม่ | null, set(ตาราง), turn(ชิ้น) → ชิ้นที่หมุนแล้ว | null, tidy(), less(ชิ้น) } */
function boxOf(spec, goods, read, write) {
  const all = () => { const r = settle(read(), goods(), spec); write(r.placed); return r; };
  return {
    w: spec.w, h: spec.h, all, set: write,
    lay: (piece, from = null) => lay(all().placed, piece, from, spec),
    turn(p) { const r = turnAt(all().placed, p, spec); if (r) write(r.list); return r?.at ?? null; },
    tidy: () => write([]),
    /** เอาชิ้นนี้ออกจากตาราง (เรียกก่อนย้ายของออกจริง กองอื่นของชนิดเดียวกันจะอยู่ที่เดิม) */
    less: (p) => write(all().placed.filter((q) => !same(q, p))),
  };
}
export const packBox = (g) => boxOf(IN_PACK, () => insideOf(g), () => g.packed, (list) => { g.packed = list; });
export const groundBox = (d) => boxOf(ON_GROUND, () => d.bag, () => d.laid, (list) => { d.laid = list; });
/** ชิ้นนี้ลงตารางในเป้ไหม (เสื้อผ้า ของติดตัว และของที่มัดข้างเป้ไม่ลง) */
export const goesInPack = (key) => !key.includes(':') && !isOutside(key);
