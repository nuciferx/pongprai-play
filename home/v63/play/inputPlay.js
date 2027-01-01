// inputPlay.js — เมาส์บนฉาก : ซ้าย = ใช้ของในมืออย่างเดียว (กดปุ๊บตีปั๊บ หรือกดค้างเพื่อเล็ง) · ขวาค้าง = วงล้อ · กดล้อค้างแล้วลาก = หมุนกล้อง (view.js) · มือถืออยู่ใน touchPlay.js
import { MOUSE } from './configPlay.js';

/** ซ้ายค้างตอนถือของที่ปาได้ : เกิน aimAfter = เล็ง · เร็วกว่านั้น = คลิก */
function aimGrab(m, e, click) {
  let at = [e.clientX, e.clientY], aiming = false, dead = false;
  const timer = setTimeout(() => { aiming = !dead && !!m.live.aimBegin(...at); }, MOUSE.aimAfter);
  const stop = (ok) => { clearTimeout(timer); dead = true; if (aiming) { aiming = false; m.live.aimEnd(ok); return true; } return false; };
  return {
    move(ev) {
      at = [ev.clientX, ev.clientY];
      if (ev.buttons & 2) stop(false); else if (aiming && !m.live.aimMove(...at)) stop(false);
    },
    up(ok) { const was = dead; if (!stop(ok) && ok && !was) click(...at); },
  };
}
const DONE = Object.freeze({ move() {}, up() {} });
/** ให้ view.js : คืนตัวรับการลากของเมาส์ | null = ใช้ทางเดิม (แตะเดิน หมุนกล้อง) */
export function createGrab(m, ui) {
  return (e, click) => {
    if (e.pointerType !== 'mouse' || m.shut() || m.place?.active() || m.grill?.active()) return null;
    if (m.guns?.held() && (e.button === MOUSE.right || e.button === MOUSE.left)) return m.guns.mouse(e);   // ปืน ธนู หน้าไม้ใช้เมาส์ทั้งสองปุ่ม วงล้ออยู่ที่ Q
    if (e.button === MOUSE.right) { ui.wheel.begin(e.clientX, e.clientY); return { move: (ev) => ui.wheel.move(ev.clientX, ev.clientY), up: (ok) => ui.wheel.end(ok) }; }
    if (e.button !== MOUSE.left || ui.working()) return null;
    if (m.fight?.hot()) { ui.hand.strike(); return DONE; }   // ตีตั้งแต่ตอนกด : ขยับเมาส์ไปด้วยก็ไม่กลายเป็นหมุนกล้อง
    if (m.hero.busy || !ui.hand.held()) return null;
    if (ui.hand.throwable()) return aimGrab(m, e, click);
    ui.hand.strike(); return DONE;
  };
}
