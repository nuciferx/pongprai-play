// goalSteps.js — จุดที่ลูกศรชี้และเงื่อนไขที่เป้าหมายทุกแผนที่ใช้ร่วมกัน (goalRules.js valleyGoals.js) · ตรรกะล้วน
import { CAMPFIRE } from './configBody.js';
import { GRASS_BED } from './configSleep.js';
import { RECIPES } from './configCraft.js';
import { STONE_ITEM } from './configStone.js';
import { firesOn } from './fireRules.js';
import { LODGE_STAY, lodgeShort } from './lodgeRules.js';
import { STREET_SPOT, bedOn } from './sleepRules.js';
import { stonesAt } from './stoneRules.js';
import { tinderAt } from './tinderRules.js';
import { allTown } from './townSpot.js';

export const JEFF = 'jeff', LODGE_MAP = 'market';
export const visited = (g, id) => !!g.sites[id]?.met;
export const jeffAt = (g, S) => S.npcs.find((n) => n.id === JEFF);
/** ก่อไฟ : กองที่ยังไม่ได้จุด → วัตถุดิบที่ยังขาดบนแผนที่นี้ */
export function fireStep(g, S) {
  const cold = firesOn(g, S.id)[0], use = RECIPES[CAMPFIRE].use, short = (id) => (g.bag[id] ?? 0) < (use[id] ?? 0);
  if (cold) return cold;
  const got = g.sites[S.id]?.got ?? [];
  return tinderAt(g, S.id).find((p) => short(p.item)) ?? S.finds.find((f, i) => got[i] && short(f.item)) ?? (short(STONE_ITEM) ? stonesAt(g, S.id)[0] : null) ?? null;
}
/** หาที่นอน : ในเมือง = ที่พักถ้าเงินพอ ไม่พอก็ม้านั่ง · นอกเมือง = ที่นอนหญ้า หรือหญ้าแห้งที่ยังขาด */
export function sleepStep(g, S) {
  if (allTown(S)) return lodgeShort(g) ? STREET_SPOT : LODGE_STAY;
  const need = RECIPES[GRASS_BED].use;
  return bedOn(g, S.id) ?? tinderAt(g, S.id).find((p) => (g.bag[p.item] ?? 0) < (need[p.item] ?? 0)) ?? null;
}
export const lodged = (g) => !!g.vit.lodged;
/** ผ่านคืนแรกแล้วและเงินพอค่าที่พัก = ข้ามมีดกับของกินไปที่พักก่อน */
export const canStay = (g) => g.dawned > 1 && !lodged(g) && !lodgeShort(g);
