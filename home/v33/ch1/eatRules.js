// eatRules.js — แถวในการ์ดกินของบทที่ 1 : ดิบหรือสุก อิ่มเท่าไร และของที่ต้องย่างก่อน · ตรรกะล้วน (การกินจริงคือ eat ใน vitals.js)
import { has } from '../bag.js';
import { ITEM, RAW_FOOD, VITAL } from '../config.js';
import { COOKED } from '../configCooking.js';
import { edibles } from '../vitals.js';
import { EAT_TEXT as T, GRILL_RECIPES, NOT_YET } from './configGrill.js';

const READY = Object.freeze(['ration']);   // เสบียงสำเร็จรูป : ไม่ดิบไม่สุก
const tagOf = (id) => (COOKED[id] ? T.cooked : id in RAW_FOOD && !READY.includes(id) ? T.raw : '');
const grillable = (id) => GRILL_RECIPES.some((r) => r.use[id]);
function edibleRow(g, { id, food, meal }) {
  const note = meal ? ` · ${meal.text}` : grillable(id) ? ` · ${T.better}` : '';
  return { id, icon: id, label: ITEM[id] + tagOf(id), sub: `อิ่มขึ้น ${food}${note} · มี ${g.bag[id]}`, ok: g.vit.food < VITAL.max || !!meal };
}
/** [{ id, icon, label, sub, ok }] : ของสุกก่อน ของดิบ แล้วของที่ยังกินไม่ได้ */
export function eatRows(g) {
  const list = edibles(g).sort((a, b) => !!COOKED[b.id] - !!COOKED[a.id]);
  const later = Object.keys(NOT_YET).filter((id) => has(g, id) > 0).map((id) => ({ id, icon: id, label: ITEM[id], sub: NOT_YET[id], ok: false }));
  return [...list.map((f) => edibleRow(g, f)), ...later];
}
