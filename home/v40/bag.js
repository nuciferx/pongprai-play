// bag.js — กระเป๋าและเหตุการณ์พื้นฐาน ใช้ร่วมกันทุกไฟล์กติกา
export const has = (g, id) => g.bag[id] ?? 0;
export const add = (g, id, n) => { g.bag[id] = has(g, id) + n; };
export const gain = (id, n) => ({ type: 'gain', id, n });
export const say = (text) => ({ type: 'say', text });
/** ของที่ฝากไว้ที่บ้าน : g.store = [กองชั้นในโรงเก็บของ, กองตู้เสบียง] · stored = รวมทุกกอง · stock = กระเป๋า + ที่ฝาก */
export const keptAt = (g, i, id) => g.store?.[i]?.[id] ?? 0;
export const stored = (g, id) => (g.store ?? []).reduce((s, pile) => s + (pile[id] ?? 0), 0);
export const stock = (g, id) => has(g, id) + stored(g, id);
/** ใช้ของ n ชิ้น : หยิบจากกระเป๋าก่อน ไม่พอค่อยหยิบจากที่ฝากทีละกอง */
export function take(g, id, n) {
  let left = n - Math.min(n, has(g, id)); add(g, id, -(n - left));
  for (const pile of g.store ?? []) { const k = Math.min(left, pile[id] ?? 0); if (k) { pile[id] -= k; left -= k; } }
}
/** สภาพดินในแปลง */
export const SOIL = Object.freeze({ wild: 0, bare: 1, tilled: 2, planted: 3 });
