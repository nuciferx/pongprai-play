// keyInput.js — ต่อคีย์บอร์ดของบทที่ 1 เข้ากับหน้าจอเล่น (play/playUi.js) งานวาง และการ์ด · ไม่แก้สถานะเกม
import { DO, HAND_KEYS, IN_FIGHT, LET, PUSH } from './configKeys.js';
import { keyAction } from './keyRules.js';

/** Space ค้าง = วงเลือกกลางจอ · กำลังสู้หรือวางของอยู่ไม่เปิด */
function ringKey(m) {
  const { wheel } = m.ui;
  addEventListener('keyup', (e) => { if (e.code === PUSH.space) wheel.release(); });
  return () => { if (!m.fight?.hot() && !m.place?.active()) wheel.press(); };
}
/** m = เวทีของ siteMain.js (มี m.ui แล้ว) · alt() = ปุ่มรองของสิ่งที่อยู่ตรงหน้า → { shut() = เมนูเปิด จอมืด หรือกำลังเดินทาง, key(e) → true = จัดการแล้ว ห้ามทำต่อ } */
export function createKeys(m, alt) {
  const { hud, ui } = m, ring = ringKey(m);
  /** Esc : ปิดวงล้อ → เลิกวาง → หยุดมือ → การ์ดพัก */
  function stop() {
    if (ui.wheel.open()) ui.wheel.close(); else if (m.place?.cancel()) return; else if (m.hero.busy) m.craft?.stop(); else ui.settings();
  }
  const run = {
    [DO.bag]: ui.openBag, [DO.map]: ui.openMap, [DO.torch]: ui.torch, [DO.wheel]: ring, [DO.craft]: () => m.craft?.toggle(), [DO.close]: () => hud.closeCard(), [DO.stop]: stop, [DO.wound]: () => m.wound?.treat(),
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
