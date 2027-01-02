// quickRules.js — ช่องลัด 6 ช่อง (คีย์ 1–6) : ช่องจำชนิดของไว้ใน g.quick ของหมดแล้วช่องยังอยู่ ได้ของเดิมมาก็ใช้ต่อ · ตรรกะล้วน
import { has } from '../bag.js';
import { HAND_ITEM } from '../ch1/configEquip.js';
import { handOrder, handsOf } from '../ch1/huntRules.js';
import { MATCH } from '../ch1/configShop.js';
import { THROW_ID } from '../ch1/configThrow.js';
import { TORCH } from '../ch1/configTorch.js';
import { hasTorch } from '../ch1/torchRules.js';
import { COOKED } from '../configCooking.js';
import { RAW_FOOD } from '../config.js';
import { hasMap } from './mapRules.js';

export const QUICK = 6;
/** กดช่องแล้วเกิดอะไร : hold ถือ · eat กิน · torch จุดหรือดับคบ · heal พันแผล · map กาง */
export const USE = Object.freeze({ hold: 'hold', eat: 'eat', torch: 'torch', heal: 'heal', map: 'map' });
const FIXED = Object.freeze({ [TORCH]: USE.torch, [MATCH]: USE.torch, cloth: USE.heal, map: USE.map });
/** ของชนิดนี้ใส่ช่องลัดได้ไหม → ค่าใน USE | null */
export const useOf = (id) => (id in HAND_ITEM ? USE.hold : FIXED[id] ?? (id in RAW_FOOD || id in COOKED ? USE.eat : null));

/** มีอยู่กี่ชิ้น · ของชิ้นเดียว (มีด หอก แผนที่) = 1 หรือ 0 */
export function countOf(g, id) {
  if (id === THROW_ID) return has(g, id);
  if (id in HAND_ITEM) return handsOf(g).includes(id) ? 1 : 0;
  if (id === TORCH) return Math.max(has(g, id), hasTorch(g) ? 1 : 0);
  if (id === MATCH) return g.lights ?? 0;
  return id === 'map' ? +hasMap(g) : has(g, id);
}
/** ช่องทั้งหมดของเกมนี้ (เซฟเก่าไม่มี = สร้างให้) · seen = ของที่เคยใส่ช่องให้เองแล้ว เอาออกไปจะไม่เด้งกลับมา */
function boxOf(g) {
  const q = g.quick, list = Array.isArray(q?.slots) ? q.slots : [];
  if (q && list.length === QUICK && Array.isArray(q.seen)) return q;
  return (g.quick = { slots: Array.from({ length: QUICK }, (_, i) => (typeof list[i] === 'string' && useOf(list[i]) ? list[i] : null)), seen: Array.isArray(q?.seen) ? q.seen : [] });
}
/** ของถือชิ้นใหม่เข้าช่องว่างให้เองหนึ่งครั้ง · คืนช่องปัจจุบัน */
export function slotsOf(g) {
  const q = boxOf(g), own = handsOf(g);
  for (const id of handOrder(g)) {
    if (!own.includes(id) || q.seen.includes(id)) continue;
    const free = q.slots.indexOf(null);
    if (free < 0 && !q.slots.includes(id)) break;
    q.seen.push(id); if (!q.slots.includes(id)) q.slots[free] = id;
  }
  return q.slots;
}
/** ใส่ของลงช่อง i · ของเดิมในช่องสลับไปช่องเก่าของชิ้นนี้ · id = null เอาออก → false = ของชนิดนี้ใส่ไม่ได้ */
export function putSlot(g, i, id) {
  const s = slotsOf(g), q = g.quick;
  if (!(i >= 0 && i < QUICK) || (id !== null && !useOf(id))) return false;
  const from = id === null ? -1 : s.indexOf(id);
  if (from >= 0) s[from] = s[i];
  s[i] = id;
  if (id && !q.seen.includes(id)) q.seen.push(id);
  return true;
}
