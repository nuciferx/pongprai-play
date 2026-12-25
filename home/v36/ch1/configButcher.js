// configButcher.js — ชำแหละสัตว์ : วิธีชำแหละของสัตว์แต่ละชนิด เวลา ของที่ได้ และข้อความ · กติกาอยู่ใน butcherRules.js
import { tuned } from '../tune.js';
import { CARRY_ITEM } from './configCarry.js';
import { THROW_PREY } from './configThrow.js';

/** วิธีชำแหละ (หนึ่งแถว = หนึ่งวิธี · เพิ่มสัตว์ใหม่ = เพิ่มแถว) :
 *  prey = ชนิดสัตว์ใน ANIMALS · หลายแถวชนิดเดียวกันได้ : แถวแรกเป็นปุ่มหลักที่ซาก แถวที่สองเป็นปุ่มรอง (เช่น แล่เร็ว / แล่ทั้งตัว)
 *  from = ของในกระเป๋าที่เป็นสัตว์ทั้งตัว : มีช่องนี้ = ชำแหละตัวที่หิ้วมาจากหน้าทำของได้ และที่ซากมีทางเลือกหิ้วทั้งตัว
 *  out  = ของที่ได้ { ของ: จำนวน } แทนของทั้งหมดในซาก
 *  anim ms = ท่าและเวลาจริง · min = นาทีในเกมที่เดินเพิ่มตอนจบ (ระหว่างท่าเวลาเดินเองอยู่แล้ว 6 วินาที ≈ 8 นาที)
 *  label = ปุ่มที่ซาก · name icon = แถวในหน้าทำของ · done = คำพูดตอนเสร็จ */
export const BUTCHER = tuned('CH1_BUTCHER', {
  rabbit: { prey: THROW_PREY, from: CARRY_ITEM, label: 'ชำแหละ', name: 'ชำแหละกระต่าย', out: { meat: 2 }, anim: 'transplant', ms: 6000, min: 12, icon: 'meat', done: 'ได้เนื้อกระต่ายสองชิ้น' },
});
/** kind ของงาน : field = ซากบนพื้น (huntingRules.js) · bag = ตัวที่หิ้วอยู่ (butcherPart.js) */
export const BUTCHER_ACT = Object.freeze({ field: 'butcherField', bag: 'butcherBag' });
export const BUTCHER_TEXT = Object.freeze({
  whole: 'หิ้วทั้งตัว', needKnife: 'มีมีดแล้วชำแหละเอาเนื้อได้', gone: 'ซากไม่อยู่ตรงนี้แล้ว', none: 'ไม่มีสัตว์ให้ชำแหละแล้ว',
  stop: 'หยุดมือแล้ว กระต่ายยังอยู่', town: 'ในเมืองคนพลุกพล่าน ออกไปนอกประตูก่อนค่อยชำแหละ',
  tip: 'ชำแหละตรงนี้เลย หรือหิ้วทั้งตัวไปขายก็ได้', gets: (list) => `ได้ ${list}`,
});
/** ภาพ : cutEvery = เสียงมีดทุกกี่วินาที · lay = ตัวที่หิ้วมาวางบนพื้นหน้าตัวเรา (ระยะ ยกจากพื้น) */
export const BUTCHER_VIEW = Object.freeze({ sound: 'cut', cutFrom: 0.7, cutEvery: 1.35, lay: Object.freeze({ front: 0.3, up: 0.05 }) });
