// configThrow.js — ปาหิน : ความกระจายของจุดตก ระยะ ข้อความ และภาพ · กติกาอยู่ใน throwRules.js · การง้างและช่วยเล็งใช้ค่าเดียวกับหอก (configAim.js SPEAR)
import { tuned } from '../tune.js';

/** รหัสใน WEAPONS = รหัสของในกระเป๋า · THROW_KIND = หินที่ปาไปแล้วตกอยู่บนพื้น */
export const THROW_ID = 'stone', THROW_KIND = 'throwPick';
/** ล้มได้เฉพาะชนิดนี้ ตัวอื่นตกใจหนี */
export const THROW_PREY = 'rabbit';
/**
 * หินตกที่ใดก็ได้ในวงรัศมี "กระจาย" รอบจุดเล็ง (โอกาสเท่ากันทั้งวง) · hit = ห่างตัวกระต่ายไม่เกินนี้คือโดน
 * วงโตตาม : ระยะที่เกิน near (หน่วยละ far) · ง้างไม่สุด (hasty) · เดินอยู่ (walk) · เป้าวิ่งเต็มฝีเท้า pace (run) · โตไม่เกิน most
 */
export const THROW = tuned('CH1_THROW', { range: 6, hit: 0.3, spread: 0.44, near: 3.6, far: 0.27, hasty: 0.8, walk: 0.35, run: 0.65, pace: 3.2, most: 0.85 });
/** เก็บได้อย่างใดอย่างหนึ่งในทุ่ง = ผ่านเป้าหมายหาของกิน (จำที่ g.sites.hunting.fed) */
export const FOOD_IDS = Object.freeze(['rabbit', 'meat', 'mushroom', 'herb']);
/** under = หินที่ตกห่างซากไม่เกินนี้ยังไม่ขึ้นปุ่ม จนกว่าซากจะถูกเก็บ */
export const THROW_WORK = Object.freeze({ anim: 'gather', ms: 450, r: 0.15, under: 0.6 });

export const THROW_TEXT = Object.freeze({
  act: 'ปาหิน', release: 'ปล่อยเพื่อปา', pick: 'เก็บหินคืน',
  mouse: 'คลิกขวาค้างเพื่อเล็ง ยืนนิ่งให้วงเล็กลง แล้วปล่อยเพื่อปาหิน',
  touch: 'กดปุ่มปาหินค้างให้วงเล็กลง ลากเพื่อเล็ง แล้วปล่อย',
  near: 'กระต่ายก้มกินค่อยย่องเข้าไป ยิ่งใกล้ยิ่งแม่น',
  steady: 'ยืนนิ่งให้วงเล็กลง แล้วปล่อย',
  carcass: 'กดเก็บกระต่าย หิ้วกลับได้ทั้งตัว', cut: 'มีมีดแล้ว ชำแหละเอาเนื้อตรงนี้หรือหิ้วทั้งตัวก็ได้',
});
/** tellAfter = เปิดทุ่งแล้วกี่วินาทีจึงบอกวิธีปา (ให้คำทักของทุ่งขึ้นก่อน) */
export const THROW_VIEW = Object.freeze({
  color: '#8D979C', size: 0.02, ground: 0.034, hold: Object.freeze([0.012, 0, -0.006]), spin: 14,
  spark: 0xffe9b0, sparkSize: 0.028, sparkUp: 0.34, sparkRange: 9,
  trail: Object.freeze({ n: 14, size: 0.02, color: 0xfff4cb, fade: 0.55 }),
  puff: Object.freeze({ hit: 12, miss: 6 }), tellAfter: 6,
});
