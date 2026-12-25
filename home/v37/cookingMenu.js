// cookingMenu.js — ส่วนที่ผู้เล่นเห็นและได้ยินของการย่าง : การ์ดเมนู คำชวน และเสียงตามเหตุการณ์ของ cookingRules.js
import { ITEM } from './config.js';
import { COOKED, COOK_TEXT as T, FUEL, RECIPES } from './configCooking.js';
import { canCook, fuelOf, partsOf } from './cookingRules.js';

const SOUND = Object.freeze({ fire: 'ignite', sizzle: 'sizzle', flip: 'sizzle', done: 'find' });

/** เล่นเสียงของเหตุการณ์ย่าง (เหตุการณ์อื่นไม่ทำอะไร) · tag = คำนำหน้าเหตุการณ์ของ createCooking */
export function playCook(sound, e, tag = 'cook') {
  const [from, phase] = e.type.split('-');
  if (from === tag && SOUND[phase]) sound.play(SOUND[phase]);
}
/** มีเนื้อหรือปลาแต่ยังไม่เคยย่าง → คำชวนไปกองไฟ */
export const cookNote = (R) => (R.invite() ? T.invite : null);

/** บรรทัดเชื้อไฟ : ที่จะใช้จริง หรือทุกทางเลือกเป็นสีแดงเมื่อยังไม่มี */
function fuelLine(g) {
  const fuel = fuelOf(g), list = fuel ? [fuel] : FUEL;
  return { text: `${T.fuel} ${list.map((f) => `${ITEM[f.id]} ${f.n}`).join(' หรือ ')}`, miss: !fuel };
}
/** แถวหนึ่งเมนู : อิ่มเท่าไร ผลพิเศษ ของที่ใช้ (มี/ต้องใช้) · burn = บรรทัดเชื้อไฟ (ไม่ใส่ = ไม่บอก) */
export function cookRow(g, r, burn = null, ok = canCook(g, r)) {
  const { name, food, meal } = COOKED[r.id], n = r.out[1];
  const parts = partsOf(g, r).map((p) => ({ text: `${ITEM[p.id]} ${p.have}/${p.n}`, miss: p.miss }));
  return { icon: r.out[0], label: n > 1 ? `${name} ×${n}` : name, ok, sub: [{ text: `อิ่ม ${food}${meal ? ` · ${meal.text}` : ''}` }, ...parts, ...(burn ? [burn] : [])] };
}
/** การ์ดเลือกเมนู · เลือกแล้วกลับไปกดค้างที่ปุ่มเพื่อย่าง */
export function cookMenu(g, hud, C) {
  const burn = fuelLine(g);
  hud.choose(T.menu, RECIPES.map((r) => cookRow(g, r, burn)), (i) => C.choose(RECIPES[i].id), 'cook');
}
