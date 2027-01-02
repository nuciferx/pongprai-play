// configKeys.js — คีย์บอร์ดของบทที่ 1 : คีย์ไหนทำอะไร · อ้าง event.code ทั้งหมด จึงใช้ได้แม้แป้นอยู่ภาษาไทย
// เดิน วิ่ง ทำ (F) อยู่ใน view.js · เมาส์อยู่ใน play/inputPlay.js · รายการที่บอกผู้เล่นอยู่ใน play/configPlay.js (keys) · กติกาว่ากดได้เมื่อไรอยู่ใน keyRules.js

export const ESC = 'Escape';
/** สิ่งที่คีย์สั่ง */
export const DO = Object.freeze({ bag: 'bag', map: 'map', torch: 'torch', alt: 'alt', wheel: 'wheel', hand: 'hand', near: 'near', far: 'far', close: 'close', stop: 'stop', wound: 'wound', strike: 'strike', guard: 'guard', dodge: 'dodge', low: 'low', sit: 'sit', prone: 'prone', craft: 'craft' });
/** ผลที่ไม่ใช่คำสั่ง : free = ให้ทางเดิมของ view.js ทำต่อ · mute = เกมกลืนไว้ ไม่เกิดอะไร · browser = ปล่อยให้เบราว์เซอร์ เกมไม่ยุ่ง */
export const LET = Object.freeze({ free: 'free', mute: 'mute', browser: 'browser' });
/** ช่องลัด 1–6 (play/quickRules.js) */
export const HAND_KEYS = Object.freeze(['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6']);
export const KEYS = Object.freeze({
  Tab: DO.bag, KeyM: DO.map, KeyT: DO.torch, KeyR: DO.alt, Space: DO.wheel, KeyK: DO.craft, KeyB: DO.wound, KeyX: DO.strike, KeyC: DO.low, KeyV: DO.sit, KeyZ: DO.prone, ...Object.fromEntries(HAND_KEYS.map((k) => [k, DO.hand])),
  Equal: DO.near, NumpadAdd: DO.near, Minus: DO.far, NumpadSubtract: DO.far,
});
/** กำลังสู้กับคน : ปุ่มท่าทางกลายเป็นปุ่มสู้ */
export const IN_FIGHT = Object.freeze({ [DO.low]: DO.guard, [DO.sit]: DO.dodge });
/** กดค้างแล้วทำซ้ำได้ */
export const AGAIN = Object.freeze([DO.near, DO.far]);
/** ชนิดของการ์ดที่คีย์เดียวกับตอนเปิดกดซ้ำแล้วปิด */
export const BAG_CARD = 'bag', MAP_CARD = 'map', CRAFT_CARD = 'craft';
/** หน้าที่สลับกันด้วยคีย์ได้เลยไม่ต้องปิดก่อน */
export const PAGE_CARDS = Object.freeze([BAG_CARD, CRAFT_CARD]);
export const LOOT_KEYS = Object.freeze({ KeyF: 'take', KeyE: 'use', KeyR: 'turn', KeyG: 'put', KeyA: 'all' });   // คีย์ในหน้าเป้ (play/lootView.js)
export const CARD_OF = Object.freeze({ [DO.bag]: BAG_CARD, [DO.map]: MAP_CARD, [DO.craft]: CRAFT_CARD });
/** คีย์กดปุ่มบนหน้าเว็บของเบราว์เซอร์ (ปล่อยให้ทำงานเฉพาะปุ่มในการ์ดที่เปิดอยู่) */
export const PUSH = Object.freeze({ space: 'Space', enter: Object.freeze(['Enter', 'NumpadEnter']) });
/** คีย์ของเกมที่ view.js ดูแล ต้องกลืนไว้ตอนเมนูเปิด */
export const OLD_KEYS = Object.freeze([PUSH.space, 'KeyE', 'KeyF']);
