// huntRules.js — ทุ่งล่าอ่านจากสิ่งที่มีจริง : อาวุธในมือ (รวมก้อนหินในกระเป๋า) ของจากซาก สัตว์ร้าย เบ็ด และกองไฟเก่า · เกมเดิมมีครบทุกอย่างแต่ไม่ปาหิน · ตรรกะล้วน
import { has } from '../bag.js';
import { WEAPON_IDS } from '../configWeapons.js';
import { GUN_IDS, SHAFT_KIND } from '../guns/configGuns.js';
import { BUSH_KIND } from './configBush.js';
import { KNIFE } from './configCraft.js';
import { JUNK_KIND } from './configJunk.js';
import { MACHETE, MOW_KIND } from './configMow.js';
import { POLE_KIND } from './configPole.js';
import { FIRE_ACT } from './configFire.js';
import { GRILL_ACT } from './configGrill.js';
import { STONE_KIND } from './configStone.js';
import { TINDER_KIND } from './configTinder.js';
import { CLUB } from './configClub.js';
import { THROW_ID, THROW_KIND, THROW_PREY } from './configThrow.js';
import { fights } from './woundRules.js';
import { hasHome, hasTool, isChapter } from './mode.js';

/** ทุกอย่างที่ถือได้ในทุ่ง เรียงตามปุ่มเลือก */
export const HELD_IDS = Object.freeze([...WEAPON_IDS, THROW_ID]);
const owns = (g, id) => (id === THROW_ID ? isChapter(g) && has(g, THROW_ID) > 0 : hasTool(g, id));
export const weaponsOf = (g) => HELD_IDS.filter((id) => owns(g, id));
const KNIVES = Object.freeze([KNIFE, MACHETE]), BLADES = Object.freeze([...KNIVES, CLUB]);
/** ช่องของในมือทั้งหมด (1–6) : อาวุธ + มีดหยาบกับมีดยาวของบทที่ 1 (ไม้ท่อนอยู่เฉพาะลำดับของบทที่ 1) */
export const HAND_IDS = Object.freeze([...HELD_IDS, ...KNIVES]);
/** ทุกอย่างที่เซฟจำว่าถืออยู่ได้ : รวมอาวุธยิงของบทที่ 1 */
export const HOLD_IDS = Object.freeze([...HAND_IDS, CLUB, ...GUN_IDS]);
/** ลำดับช่องของในมือ (ช่องแรก = เลข 1) : บทที่ 1 เริ่มที่หินกับมีด เพราะเป็นของชุดแรกที่มี · เกมเดิมเรียงตามอาวุธ */
export const handOrder = (g) => (isChapter(g) ? [THROW_ID, ...KNIVES, ...WEAPON_IDS, CLUB, ...GUN_IDS] : HAND_IDS);
export const handsOf = (g) => [...weaponsOf(g), ...(isChapter(g) ? BLADES.filter((id) => hasTool(g, id)) : []), ...(isChapter(g) ? GUN_IDS.filter((id) => !!g.tools?.[id]) : [])];
/** เลือก "มือเปล่า" เอง (บทที่ 1) */
export const BARE = 'bare';
/** ของในมือ : ที่เลือกไว้ถ้ามีจริง (มีดต้องเลือกเอง) · ไม่งั้นอาวุธอย่างแรกที่มี · มือเปล่า = null */
export function heldId(g, chosen) {
  if (chosen === BARE && isChapter(g)) return null;
  return handsOf(g).includes(chosen) ? chosen : weaponsOf(g)[0] ?? null;
}
/** ของที่ได้จากซาก : บทที่ 1 หิ้วกระต่ายทั้งตัว (ชำแหละทีหลัง) · นอกนั้นตามตารางสัตว์ */
export const carcassItems = (g, def) => (isChapter(g) && def.kind === THROW_PREY ? { rabbit: 1 } : def.items);
/** ก่อนมีบ้านไม่ปล่อยสัตว์ร้าย (def.threat) ลงทุ่ง · เปิดระบบบาดแผล = หมูป่าออกด้วย (หมาป่ายังพักไว้ก่อน ให้ฉากสู้เหลือเรากับคนเฝ้าลัง) */
export const roams = (g, def) => hasHome(g) || !def.threat || (fights(g) && def.threat !== 'wolf');
export const canFish = (g) => !isChapter(g) || hasTool(g, 'rod');
/** กองไฟประจำทุ่งใช้ได้ไหม · บทที่ 1 ผู้เล่นก่อไฟเอง กองเดิมจึงดับอยู่ */
export const campLit = (g) => !isChapter(g);
/** ของที่ยืนข้างแล้วได้ทำก่อนใช้อาวุธ : ของป่า ก้อนหิน กิ่งไม้ และกองไฟที่ก่อเอง */
const GATHER = Object.freeze(['find', STONE_KIND, THROW_KIND, SHAFT_KIND, TINDER_KIND, BUSH_KIND, POLE_KIND, JUNK_KIND, MOW_KIND, FIRE_ACT.open, FIRE_ACT.light, GRILL_ACT.hold]);
export const isGather = (kind) => GATHER.includes(kind);
