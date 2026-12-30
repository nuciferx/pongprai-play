// valleyGoals.js — เป้าหมายทีละขั้นของแผนที่ใหญ่ : เมืองกับทุ่งอยู่แผ่นเดียวกัน ลูกศรจึงชี้จุดจริงได้ทุกขั้น · แถวรูปเดียวกับ GOALS ใน goalRules.js
// at(g, S, from) : from = จุดยืนของตัวเรา ชี้ของที่ใกล้ที่สุด
import { npcMet } from '../npcTalk.js';
import { KNIFE, RECIPES } from './configCraft.js';
import { CAMPFIRE } from './configBody.js';
import { JUNK_FIRST, JUNK_PILES } from './configJunk.js';
import { CH1_LODGE } from './configLodge.js';
import { GRASS_BED } from './configSleep.js';
import { STONE_ITEM } from './configStone.js';
import { FOOD_IDS } from './configThrow.js';
import { firesOn, isFire } from './fireRules.js';
import { JEFF, canStay, jeffAt, lodged } from './goalSteps.js';
import { junkTotal } from './junkRules.js';
import { LODGE_STAY, lodgeShort } from './lodgeRules.js';
import { hasTool } from './mode.js';
import { canSell } from './shopRules.js';
import { STREET_SPOT, bedOn } from './sleepRules.js';
import { stonesAt } from './stoneRules.js';
import { tinderAt } from './tinderRules.js';
import { inTown, townOf } from './townSpot.js';

export const VALLEY = 'valley';
const PILE = 'valley_yard', FIRST = JUNK_FIRST.length;
const nearest = (list, from) => (from ? list.reduce((a, b) => (!a || Math.hypot(b.x - from.x, b.z - from.z) < Math.hypot(a.x - from.x, a.z - from.z) ? b : a), null) : list[0] ?? null);
const findsOf = (g, S, want) => S.finds.filter((f, i) => g.sites[S.id].got[i] && want(f.item));
const stoneAt = (g, S, from) => nearest([...stonesAt(g, S.id), ...findsOf(g, S, (id) => id === STONE_ITEM)], from);
/** ของที่ยังขาดของสูตร ที่ใกล้ที่สุด */
function missing(g, S, from, recipe) {
  const { use } = RECIPES[recipe], short = (id) => (g.bag[id] ?? 0) < (use[id] ?? 0);
  return nearest([...tinderAt(g, S.id).filter((p) => short(p.item)), ...findsOf(g, S, short), ...(short(STONE_ITEM) ? stonesAt(g, S.id) : [])], from);
}
const fireAt = (g, S, from) => firesOn(g, S.id)[0] ?? missing(g, S, from, CAMPFIRE);
/** อยู่ในเมือง = ที่พักหรือม้านั่ง · อยู่ข้างนอก = ที่นอนหญ้า หรือหญ้าแห้งที่ยังขาด */
function bedAt(g, S, from) {
  if (from && inTown(S, from)) return townOf(S).place(lodgeShort(g) ? STREET_SPOT : LODGE_STAY);
  return bedOn(g, S.id) ?? missing(g, S, from, GRASS_BED);
}

export const VALLEY_GOALS = Object.freeze([
  { id: 'meetJeff', text: 'คุยกับเจฟที่ร้านในตลาด', done: (g) => npcMet(g, JEFF) || g.sold.day > 0, at: jeffAt },
  { id: 'sell', text: 'ขายของในกระเป๋าให้เจฟ', done: (g) => g.sold.day > 0 || !canSell(g), at: jeffAt },
  { id: 'dig', text: 'ออกประตูเมือง คุ้ยกองของเก่าที่ลานให้ครบสามครั้ง', done: (g) => junkTotal(g, PILE) >= FIRST, count: (g) => ({ now: junkTotal(g, PILE), max: FIRST }), at: () => JUNK_PILES[PILE] },
  { id: 'knife', text: 'หาหินสักก้อน แล้วคลี่ห่อผ้า ประกบเศษเหล็กกับหินทำมีด', done: (g) => hasTool(g, KNIFE) || canStay(g), at: (g, S, from) => (g.bag[STONE_ITEM] ? null : stoneAt(g, S, from)) },
  { id: 'food', text: 'เดินลงไปทุ่งหญ้า หาเห็ดหรือผักป่าไว้กิน', done: (g) => !!g.sites[VALLEY]?.fed || canStay(g), at: (g, S, from) => nearest(findsOf(g, S, (id) => FOOD_IDS.includes(id)), from) },
  { id: 'fire', text: 'ก่อกองไฟก่อนค่ำ ประกบไม้กับหินในห่อผ้า แล้วจุดด้วยไม้ขีด', done: (g) => g.placed.some((p) => isFire(p) && p.until !== undefined) || g.dawned > 1, at: fireAt },
  { id: 'sleep', text: 'หาที่นอนคืนนี้ ปูที่นอนหญ้าข้างไฟ หรือกลับไปนอนในเมือง', done: (g) => g.dawned > 1, at: bedAt },
  { id: 'save', text: 'เก็บเหรียญให้พอค่าที่พัก', done: (g) => lodged(g) || !lodgeShort(g), count: (g) => ({ now: g.coins, max: CH1_LODGE.price }) },
  { id: 'lodge', text: 'เข้าพักที่เรือนของ Martha ตอนค่ำ', done: lodged, at: (g, S) => townOf(S).place(LODGE_STAY) },
]);
