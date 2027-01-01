// lodgeRules.js — ค่าที่พัก : ขาดอีกกี่เหรียญ และข้อความบนป้าย · ตรรกะล้วน
import { at } from '../marketPlan.js';
import { BED } from './configSleep.js';
import { CH1_LODGE, LODGE_SPOT, LODGE_TEXT as T } from './configLodge.js';

/** ที่ที่จะนอน (รูปเดียวกับ spot ใน sleepRules.js) */
export const LODGE_STAY = Object.freeze({ kind: BED.lodge, ...at(LODGE_SPOT.X, LODGE_SPOT.Z) });

/** ยังขาดกี่เหรียญ · 0 = พอค่าห้อง */
export const lodgeShort = (g) => Math.max(0, CH1_LODGE.price - g.coins);
export function lodgeText(g) {
  const short = lodgeShort(g);
  return `${T.room} ${CH1_LODGE.price} ${T.coins} · ${short ? `${T.short} ${short} ${T.coins}` : T.enough}`;
}
/** จ่ายค่าห้องหนึ่งคืน · เรียกในก้อนเดียวกับการหลับเท่านั้น (sleepCard.js ตรวจว่าเงินพอแล้ว) */
export function payRoom(g) { g.coins -= CH1_LODGE.price; }
