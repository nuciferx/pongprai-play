// packRules.js — จัดของลงตารางแบบต่อช่อง : ของเป็นกองตามรูปทรง หมุนได้ และบอกว่าใส่เพิ่มได้อีกกี่ชิ้น · ตรรกะล้วน
// จำนวนของยังอยู่ใน g.bag กับ g.lights ที่เดียว ตำแหน่งในตารางคิดใหม่จากของที่มี จึงไม่ต้องจำในเซฟ
import { strapsWorn } from '../ch1/mendRules.js';
import { has } from '../bag.js';
import { ITEM } from '../config.js';
import { MATCH } from '../ch1/configShop.js';
import { OUTSIDE, PACK, SHAPE } from './configPack.js';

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

const free = (used, w, x, y, a, b) => {
  for (let j = y; j < y + b; j++) for (let i = x; i < x + a; i++) if (used[j * w + i]) return false;
  return true;
};
/** ช่องแรกที่วางได้ (แถวบนก่อน) → [x, y] | null */
function spotFor(used, w, h, a, b) {
  for (let y = 0; y + b <= h; y++) for (let x = 0; x + a <= w; x++) if (free(used, w, x, y, a, b)) return [x, y];
  return null;
}
function put(used, w, h, p) {
  const turns = p.w === p.h ? [[p.w, p.h]] : [[p.w, p.h], [p.h, p.w]];
  for (const [a, b] of turns) {
    const at = spotFor(used, w, h, a, b);
    if (!at) continue;
    for (let j = 0; j < b; j++) used.fill(1, (at[1] + j) * w + at[0], (at[1] + j) * w + at[0] + a);
    return { ...p, x: at[0], y: at[1], w: a, h: b };
  }
  return null;
}
/** วางทุกกองลงตาราง w × h → { placed: [{ key, n, x, y, w, h }], over: [กองที่ใส่ไม่ลง] } */
export function arrange(pieces, w = PACK.w, h = PACK.h) {
  const used = new Uint8Array(w * h), placed = [], over = [];
  for (const p of pieces) { const done = put(used, w, h, p); if (done) placed.push(done); else over.push(p); }
  return { placed, over };
}

/** ของที่อยู่ในช่องเป้ */
export const insideOf = (g) => ({ ...Object.fromEntries(Object.keys(ITEM).filter((id) => has(g, id) > 0 && !isOutside(id)).map((id) => [id, has(g, id)])), ...(g.lights > 0 ? { [MATCH]: g.lights } : {}) });
/** ของที่มัดข้างเป้ → [{ key, n }] */
export const outsideOf = (g) => Object.keys(OUTSIDE).filter((id) => has(g, id) > 0).map((key) => ({ key, n: has(g, key) }));
/** ใส่ id เพิ่มได้อีกกี่ชิ้นจากที่ขอ n · เป้ล้นอยู่แล้ว (เซฟเก่า) = 0 เว้นแต่ซ้อนลงกองเดิมได้ */
export function roomFor(g, id, n) {
  if (isOutside(id)) return strapsWorn(g) ? 0 : Math.min(n, Math.max(0, OUTSIDE[id] - has(g, id)));
  const now = insideOf(g), spill = arrange(piecesOf(now)).over.length;
  for (let k = n; k > 0; k--) if (arrange(piecesOf({ ...now, [id]: (now[id] ?? 0) + k })).over.length <= spill) return k;
  return 0;
}
