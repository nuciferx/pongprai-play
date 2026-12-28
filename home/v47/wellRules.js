// wellRules.js — รอกบ่อหินกลางลาน (market_well) : ของแจกตอนซ่อมเสร็จ ตักน้ำฟื้นแรงถึงเพดาน ส้มวันละครั้ง · ไม่รู้จักภาพและ DOM
// ต่อเข้า machines.js (USE / START / USE_DO / dawnMachines) · s.load = 1 เมื่อมีส้มให้รับ (ตั้งทุกเช้า)
import { WELL } from './configTown.js';
import { add, gain, say } from './bag.js';
import { capOf } from './vitals.js';

const reward = (g, loot) => Object.entries(loot).map(([id, n]) => { add(g, id, n); return gain(id, n); });
/** ซ่อมเสร็จ : แจกของขอบคุณครั้งเดียว */
export const wellStart = (g) => [...reward(g, WELL.start), say(WELL.startSay)];
/** ปุ่มตอนเดินแล้ว : แรงเต็มเพดานและไม่มีส้มรอ = บอกเหตุแทนทำท่า */
export function wellOffer(g, s) {
  if (g.vit.energy >= capOf(g) && !s.load) return { label: WELL.use, stop: WELL.full };
  return { label: WELL.use, anim: 'gather', tool: null, ms: WELL.ms, use: true };
}
/** ตักน้ำ : แรงขึ้นถึงเพดานปัจจุบัน (หิว = เพดานต่ำกว่าเต็ม) · รับส้มถ้ามี */
export function wellUse(g, s) {
  g.vit.energy = Math.max(g.vit.energy, capOf(g));
  const fruit = s.load ? reward(g, WELL.daily) : [];
  s.load = 0;
  return [{ type: 'water' }, ...fruit, say(fruit.length ? `${WELL.rest} · ${WELL.orange}` : WELL.rest)];
}
/** ตอนเช้า : มีส้มให้รับอีกครั้ง */
export function wellDawn(g) { if (g.mach.market_well?.on) g.mach.market_well.load = 1; }
