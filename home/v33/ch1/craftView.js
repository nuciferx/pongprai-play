// craftView.js — ปุ่ม "ทำของ" การหยุดมือกลางท่า และมีดบนตัว · ไม่แก้สถานะเกม
import { bagRows } from './butcherRules.js';
import { CRAFT_EVENT, CRAFT_PANEL } from './configCraft.js';
import { KNIFE_VIEW } from './configKnife.js';
import { canMake, recipesOf } from './craftRules.js';
import { createKnife } from './knifeView.js';

const STEER = 0.2;   // ดันคันบังคับเกินนี้ = ตั้งใจเดิน
const LOOK = 0.5;    // ตรวจของที่ทำได้ทุกกี่วินาที

/** m.craft = { toggle(), stop() } ให้ปุ่มบนจอและคีย์บอร์ดเรียก · m.knife = มีดบนตัว (knifeView.js) */
export function createCraftView(m) {
  const { hud, hero, v } = m, knife = m.knife = createKnife(m);
  let wait = 0, steady = false, seen = [];   // steady = ปล่อยมือจากการเดินแล้วตั้งแต่เริ่มงานนี้ · seen = สูตรที่ทำได้ตอนเปิดดูครั้งล่าสุด
  const ready = () => [...recipesOf(m.g).filter((r) => canMake(m.g, r)), ...bagRows(m.g).filter((r) => r.ok)].map((r) => r.id);
  /** จุดบนปุ่ม : มีของที่ทำได้แล้วแต่ยังไม่ได้เปิดดู */
  function remind(dt) {
    if ((wait -= dt) > 0) return;
    wait = LOOK; const now = ready();
    seen = seen.filter((id) => now.includes(id)); hud.craft(now.some((id) => !seen.includes(id)));
  }
  /** หยุดมือก่อนท่าจบ (งานที่มี offer.halt = ข้อความตอนหยุด) : ยังไม่ถึง acts จึงไม่เสียของและไม่เสียเวลา → true = มีงานให้หยุด */
  function stopWork() {
    const b = hero.busy;
    if (!b?.offer.halt) return false;
    if (!b.hit) { hero.cancel(); hud.say(b.offer.halt); }
    return true;
  }
  m.craft = {
    toggle() {
      if (m.leaving || stopWork() || hero.busy) return;
      if (hud.picking(CRAFT_PANEL)) return hud.closePick();
      seen = ready(); hud.craft(false); m.panels[CRAFT_PANEL]();
    },
    stop() { if (!stopWork()) hud.closePick(); },
  };
  hud.craft(false);
  const walking = () => { const d = m.ctl.steer(); return Math.hypot(d.x, d.z) > STEER; };
  /** เดินต่อมาตอนกดเริ่มไม่นับ : ต้องปล่อยแล้วดันใหม่จึงเป็นการหยุดมือ */
  function watchSteps() {
    if (!hero.busy) { steady = false; return; }
    if (!walking()) steady = true; else if (steady) stopWork();
  }
  function celebrate() {
    const { x, z } = hero.at;
    v.burst({ x, y: m.foot(x, z) + KNIFE_VIEW.sparkY, z }, KNIFE_VIEW.spark, KNIFE_VIEW.sparks);
  }
  return {
    update(dt) { watchSteps(); knife.update(); remind(dt); },
    event(e) { if (e.type === CRAFT_EVENT.tool) celebrate(); },
    /** แตะพื้นเพื่อเดิน = หยุดมือด้วย แล้วปล่อยให้การแตะทำงานต่อ · งานที่ทำกับของตรงหน้า (offer.at) รับการแตะไว้ ไม่งั้นแตะโดนของชิ้นเดิมแล้วเริ่มใหม่ทันที */
    tap() { const here = !!hero.busy?.offer.at; return stopWork() && here; },
  };
}
