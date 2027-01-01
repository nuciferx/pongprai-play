// inputPlay.js — เมาส์บนฉาก : คลิกซ้ายใช้ของในมือหรือกดค้างเพื่อเล็ง · ขวาค้าง = วงล้อ · มือถืออยู่ใน touchPlay.js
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
/** ให้ view.js : คืนตัวรับการลากของเมาส์ | null = ใช้ทางเดิม (แตะเดิน หมุนกล้อง) */
export function createGrab(m, ui) {
  return (e, click) => {
    if (e.pointerType !== 'mouse' || m.shut() || m.place?.active() || m.grill?.active()) return null;
    if (m.guns?.held() && (e.button === MOUSE.right || e.button === MOUSE.left)) return m.guns.mouse(e);   // ปืน ธนู หน้าไม้ใช้เมาส์ทั้งสองปุ่ม วงล้ออยู่ที่ Q
    if (e.button === MOUSE.right) { ui.wheel.begin(e.clientX, e.clientY); return { move: (ev) => ui.wheel.move(ev.clientX, ev.clientY), up: (ok) => ui.wheel.end(ok) }; }
    return e.button === MOUSE.left && ui.hand.throwable() && !m.hero.busy ? aimGrab(m, e, click) : null;
  };
}
