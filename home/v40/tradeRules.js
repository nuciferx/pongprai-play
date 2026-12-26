// tradeRules.js — ร้านเจฟแลกของ : ตรวจของพอ หัก/เพิ่มกระเป๋า · ไม่รู้จักภาพและ DOM (แผงอยู่ที่ marketPanels.js)
// ของที่รับเพิ่มไม่ถูกกั้นด้วยพิกัดน้ำหนัก : เกินพิกัดแล้วเดินช้าลงตาม slowOf ใน vitals.js เหมือนเก็บของอื่น
import { TRADES, TRADE_TEXT } from './configTown.js';
import { add, gain, has, say } from './bag.js';
import { setNpcDone } from './npcTalk.js';

const canPay = (g, give) => Object.entries(give).every(([id, n]) => has(g, id) >= n);
/** รายการแลกทั้งหมด : [{ i, give, get, ok }] · ok = ของในกระเป๋าพอ */
export const tradeList = (g) => TRADES.map((t, i) => ({ i, give: t.give, get: t.get, ok: canPay(g, t.give) }));

/** แลกรายการที่ i : หักของที่ให้ เพิ่มของที่ได้ แล้วเจฟเปลี่ยนเป็นคำพูด "ทำงานให้แล้ว" */
export function trade(g, i) {
  const t = TRADES[i];
  if (!t || !canPay(g, t.give)) return [say(TRADE_TEXT.short)];
  const out = [];
  for (const [id, n] of Object.entries(t.give)) { add(g, id, -n); out.push(gain(id, -n)); }
  for (const [id, n] of Object.entries(t.get)) { add(g, id, n); out.push(gain(id, n)); }
  setNpcDone(g, TRADE_TEXT.npc);
  return [{ type: 'trade', i }, ...out, say(TRADE_TEXT.done)];
}
