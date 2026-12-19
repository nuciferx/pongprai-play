// bag.js — กระเป๋าและเหตุการณ์พื้นฐาน ใช้ร่วมกันทุกไฟล์กติกา
export const has = (g, id) => g.bag[id] ?? 0;
export const add = (g, id, n) => { g.bag[id] = has(g, id) + n; };
export const gain = (id, n) => ({ type: 'gain', id, n });
export const say = (text) => ({ type: 'say', text });
/** ของที่ฝากไว้ที่บ้าน (ตู้เสบียง + ชั้นในโรงเก็บของ ใช้กองเดียวกัน) · stock = กระเป๋า + ที่ฝาก */
export const stored = (g, id) => g.store?.[id] ?? 0;
export const stock = (g, id) => has(g, id) + stored(g, id);
/** ใช้ของ n ชิ้น : หยิบจากกระเป๋าก่อน ไม่พอค่อยหยิบจากที่ฝาก */
export function take(g, id, n) {
  const fromBag = Math.min(n, has(g, id)); add(g, id, -fromBag);
  if (n > fromBag) g.store[id] = stored(g, id) - (n - fromBag);
}
/** สภาพดินในแปลง */
export const SOIL = Object.freeze({ wild: 0, bare: 1, tilled: 2, planted: 3 });
