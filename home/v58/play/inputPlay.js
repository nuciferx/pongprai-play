// inputPlay.js — เมาส์บนฉากและปุ่มเดียวของมือถือ : คลิกซ้ายใช้ของในมือหรือกดค้างเพื่อเล็ง · ขวาค้างหรือปุ่มค้าง = วงล้อ
import { onLost, primary } from '../inputGuard.js';
import { MOUSE, TOUCH } from './configPlay.js';

const PASS = Object.freeze(['fish', 'cook']);   // งานที่ปุ่มเป็นของงานนั้นทั้งหมด (กดค้าง ปล่อย) · ย่างที่กองไฟเข้าทางนี้เมื่อเริ่มย่างแล้ว ก่อนนั้นกดค้างยังเป็นวงล้อ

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

/** ปุ่มเดียวของมือถือ · on = { act, release } ทางเดียวกับปุ่มเดิม */
export function wirePad(m, ui, pad, on) {
  let id = null, x0 = 0, y0 = 0, mode = null;   // mode : pass = ของงาน · wait = รอดูว่าแตะ ลาก หรือค้าง · aim = กำลังเล็ง
  function down(e) {
    e.preventDefault(); if (id !== null || !primary(e) || m.shut()) return;
    id = e.pointerId; x0 = e.clientX; y0 = e.clientY; pad.setPointerCapture(id); pad.classList.add('down'); m.sound.wake();
    if (PASS.includes(m.offer?.kind) || ui.busy()) { mode = 'pass'; on.act(); return; }
    mode = 'wait'; ui.wheel.begin(x0, y0);
  }
  function move(e) {
    if (e.pointerId !== id) return;
    const dx = e.clientX - x0, dy = e.clientY - y0;
    if (mode === 'wait' && !ui.wheel.open() && ui.hand.throwable() && Math.hypot(dx, dy) > TOUCH.aim) { ui.wheel.end(false); mode = 'aim'; m.live.throwDown(); }
    if (mode === 'aim' || mode === 'pass') m.live?.drag?.(dx, dy); else ui.wheel.move(e.clientX, e.clientY);
  }
  function up(e, ok) {
    if (e && e.pointerId !== id) return;
    const was = mode; id = mode = null; pad.classList.remove('down');
    if (was === 'aim' || was === 'pass') on.release(ok);
    if (was === 'wait' && ui.wheel.end(ok) === 'tap' && ok) ui.tap();
  }
  pad.addEventListener('pointerdown', down); pad.addEventListener('pointermove', move);
  pad.addEventListener('pointerup', (e) => up(e, true));
  for (const t of ['pointercancel', 'lostpointercapture']) pad.addEventListener(t, (e) => { if (id !== null) up(e, false); });
  onLost(() => { if (id !== null) up(null, false); });
}
