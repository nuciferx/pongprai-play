// beastsCart.js — เกวียนเป็นที่ฝากของเคลื่อนที่ : จุเป็นกิโลกรัมตาม WEIGHT (config.js) · ใช้คู่กับ hud.trade เหมือนชั้นวางของ (storage.js) · ตรรกะล้วน
import { ITEM, WEIGHT } from './config.js';
import { BEAST } from './configAnimals.js';
import { add, gain, has, say } from './bag.js';

const bagOf = (g) => g.beasts.ox.cart.bag;
const wOf = (id) => WEIGHT[id] ?? 0;
const inCart = (g, id) => bagOf(g)[id] ?? 0;
export const cartWeight = (g) => Object.entries(bagOf(g)).reduce((s, [id, n]) => s + wOf(id) * n, 0);
export const cartList = (g) => Object.keys(ITEM).filter((id) => inCart(g, id) > 0).map((id) => ({ id, n: inCart(g, id) }));
export const cartLoad = (g) => `เกวียนบรรทุก ${Math.round(cartWeight(g))}/${BEAST.capacity} กก.`;

/** ใส่ของ id จากกระเป๋าลงเกวียน : ใส่เท่าที่จุได้ */
export function cartDeposit(g, id) {
  const n = has(g, id); if (!n) return [];
  const w = wOf(id), room = Math.max(0, BEAST.capacity - cartWeight(g)), k = w > 0 ? Math.min(n, Math.floor(room / w + 1e-9)) : n;
  if (k <= 0) return [say(BEAST.say.cartFull)];
  bagOf(g)[id] = inCart(g, id) + k; add(g, id, -k);
  return [{ type: 'stored' }, ...(k < n ? [say(BEAST.say.cartPart)] : [])];
}
/** ใส่ทุกอย่างในกระเป๋า ยกเว้นเมล็ดพันธุ์ (ตามแบบ depositAll ของ storage.js) */
export function cartDepositAll(g, keep = []) {
  const ids = Object.keys(ITEM).filter((id) => has(g, id) > 0 && !keep.includes(id)), out = [];
  for (const id of ids) out.push(...cartDeposit(g, id));
  return out.length ? out : [say('ไม่มีของให้ใส่เกวียน')];
}
/** หยิบของ id ทั้งกองกลับกระเป๋า */
export function cartWithdraw(g, id) {
  const n = inCart(g, id); if (!n) return [];
  bagOf(g)[id] = 0; add(g, id, n);
  return [gain(id, n)];
}
