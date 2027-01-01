// configCraft.js — ทำของในบทที่ 1 : สูตร ที่หาวัตถุดิบ ข้อความ · กติกาอยู่ใน craftRules.js
import { tuned } from '../tune.js';
import { TWIG } from './configBush.js';
import { CAMPFIRE } from './configBody.js';
import { MEND_GROUP, MEND_TEXT } from './configMend.js';
import { MACHETE } from './configMow.js';
import { GRASS_BED } from './configSleep.js';
import { POLE, SPEAR_ID } from './configPole.js';
import { TORCH } from './configTorch.js';

export const KNIFE = 'knife';
/** สูตรทั้งหมด เรียงตามที่ขึ้นในหน้าทำของ · เพิ่มสูตร = เพิ่มหนึ่งแถว (คีย์ = id ใน g.known) :
 *  key  = วัตถุดิบหลัก เคยมีสักชิ้นแล้วสูตรจึงโผล่
 *  use  = ของที่หมด { ของ: จำนวน } · ใช้แทนกันได้คั่นด้วย | เช่น 'cloth|rope' (ใช้ตัวแรกที่มีพอ)
 *  need = ของที่ต้องมีแต่ไม่หมด { bag?: { ของ: จำนวน }, tools?: [คีย์ใน g.tools] } · ห้ามซ้ำกับของใน use
 *  out  = { tool: คีย์ใน g.tools } | { item, n } | { place: ชนิดของที่วาง } (ไม่เล่นท่าที่นี่ : ส่งเหตุการณ์ place ให้ตัววางทำต่อ)
 *  group why = หมวดใน CRAFT_GROUPS และประโยคบอกว่าทำไปทำไม · many = ทำรวดเดียวได้กี่ชิ้น (ไม่ใส่ = ทีละชิ้น)
 *  anim ms = ท่าและเวลาจริง · min = นาทีในเกมที่เดินเพิ่มเมื่อท่าจบ (ระหว่างเล่นท่าเวลาเดินอยู่แล้ว) · icon = รหัสรูปของ itemArt · done = คำพูดตอนเสร็จ (ไม่ใส่ก็ได้) */
export const RECIPES = tuned('CRAFT', {
  knife: { name: 'มีดหยาบ', group: 'tool', why: 'ชำแหละสัตว์ และใช้ทำของที่ยากขึ้น', key: ['scrap'], use: { scrap: 1, 'cloth|rope': 1 }, need: { bag: { stone: 1 } }, out: { tool: KNIFE }, anim: 'craft', ms: 4200, min: 20, icon: 'knife', done: 'ได้มีดเล่มแรกแล้ว เหน็บไว้ที่เข็มขัด' },
  [MACHETE]: { name: 'มีดยาว', group: 'tool', why: 'ฟันหญ้าสูงได้ทีละหลายกำ', key: ['blade'], use: { blade: 1, wood: 1, 'cloth|rope': 1 }, need: { bag: { stone: 1 }, tools: [KNIFE] }, out: { tool: MACHETE }, anim: 'craft', ms: 5200, min: 35, icon: 'machete', done: 'ได้มีดยาวแล้ว ถือไว้ในทุ่งแล้วฟันหญ้าสูงได้เลย' },
  [SPEAR_ID]: { name: 'หอก', group: 'tool', why: 'แทงหรือปาล่าสัตว์ใหญ่ได้จากระยะที่มีดไม่ถึง', key: [POLE], use: { [POLE]: 1, scrap: 1, rope: 1 }, need: { bag: { stone: 1 }, tools: [KNIFE] }, out: { tool: SPEAR_ID }, anim: 'craft', ms: 5600, min: 40, icon: 'spear', done: 'ได้หอกแล้ว ถือไว้ในทุ่ง กดแทงเมื่อเข้าใกล้ หรือเล็งแล้วปา' },
  rope: { name: 'เชือก', group: 'part', why: 'ใช้มัดแทนผ้าเก่าได้', many: 5, key: ['fiber'], use: { fiber: 3 }, out: { item: 'rope', n: 1 }, anim: 'craft', ms: 2800, min: 5, icon: 'rope' },
  wood: { name: 'มัดฟืน', group: 'part', why: 'รวมไม้ท่อนเล็กเป็นไม้หนึ่งมัด ใช้ก่อไฟได้', many: 5, key: [TWIG], use: { [TWIG]: 3 }, out: { item: 'wood', n: 1 }, anim: 'craft', ms: 1800, min: 3, icon: 'wood' },
  campfire: { name: 'กองไฟ', group: 'camp', why: 'ให้ความอุ่นและใช้ย่างของกิน จุดด้วยไม้ขีด', key: ['wood'], use: { wood: 2, fiber: 1, stone: 2 }, out: { place: CAMPFIRE }, anim: 'gather', ms: 2200, min: 10, icon: 'campfire' },
  [TORCH]: { name: 'คบเพลิง', group: 'camp', why: 'ถือส่องทางตอนกลางคืน จุดด้วยไม้ขีดหรือต่อจากกองไฟ', many: 3, key: ['resin'], use: { [`${TWIG}|wood`]: 1, 'cloth|fiber': 1, resin: 1 }, out: { item: TORCH, n: 1 }, anim: 'craft', ms: 3200, min: 10, icon: 'torch' },
  [GRASS_BED]: { name: 'ที่นอนหญ้า', group: 'camp', why: 'นอนนอกเมืองได้สบายกว่านอนพื้น', key: ['fiber'], use: { fiber: 4 }, out: { place: GRASS_BED }, anim: 'gather', ms: 2400, min: 15, icon: 'grass_bed' },
});
/** หาวัตถุดิบได้ที่ไหน (ขึ้นหลังของที่ขาด) */
export const FIND_AT = Object.freeze({
  scrap: 'กองขยะในลานหน้าประตู', cloth: 'กองขยะในลานหน้าประตู', rope: 'ฟั่นจากหญ้าแห้ง',
  blade: 'ซากรถเก่าในทุ่งรอยเท้า', resin: 'ใช้มีดขูดจากต้นสนในทุ่งและในลาน',
  stone: 'ริมถนนในลานหน้าประตู', fiber: 'หญ้าแห้งริมทางในลานและในทุ่ง', wood: 'กิ่งไม้ริมทางในลานและในทุ่ง', [POLE]: 'ใช้มีดตัดไม้หนุ่มลำตรงในทุ่งและในลาน', [TWIG]: 'หักหรือตัดจากพุ่มไม้ในทุ่ง',
});
/** เครื่องมือที่สูตรถามถึงใน need.tools */
export const TOOL_NAME = Object.freeze({ [KNIFE]: 'มีด', [MACHETE]: 'มีดยาว' });

/** หมวดในหน้าทำของ เรียงตามที่ขึ้น */
export const CRAFT_GROUPS = Object.freeze({ tool: 'เครื่องมือ', camp: 'ค่ายพัก', part: 'วัตถุดิบ', food: 'อาหาร', [MEND_GROUP]: MEND_TEXT.group });

export const CRAFT_PANEL = 'craft', CRAFT_MAKE = 'craftMake', CRAFT_PIN = 'craftPin';
export const CRAFT_EVENT = Object.freeze({ known: 'known', tool: 'tool', place: 'place' });
export const CRAFT_TEXT = Object.freeze({
  title: 'ทำของ', or: ' หรือ ', keep: 'ใช้แล้วไม่หมด', none: 'ยังไม่มีอะไรให้ทำ', noneSub: 'เจอวัตถุดิบใหม่แล้ว สูตรจะขึ้นที่นี่เอง',
  time: (min) => `ใช้เวลาราว ${min} นาที`, tool: (name) => `ต้องมี${name}`, short: 'ของยังไม่ครบ', lack: (name, what) => `ทำ${name}ยังขาด ${what}`, via: (from) => `ทำให้ในตัวจาก${from}`, stop: 'หยุดมือแล้ว ของยังอยู่ครบ', ride: 'ลงจากหลังม้าก่อนถึงจะทำของได้',
});
/** ข้อความในหน้าทำของแบบสมุด (craftBook.js craftBookView.js) */
export const BOOK_TEXT = Object.freeze({
  tag: Object.freeze({ tool: 'พกติดตัว', item: 'เก็บเข้ากระเป๋า', place: 'ทำแล้วเลือกที่วาง' }),
  use: 'ใช้แล้วหมดไป', useHint: 'มี / ใช้', keep: 'ต้องมีไว้', keepHint: 'ใช้แล้วไม่หมด', or: 'หรือ', fresh: 'ใหม่',
  lack: (name, n, where) => `ขาด${name} ${n}${where ? ` · ${where}` : ''}`, via: (name, n, from) => `ทำ${name} ${n} ให้ในตัว ใช้${from}`,
  ready: (n, all) => `ทำได้ ${n} จาก ${all}`, all: (n) => `ดูทั้งหมด ${n}`, count: (n) => `${n} อย่าง`, own: (n) => `มีอยู่ ${n}`, less: 'ลดจำนวน', more: 'เพิ่มจำนวน',
  minutes: (min) => `ราว ${min} นาทีในเกม`, make: (name, n) => `ทำ${name}${n > 1 ? ` ${n} ชิ้น` : ''}`, chain: (mid, name) => `ทำ${mid}แล้วทำ${name}ต่อเลย`, place: 'เลือกที่วาง',
  pin: 'จดไว้ว่าต้องหาอะไร', unpin: 'เลิกจดไว้', pinned: (name) => `จะทำ${name}`, pinReady: (name) => `ของทำ${name}ครบแล้ว`, short: 'ยังทำไม่ได้',
  by: (name, n) => `${name} ใช้ทำได้ ${n} อย่าง`, byHint: (name) => `ดูว่า${name}ใช้ทำอะไรได้บ้าง`,
});
