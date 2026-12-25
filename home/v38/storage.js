// storage.js — ฝากของไว้ที่บ้าน : ชั้นในโรงเก็บของกับตู้เสบียงในบ้าน รับของได้ทุกอย่าง แยกกองกัน ไม่จำกัดจำนวน · ไม่รู้จักภาพและ DOM
// โต๊ะช่างกับการซ่อมบ้านหยิบจากทุกกองได้ (stock/take ใน bag.js)
import { ITEM, KEEP_ON, PANTRY, STORE } from './config.js';
import { add, has, keptAt, say } from './bag.js';

export const newStore = () => STORE.map(() => ({}));
/** เซฟเก่า : ไม่มีที่ฝาก หรือฝากรวมกองเดียว (v6) → แยกของกินเข้าตู้ ของอื่นขึ้นชั้น */
export function fillStore(g) {
  if (Array.isArray(g.store)) { while (g.store.length < STORE.length) g.store.push({}); return; }
  const old = g.store ?? {}; g.store = newStore();
  for (const [id, n] of Object.entries(old)) if (n > 0) g.store[PANTRY.includes(id) ? 1 : 0][id] = n;
}
/** ของในกระเป๋า / ในที่ฝาก i → [{ id, n }] เรียงตามตาราง ITEM */
export const bagList = (g) => Object.keys(ITEM).filter((id) => has(g, id) > 0).map((id) => ({ id, n: has(g, id) }));
export const keptList = (g, i) => Object.keys(ITEM).filter((id) => keptAt(g, i, id) > 0).map((id) => ({ id, n: keptAt(g, i, id) }));

/** เดินถึงที่ฝาก → เปิดการ์ดสองฝั่ง (main.js เปิดการ์ดจากเหตุการณ์ 'storage') */
export const storeOffer = (g, i) => ({ kind: 'store', i, label: `เปิด${STORE[i].name}`, anim: null, ms: 0 });
export const openStore = (i) => [{ type: 'storage', i }];

/** ย้ายของ id ทั้งกองจากกระเป๋าเข้าที่ฝาก i */
export function deposit(g, i, id) {
  const n = has(g, id); if (!n) return [];
  g.store[i][id] = keptAt(g, i, id) + n; add(g, id, -n);
  return [{ type: 'stored' }];
}
/** เก็บทุกอย่างในกระเป๋า ยกเว้นเมล็ด */
export function depositAll(g, i) {
  const ids = bagList(g).map((x) => x.id).filter((id) => !KEEP_ON.includes(id));
  if (!ids.length) return [say('ไม่มีของให้เก็บ เมล็ดพันธุ์ติดตัวไว้ปลูก')];
  for (const id of ids) deposit(g, i, id);
  return [{ type: 'stored' }, say(`เก็บ${ids.map((id) => ITEM[id]).join(' ')} เข้า${STORE[i].name}แล้ว`)];
}
/** หยิบของ id ทั้งกองจากที่ฝาก i กลับใส่กระเป๋า */
export function withdraw(g, i, id) {
  const n = keptAt(g, i, id); if (!n) return [];
  g.store[i][id] = 0; add(g, id, n);
  return [{ type: 'gain', id, n }];
}
