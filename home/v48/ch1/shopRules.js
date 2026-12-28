// shopRules.js — ร้านเจฟในบทที่ 1 : ขายของเป็นเหรียญ (จำกัดต่อชนิดต่อวัน) ซื้อไม้ขีด และแลกของเดิม · ตรรกะล้วน
import { ITEM } from '../config.js';
import { TRADE_TEXT } from '../configTown.js';
import { add, gain, has, say } from '../bag.js';
import { setNpcDone } from '../npcTalk.js';
import { tradeList } from '../tradeRules.js';
import { CH1_BUYS, CH1_MATCH, COIN, MATCH, SHOP_TEXT as T, SWAP_SKIP } from './configShop.js';
import { GUIDES } from './configGuide.js';
import { dayOf, hasTool } from './mode.js';

/** ขายชนิดนี้ไปแล้วกี่ชิ้นในวันนี้ */
const soldToday = (g, id) => (g.sold.day === dayOf(g) ? g.sold.n[id] ?? 0 : 0);
/** ของที่ร้านรับซื้อทุกชนิด : [{ id, price, have, left (วันนี้ยังรับ), max (ขายได้ตอนนี้) }] */
export const sellList = (g) => Object.entries(CH1_BUYS).map(([id, { price, day }]) => {
  const have = has(g, id), left = Math.max(0, day - soldToday(g, id));
  return { id, price, have, left, max: Math.min(have, left) };
});
export const canSell = (g) => sellList(g).some((r) => r.max > 0);
/** จำนวนที่ให้เลือกขาย : หนึ่ง ครึ่ง ทั้งหมด (ไม่ซ้ำกัน) */
export const amounts = (max) => [...new Set([1, Math.floor(max / 2), max])].filter((n) => n > 0 && n <= max);

/** ขาย id จำนวน n ชิ้น · เกินที่มีหรือเกินที่รับวันนี้ = ไม่ขายเลย */
export function sell(g, id, n) {
  const row = sellList(g).find((r) => r.id === id);
  if (!row || !Number.isInteger(n) || n < 1 || n > row.max) return [say(T.noSale)];
  const pay = row.price * n, before = soldToday(g, id);
  if (g.sold.day !== dayOf(g)) g.sold = { day: dayOf(g), n: {} };
  g.sold.n[id] = before + n; g.coins += pay; add(g, id, -n);
  setNpcDone(g, TRADE_TEXT.npc);
  return [{ type: 'sell', id, n, pay }, gain(id, -n), gain(COIN, pay), say(`${T.sold}${ITEM[id]} ${n} ${T.piece} ${T.get} ${pay} ${T.coins}`)];
}
export const canBuyMatch = (g) => g.coins >= CH1_MATCH.price;
export function buyMatch(g) {
  if (!canBuyMatch(g)) return [say(T.noCoins)];
  g.coins -= CH1_MATCH.price; g.lights += CH1_MATCH.uses;
  return [{ type: 'buy', id: MATCH }, gain(COIN, -CH1_MATCH.price), gain(MATCH, CH1_MATCH.uses), say(T.bought)];
}
/** เข็มทิศกับแผนที่ : ซื้อได้ครั้งเดียว → [{ id, name, price, why, own, ok }] */
export const guideList = (g) => Object.entries(GUIDES).map(([id, x]) => ({ id, ...x, own: hasTool(g, id), ok: !hasTool(g, id) && g.coins >= x.price }));
export function buyGuide(g, id) {
  const row = guideList(g).find((r) => r.id === id);
  if (!row?.ok) return [say(row?.own ? T.owned : T.noCoins)];
  g.coins -= row.price; g.tools[id] = 1;
  return [{ type: 'buy', id, sound: 'find' }, gain(COIN, -row.price), say(row.done)];
}
/** รายการแลกของเดิมที่ใช้ได้ในบทนี้ · i = ลำดับใน TRADES สำหรับ trade(g, i) */
export const swapList = (g) => tradeList(g).filter((t) => !Object.keys(t.get).some((id) => SWAP_SKIP.includes(id)));
