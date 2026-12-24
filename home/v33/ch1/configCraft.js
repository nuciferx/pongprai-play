// configCraft.js — ทำของในบทที่ 1 : สูตร ที่หาวัตถุดิบ ข้อความ · กติกาอยู่ใน craftRules.js
import { tuned } from '../tune.js';
import { CAMPFIRE } from './configBody.js';
import { GRASS_BED } from './configSleep.js';

export const KNIFE = 'knife';
/** สูตรทั้งหมด เรียงตามที่ขึ้นในหน้าทำของ · เพิ่มสูตร = เพิ่มหนึ่งแถว (คีย์ = id ใน g.known) :
 *  key  = วัตถุดิบหลัก เคยมีสักชิ้นแล้วสูตรจึงโผล่
 *  use  = ของที่หมด { ของ: จำนวน } · ใช้แทนกันได้คั่นด้วย | เช่น 'cloth|rope' (ใช้ตัวแรกที่มีพอ)
 *  need = ของที่ต้องมีแต่ไม่หมด { bag?: { ของ: จำนวน }, tools?: [คีย์ใน g.tools] } · ห้ามซ้ำกับของใน use
 *  out  = { tool: คีย์ใน g.tools } | { item, n } | { place: ชนิดของที่วาง } (ไม่เล่นท่าที่นี่ : ส่งเหตุการณ์ place ให้ตัววางทำต่อ)
 *  anim ms = ท่าและเวลาจริง · min = นาทีในเกมที่เดินเพิ่มเมื่อท่าจบ (ระหว่างเล่นท่าเวลาเดินอยู่แล้ว) · icon = icons/<icon>.png · done = คำพูดตอนเสร็จ (ไม่ใส่ก็ได้) */
export const RECIPES = tuned('CRAFT', {
  knife: { name: 'มีดหยาบ', key: ['scrap'], use: { scrap: 1, 'cloth|rope': 1 }, need: { bag: { stone: 1 } }, out: { tool: KNIFE }, anim: 'craft', ms: 4200, min: 20, icon: 'knife', done: 'ได้มีดเล่มแรกแล้ว เหน็บไว้ที่เข็มขัด' },
  rope: { name: 'เชือก', key: ['fiber'], use: { fiber: 3 }, out: { item: 'rope', n: 1 }, anim: 'craft', ms: 2800, min: 5, icon: 'rope' },
  campfire: { name: 'กองไฟ', key: ['wood'], use: { wood: 2, fiber: 1, stone: 2 }, out: { place: CAMPFIRE }, anim: 'gather', ms: 2200, min: 10, icon: 'campfire' },
  [GRASS_BED]: { name: 'ที่นอนหญ้า', key: ['fiber'], use: { fiber: 4 }, out: { place: GRASS_BED }, anim: 'gather', ms: 2400, min: 15, icon: 'grass_bed' },
});
/** หาวัตถุดิบได้ที่ไหน (ขึ้นหลังของที่ขาด) */
export const FIND_AT = Object.freeze({
  scrap: 'กองขยะในลานหน้าประตู', cloth: 'กองขยะในลานหน้าประตู', rope: 'ฟั่นจากหญ้าแห้ง',
  stone: 'ริมถนนในลานหน้าประตู', fiber: 'หญ้าแห้งริมทางในลานและในทุ่ง', wood: 'กิ่งไม้ริมทางในลานและในทุ่ง',
});
/** เครื่องมือที่สูตรถามถึงใน need.tools */
export const TOOL_NAME = Object.freeze({ [KNIFE]: 'มีด' });

export const CRAFT_PANEL = 'craft', CRAFT_MAKE = 'craftMake';
export const CRAFT_EVENT = Object.freeze({ known: 'known', tool: 'tool', place: 'place' });
export const CRAFT_TEXT = Object.freeze({
  title: 'ทำของ', or: ' หรือ ', keep: 'ใช้แล้วไม่หมด', none: 'ยังไม่มีอะไรให้ทำ', noneSub: 'เจอวัตถุดิบใหม่แล้ว สูตรจะขึ้นที่นี่เอง',
  time: (min) => `ใช้เวลาราว ${min} นาที`, tool: (name) => `ต้องมี${name}`, short: 'ของยังไม่ครบ', stop: 'หยุดมือแล้ว ของยังอยู่ครบ', ride: 'ลงจากหลังม้าก่อนถึงจะทำของได้',
});
