// parts.js — รายการระบบของบทที่ 1 · เพิ่มระบบใหม่ = ไฟล์ใหม่ + หนึ่งบรรทัดใน PARTS (ไม่ต้องแก้ siteMain.js หรือบอท)
// แต่ละตัวเป็นฟังก์ชัน (g, S) → ชิ้นส่วน | null (null = ไม่ใช้บนแผนที่นี้ · ดูจาก S.id) · ทุกช่องของชิ้นส่วนไม่ใส่ก็ได้ :
//   { id,
//     things: () => [{ kind, i, x, z, r }]            ของที่แตะได้ อ่านสดทุกเฟรม
//     offers: { [kind](g, i) → { label, anim, tool, ms, min?, stop?, hint? } | null }
//     acts:   { [kind](g, S, offer) → events }        เกิดเมื่อท่าจบ · offer.stop ตอบให้แล้ว · offer.min เดินเวลาให้แล้ว
//     step(g, S, at, dt, ctx) → events, goal(g, S, at) → จุดที่ลูกศรชี้ | null
//     panels: ({ g, hud, play, start }) => ({ [ชื่อ]() })   เปิดด้วยเหตุการณ์ { type: 'panel', panel: ชื่อ } · start(offer) = เริ่มงานจากการ์ด ผ่านทางเดียวกับปุ่ม (ท่า offer.min acts)
//     งานใน offer : ring: true = ขึ้นวงเวลาข้างตัว (ms ≥ 3000 ขึ้นเอง · ringRules.js) · halt: 'ข้อความ' = เดิน/แตะพื้น/Esc หยุดมือได้ก่อนเกิดผล · once: true = กดปุ่มค้างไม่เริ่มเอง
//     block(p, from, radius)                          สิ่งกีดขวาง : ดัน p (ตัวเราวงรัศมี radius) ออก แก้ p ตรง ๆ · อ่านสดทุกครั้งที่ขยับ
//     view: (m) => ภาพ | Promise<ภาพ> }               m = เวทีของ siteMain.js { v, art, hero, hud, S, g, sound, foot, play(events, at), press(offer) }
//   ภาพ = { update?(dt, t, dark), event?(e), tap?(x, y) → true = รับการแตะนี้ไว้แล้ว }
// กติกากับไฟล์ชิ้นส่วนห้าม import three : ภาพโหลดเมื่อใช้ → view: (m) => import('./xView.js').then((x) => x.createXView(m))
import { bushPart } from './bushPart.js';
import { polePart } from './polePart.js';
import { butcherPart } from './butcherPart.js';
import { carryPart } from './carryPart.js';
import { craftPart } from './craftPart.js';
import { equipPart } from './equipPart.js';
import { firePart } from './firePart.js';
import { gearPart } from './gearPart.js';
import { goalPart } from './goalPart.js';
import { junkPart } from './junkPart.js';
import { isChapter } from './mode.js';
import { mowPart } from './mowPart.js';
import { placePart } from './placePart.js';
import { ringPart } from './ringPart.js';
import { roadPart } from './roadPart.js';
import { sleepPart } from './sleepPart.js';
import { shopPart } from './shopPart.js';
import { stonePart } from './stonePart.js';
import { lodgePart } from './lodgePart.js';
import { throwPart } from './throwPart.js';
import { gunPart } from '../guns/gunPart.js';
import { resinPart } from './resinPart.js';
import { woundPart } from './woundPart.js';
import { foePart } from './foePart.js';
import { tinderPart } from './tinderPart.js';
import { torchPart } from './torchPart.js';
import { soundPart } from '../sounds/soundPart.js';

const PARTS = Object.freeze([
  goalPart,
  roadPart,
  gearPart,
  craftPart,
  stonePart,
  shopPart,
  lodgePart,
  junkPart,
  mowPart,
  bushPart,
  polePart,
  throwPart,
  gunPart,
  carryPart,
  butcherPart,
  ringPart,
  tinderPart,
  placePart,
  firePart,
  sleepPart,
  equipPart,
  resinPart,
  torchPart,
  woundPart,
  foePart,
  soundPart,
]);
/** ชิ้นส่วนที่ใช้บนแผนที่ S · ไม่ใช่บทที่ 1 = [] */
export const chapterParts = (g, S) => (isChapter(g) ? PARTS.map((make) => make(g, S)).filter(Boolean) : []);
