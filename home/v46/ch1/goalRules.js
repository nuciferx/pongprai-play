// goalRules.js — เป้าหมายของบทที่ 1 ทีละขั้น : ข้อความมุมจอและจุดที่ลูกศรชี้ · ตรรกะล้วน
// เติมขั้นใหม่ = เพิ่มหนึ่งแถวใน GOALS ตามลำดับที่อยากให้เล่น · แสดงแถวแรกที่ done(g) ยังไม่จริง
//   { id, text, map (แผนที่ที่ต้องไปทำ), done(g), count?(g) → { now, max } ขึ้นท้ายข้อความ, at?(g, S) → จุดบนแผนที่นั้น · ไม่มี = ลูกศรชี้ตามกติกาของแผนที่ }
import { npcMet } from '../npcTalk.js';
import { canSell } from './shopRules.js';
import { JUNK_FIRST, JUNK_PILES } from './configJunk.js';
import { junkTotal } from './junkRules.js';
import { CAMPFIRE } from './configBody.js';
import { CH1_LODGE } from './configLodge.js';
import { GRASS_BED } from './configSleep.js';
import { KNIFE, RECIPES } from './configCraft.js';
import { STONE_ITEM } from './configStone.js';
import { FOOD_IDS } from './configThrow.js';
import { hasTool } from './mode.js';
import { firesOn, isFire } from './fireRules.js';
import { LODGE_STAY, lodgeShort } from './lodgeRules.js';
import { STREET_SPOT, bedOn } from './sleepRules.js';
import { stonesAt } from './stoneRules.js';
import { tinderAt } from './tinderRules.js';

const JEFF = 'jeff', LODGE_MAP = 'market';
const visited = (g, id) => !!g.sites[id]?.met;
const jeffAt = (g, S) => S.npcs.find((n) => n.id === JEFF);
/** ก่อไฟ : กองที่ยังไม่ได้จุด → วัตถุดิบที่ยังขาดบนแผนที่นี้ */
function fireStep(g, S) {
  const cold = firesOn(g, S.id)[0], use = RECIPES[CAMPFIRE].use, short = (id) => (g.bag[id] ?? 0) < (use[id] ?? 0);
  if (cold) return cold;
  const got = g.sites[S.id]?.got ?? [];
  return tinderAt(g, S.id).find((p) => short(p.item)) ?? S.finds.find((f, i) => got[i] && short(f.item)) ?? (short(STONE_ITEM) ? stonesAt(g, S.id)[0] : null) ?? null;
}
/** หาที่นอน : ในเมือง = ที่พักถ้าเงินพอ ไม่พอก็ม้านั่ง · นอกเมือง = ที่นอนหญ้า หรือหญ้าแห้งที่ยังขาด */
function sleepStep(g, S) {
  if (S.id === LODGE_MAP) return lodgeShort(g) ? STREET_SPOT : LODGE_STAY;
  const need = RECIPES[GRASS_BED].use;
  return bedOn(g, S.id) ?? tinderAt(g, S.id).find((p) => (g.bag[p.item] ?? 0) < (need[p.item] ?? 0)) ?? null;
}
const lodged = (g) => !!g.vit.lodged;
/** ผ่านคืนแรกแล้วและเงินพอค่าที่พัก = ข้ามมีดกับของกินไปที่พักก่อน */
const canStay = (g) => g.dawned > 1 && !lodged(g) && !lodgeShort(g);
export const GOALS = Object.freeze([
  { id: 'meetJeff', text: 'คุยกับเจฟที่ร้านในตลาด', map: 'market', done: (g) => npcMet(g, JEFF) || g.sold.day > 0, at: jeffAt },
  { id: 'sell', text: 'ขายของในกระเป๋าให้เจฟ', map: 'market', done: (g) => g.sold.day > 0 || !canSell(g), at: jeffAt },
  { id: 'yard', text: 'ออกประตูเมืองไปดูลานข้างหน้า', map: 'gate', done: (g) => visited(g, 'gate') },
  { id: 'dig', text: 'คุ้ยกองขยะที่ลานหน้าประตูให้ครบสามครั้ง', map: 'gate', done: (g) => junkTotal(g, 'gate') >= JUNK_FIRST.length, at: () => JUNK_PILES.gate },
  { id: 'knife', text: 'หาหินสักก้อน แล้วคลี่ห่อผ้า ประกบเศษเหล็กกับหินทำมีด', done: (g) => hasTool(g, KNIFE) || canStay(g), at: (g, S) => (g.bag[STONE_ITEM] ? null : stonesAt(g, S.id)[0]) },
  { id: 'food', text: 'หาของกินในทุ่งรอยเท้า เห็ด ผักป่า หรือกระต่ายก็ได้', map: 'hunting', done: (g) => !!g.sites.hunting?.fed || FOOD_IDS.some((id) => g.bag[id] > 0) || canStay(g) },
  { id: 'fire', text: 'ก่อกองไฟก่อนค่ำ ประกบไม้กับหินในห่อผ้า แล้วจุดด้วยไม้ขีด', done: (g) => g.placed.some((p) => isFire(p) && p.until !== undefined) || g.dawned > 1, at: fireStep },
  { id: 'sleep', text: 'หาที่นอนคืนนี้ ปูที่นอนหญ้าข้างไฟ หรือกลับไปนอนในเมือง', done: (g) => g.dawned > 1, at: sleepStep },
  { id: 'save', text: 'เก็บเหรียญให้พอค่าที่พัก', done: (g) => lodged(g) || !lodgeShort(g), count: (g) => ({ now: g.coins, max: CH1_LODGE.price }) },
  { id: 'lodge', text: 'เข้าพักที่เรือนของ Martha ตอนค่ำ', map: LODGE_MAP, done: lodged, at: () => LODGE_STAY },
]);

/** ขั้นที่ต้องทำต่อ · ครบแล้ว หรืออยู่บนแผนที่ทดลองเดิน (g.trial) = null */
export function nextStep(g) {
  const q = g.trial ? null : GOALS.find((x) => !x.done(g));
  return q ? { ...q, ...q.count?.(g) } : null;
}
/** ทางจากแผนที่นี้ไปแผนที่ map : ประตูที่ตรงไป → ทางออก → ประตูแรก */
const wayTo = (S, map) => S.doors?.find((d) => d.to === map) ?? S.exit ?? S.doors?.[0] ?? null;
export function stepPoint(g, S) {
  const q = nextStep(g);
  if (!q) return null;
  return q.map && q.map !== S.id ? wayTo(S, q.map) : q.at?.(g, S) ?? null;
}
