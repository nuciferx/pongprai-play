// configFire.js — กองไฟที่ก่อเอง : เชื้อ เวลา และข้อความ · กติกาอยู่ใน fireRules.js
import { tuned } from '../tune.js';

/** นาทีในเกม : start = เชื้อที่มากับกองใหม่ · log = เติมไม้หนึ่งท่อน · max = นานสุดนับจากตอนนี้ · low = เปลวเริ่มเล็กลงเมื่อเหลือเท่านี้ · near = ระยะที่นับว่าอยู่ข้างไฟ (หน่วยเกม) */
export const FIRE = tuned('FIRE', { start: 180, log: 120, max: 720, low: 60, near: 1.6, lightMs: 1800, feedMs: 1200 });
export const FUEL = 'wood';
/** kind ของที่แตะ งาน และแผง */
export const FIRE_KIND = 'fire', FIRE_PANEL = 'fire';
export const FIRE_ACT = Object.freeze({ open: 'fireOpen', light: 'fireLight', feed: 'fireFeed' });
export const FIRE_EVENT = Object.freeze({ lit: 'fireLit', fed: 'fireFed' });
export const FIRE_TEXT = Object.freeze({
  title: 'กองไฟ', open: 'ดูกองไฟ', feed: 'เติมไฟ', light: 'จุดไฟ', until: (time) => `ไฟอยู่ถึง ${time}`, will: (time) => `ไฟจะอยู่ถึง ${time}`, now: (time) => `ตอนนี้อยู่ถึง ${time}`,
  match: 'ไม้ขีด', left: (n) => `ไม้ขีดเหลือ ${n}`, noMatch: 'ไม่มีไม้ขีด · หาได้ในกองขยะหน้าประตู หรือซื้อจากเจฟในตลาด', where: 'หาในกองขยะหน้าประตู หรือซื้อจากเจฟ', needWood: 'กองเก่าไหม้หมดแล้ว ต้องใส่ไม้ก่อนจุดใหม่',
  one: 'เติมไม้ 1 ท่อน', dawn: 'เติมให้พอถึงเช้า 06:00', full: 'เติมเต็มที่', logs: (n) => `ใช้ไม้ ${n}`, reaches: 'ไฟอยู่ถึงเช้าแล้ว', early: (h) => `ยังเร็วไป กองไฟอยู่ได้นานสุด ${h} ชั่วโมง`, topped: 'ไม้ในกองเต็มแล้ว',
  out: 'ไฟดับไปแล้ว ต้องจุดใหม่', lit: (time, n) => `ไฟติดแล้ว อยู่ถึง ${time} · ไม้ขีดเหลือ ${n}`, fed: (time) => `ไฟอยู่ถึง ${time}`,
});
/** ภาพไฟ : size = ขนาดเปลว glow light = แสง · y = เหนือพื้น · least = เปลวเหลือเท่านี้ก่อนดับ · hear = ได้ยินเสียงปะทุในระยะนี้ */
export const FIRE_VIEW = Object.freeze({ size: 0.26, glow: 0.55, light: 6.5, y: 0.06, smoke: 0.35, least: 0.42, hear: 5.5, crackle: 6 });
