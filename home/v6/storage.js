// storage.js — ฝากของไว้ที่บ้าน : ตู้เสบียงในบ้านรับอาหาร · ชั้นในโรงเก็บของรับของอื่น (เมล็ดพันธุ์ติดตัวไว้ปลูก) · ไม่รู้จักภาพและ DOM
// ของที่ฝากใช้กองเดียว (g.store) โต๊ะช่างกับการซ่อมบ้านหยิบจากกองนี้ได้เลย
import { ITEM, KEEP_ON, PANTRY } from './config.js';
import { add, has, say, stored } from './bag.js';

/** ที่ฝาก i : 0 = ชั้นในโรงเก็บของ · 1 = ตู้เสบียงในบ้าน */
export const SPOTS = Object.freeze([{ name: 'ชั้นวางของ', fits: (id) => !PANTRY.includes(id) && !KEEP_ON.includes(id) }, { name: 'ตู้เสบียง', fits: (id) => PANTRY.includes(id) }]);
const carried = (g, i) => Object.keys(g.bag).filter((id) => has(g, id) > 0 && SPOTS[i].fits(id));
export const keptHere = (g, i) => Object.keys(g.store).filter((id) => stored(g, id) > 0 && SPOTS[i].fits(id));

export function storeOffer(g, i) {
  const take = keptHere(g, i).length ? { kind: 'takeout', i, label: 'หยิบของ', anim: null, ms: 0 } : null;
  if (!carried(g, i).length) return take ? { ...take, label: `หยิบของจาก${SPOTS[i].name}` } : { kind: 'store', label: SPOTS[i].name, anim: null, ms: 0, stop: i ? 'ตู้ว่าง เก็บอาหารเข้ามาได้' : 'ชั้นว่าง เอาไม้ หิน อะไหล่มาเก็บได้' };
  return { kind: 'store', i, label: `เก็บของเข้า${SPOTS[i].name}`, anim: 'reach', tool: null, ms: 700, alt: take };
}
/** ฝากของทุกชิ้นที่เข้ากับที่ฝาก i */
export function deposit(g, i) {
  const ids = carried(g, i);
  for (const id of ids) { g.store[id] = stored(g, id) + has(g, id); add(g, id, -has(g, id)); }
  return [{ type: 'stored' }, say(`เก็บ${ids.map((id) => ITEM[id]).join(' ')} เข้า${SPOTS[i].name}แล้ว`)];
}
/** หยิบของ id ทั้งกองกลับใส่กระเป๋า */
export function withdraw(g, id) {
  const n = stored(g, id); if (!n) return [];
  g.store[id] = 0; add(g, id, n);
  return [{ type: 'gain', id, n }];
}
