// configLodge.js — ที่พักของ Martha ในตลาด : ค่าห้องต่อคืน (ค่าเดียวที่ทุกระบบใช้) ที่ตั้งป้าย และข้อความ
import { tuned } from '../tune.js';

export const CH1_LODGE = tuned('CH1_LODGE', { price: 12 });
/** ป้ายหน้าเรือนของ Martha (พิกัดเมือง) · r = วงแตะ · w d = ขนาดกันชน */
export const LODGE_SPOT = Object.freeze({ X: 51.7, Z: 21.5, r: 0.45, w: 0.74, d: 0.08 });
export const LODGE_TEXT = Object.freeze({
  label: 'ดูป้ายที่พัก', sign: 'ที่พัก', coins: 'เหรียญ',
  room: 'เรือนของ Martha มีห้องว่าง ค่าพัก', short: 'ยังขาดอีก', enough: 'เหรียญที่มีพอค่าห้องแล้ว',
  stay: 'เข้าพัก', from: (time) => `เข้าพักได้ตั้งแต่ ${time}`, lack: (n) => `เหรียญยังไม่พอ ขาดอีก ${n} เหรียญ`, cost: (have) => `เหรียญ ${have}/${CH1_LODGE.price}`,
});
