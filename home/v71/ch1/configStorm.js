// configStorm.js — พายุหิมะ : วันไหน นานแค่ไหน หนาวแค่ไหน · กติกาอยู่ใน stormRules.js · ภาพและเสียงอยู่ใน mood/configMood.js (STORM_LOOK)
import { tuned } from '../tune.js';

/** แผนที่ที่มีพายุหิมะ */
export const STORM_MAPS = Object.freeze(['hunting']);
/** หน้าแล้ง (g.dry) : พายุฝุ่นทุกแผนที่ มาถี่กว่า ไม่หนาว · ระยะเวลาใช้ชุดเดียวกับ STORM */
export const DUST = tuned('DUST', { first: 1, every: 1 });
export const DUST_MAPS = Object.freeze(['valley', 'market', 'gate', 'hunting', 'wild']);
/** เวลาเป็นนาทีเกม (1 นาทีจริง ≈ 32 นาทีเกม) : ก่อตัว warn → โถมเข้ามา rise → เต็มแรง hold → ซา fade */
export const STORM = tuned('STORM', {
  first: 2, every: 3, at: [660, 960],        // ลูกแรกวันที่ first แล้วทุก every วัน · เริ่มก่อตัวในช่วงเวลา at
  warn: 30, rise: 12, hold: 95, fade: 35,
  hours: 3.5,                                // อยู่กลางพายุไม่มีไฟ อุ่นเต็มหมดในกี่ชั่วโมงเกม (กลางคืนปกติ = BODY.hours.cold)
  settle: 720,                               // หิมะที่ตกใหม่ค่อย ๆ ยุบกลับเท่าเดิมในกี่นาทีเกม
});
/** ลิงก์ทดสอบ ?storm=1 : พายุก่อตัวไปแล้วเหลืออีก lead นาทีเกมจะโถม (≈ 20 วินาทีจริง) */
export const STORM_TEST = Object.freeze({ param: 'storm', lead: 11 });
