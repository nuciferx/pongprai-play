// configKeys.js — คีย์บอร์ดของบทที่ 1 : คีย์ไหนทำอะไร และป้ายวิธีเล่นมุมซ้ายล่างบนคอม · อ้าง event.code ทั้งหมด จึงใช้ได้แม้แป้นอยู่ภาษาไทย
// เดิน วิ่ง ทำ ปุ่มรอง อยู่ใน view.js · เลขเลือกของในมือ = ลำดับช่อง (HAND_HUD.key ใน configHud.js · handOrder ใน huntRules.js) · กติกาว่ากดได้เมื่อไรอยู่ใน keyRules.js
import { CRAFT_PANEL } from './configCraft.js';
import { SLEEP_PANEL, SLEEP_VIEW } from './configSleep.js';

export const ESC = 'Escape';
/** สิ่งที่คีย์สั่ง */
export const DO = Object.freeze({ bag: 'bag', craft: 'craft', eat: 'eat', rest: 'rest', turn: 'turn', close: 'close', stop: 'stop' });
/** ผลที่ไม่ใช่คำสั่ง : free = ให้ทางเดิมของ view.js ทำต่อ · mute = เกมกลืนไว้ ไม่เกิดอะไร · browser = ปล่อยให้เบราว์เซอร์ เกมไม่ยุ่ง */
export const LET = Object.freeze({ free: 'free', mute: 'mute', browser: 'browser' });
export const KEYS = Object.freeze({ Tab: DO.bag, KeyC: DO.craft, KeyF: DO.eat, [SLEEP_VIEW.key]: DO.rest, KeyR: DO.turn });
/** ชนิดของการ์ดที่คีย์เดียวกับตอนเปิดกดซ้ำแล้วปิด */
export const BAG_CARD = 'bag', EAT_CARD = 'eat';
export const CARD_OF = Object.freeze({ [DO.bag]: BAG_CARD, [DO.craft]: CRAFT_PANEL, [DO.eat]: EAT_CARD, [DO.rest]: SLEEP_PANEL });
/** คีย์กดปุ่มบนหน้าเว็บของเบราว์เซอร์ (ปล่อยให้ทำงานเฉพาะปุ่มในการ์ดที่เปิดอยู่) */
export const PUSH = Object.freeze({ space: 'Space', enter: Object.freeze(['Enter', 'NumpadEnter']) });
/** คีย์ของเกมที่ view.js ดูแล ต้องกลืนไว้ตอนเมนูเปิด */
export const OLD_KEYS = Object.freeze([PUSH.space, 'KeyE', 'KeyQ']);

export const LEGEND = Object.freeze({ id: 'legend', rows: Object.freeze([['WASD', 'เดิน'], ['ลากเมาส์', 'หมุนกล้อง'], ['ล้อเมาส์', 'ซูม']].map(Object.freeze)) });
