// keyInput.js — ต่อคีย์บอร์ดของบทที่ 1 เข้ากับหน้าจอเล่น (play/playUi.js) งานวาง และการ์ด · ไม่แก้สถานะเกม
import { DO, HAND_KEYS, IN_FIGHT, LET } from './configKeys.js';
import { keyAction } from './keyRules.js';

/** Q ค้าง = วงล้อ : ใช้ตำแหน่งเมาส์ล่าสุดเลือกช่อง */
function wheelKey(wheel) {
  let mouse = [innerWidth / 2, innerHeight / 2], on = false;
  addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; mouse = [e.clientX, e.clientY]; if (on) wheel.move(...mouse); });
  addEventListener('keyup', (e) => { if (on && e.code === 'KeyQ') { on = false; wheel.end(true); } });
  return () => { on = wheel.begin(...mouse); };
}
/** m = เวทีของ siteMain.js (มี m.ui แล้ว) · alt() = ปุ่มรองของสิ่งที่อยู่ตรงหน้า → { shut() = เมนูเปิด จอมืด หรือกำลังเดินทาง, key(e) → true = จัดการแล้ว ห้ามทำต่อ } */
export function createKeys(m, alt) {
  const { hud, ui } = m, wheel = wheelKey(ui.wheel);
  /** Esc : ปิดวงล้อ → เลิกวาง → หยุดมือ → การ์ดพัก */
  function stop() {
    if (ui.wheel.held()) ui.wheel.end(false); else if (m.place?.cancel()) return; else if (m.hero.busy) m.craft?.stop(); else ui.settings();
  }
  const run = {
    [DO.bag]: ui.openBag, [DO.map]: ui.openMap, [DO.torch]: ui.torch, [DO.wheel]: wheel, [DO.close]: () => hud.closeCard(), [DO.stop]: stop, [DO.wound]: () => m.wound?.treat(),
    [DO.strike]: () => m.fight?.strike(), [DO.guard]: () => m.fight?.guard(), [DO.dodge]: () => m.fight?.dodge(),
    [DO.low]: () => ui.pose.crouch(), [DO.sit]: () => ui.pose.sit(), [DO.prone]: () => ui.pose.prone(),
    [DO.alt]: () => (m.place?.active() ? m.place.turn() : m.guns?.reload(!!m.offer?.alt) || alt()), [DO.near]: () => ui.zoom(-1), [DO.far]: () => ui.zoom(1),
    [DO.hand]: (e) => ui.quick.press(HAND_KEYS.indexOf(e.code)),
  };
  const state = () => ({ leaving: m.leaving, covered: hud.covered(), card: hud.card(), inCard: !!document.activeElement?.closest('.card') });
  return {
    shut: () => m.leaving || hud.covered(),
    key(e) {
      const ask = keyAction(e, state()), go = (m.fight?.hot() && IN_FIGHT[ask]) || ask;
      if (go === LET.free || (go === DO.strike && !m.fight)) return false;
      if (go !== LET.browser) e.preventDefault();
      run[go]?.(e);
      return true;
    },
  };
}
