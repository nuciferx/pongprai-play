// craftView.js — ปุ่ม "ทำของ" การหยุดมือกลางท่า และมีดบนตัว · ไม่แก้สถานะเกม
import { bagRows } from './butcherRules.js';
import { CRAFT_EVENT, CRAFT_PANEL } from './configCraft.js';
import { KNIFE_VIEW } from './configKnife.js';
import { createCraftBook } from './craftBookView.js';
import { createCraftPin } from './craftPinView.js';
import { canMake, bookRecipes } from './craftRules.js';
import { createKnife, createMachete, createClub } from './knifeView.js';

const STEER = 0.2;   // ดันคันบังคับเกินนี้ = ตั้งใจเดิน
const LOOK = 0.5;    // ตรวจของที่ทำได้ทุกกี่วินาที

/** m.craft = { open(id), toggle(), stop() } ให้ปุ่มบนจอและคีย์บอร์ดเรียก · m.knife m.machete m.club = มีดและไม้ท่อนบนตัว (knifeView.js) */
export function createCraftView(m) {
  const { hud, hero, v } = m, blades = [m.knife = createKnife(m), m.machete = createMachete(m), m.club = createClub(m)].filter(Boolean);
  const book = createCraftBook(() => m.ui?.pages() ?? {}), pin = createCraftPin(m); hud.paint(CRAFT_PANEL, book.draw);
  let wait = 0, steady = false, seen = [];   // steady = ปล่อยมือจากการเดินแล้วตั้งแต่เริ่มงานนี้ · seen = สูตรที่ทำได้ตอนเปิดดูครั้งล่าสุด
  const ready = () => [...bookRecipes(m.g).filter((r) => canMake(m.g, r)), ...bagRows(m.g).filter((r) => r.ok)].map((r) => r.id);
  /** จุดบนปุ่ม : มีของที่ทำได้แล้วแต่ยังไม่ได้เปิดดู */
  function remind(dt) {
    if ((wait -= dt) > 0) return;
    wait = LOOK; pin(); const now = ready();
    seen = seen.filter((id) => now.includes(id)); hud.craft(now.some((id) => !seen.includes(id)));
  }
  /** หยุดมือก่อนท่าจบ (งานที่มี offer.halt = ข้อความตอนหยุด) : ยังไม่ถึง acts จึงไม่เสียของและไม่เสียเวลา → true = มีงานให้หยุด */
  function stopWork() {
    const b = hero.busy;
    if (!b?.offer.halt) return false;
    if (!b.hit) { hero.cancel(); hud.say(b.offer.halt); }
    return true;
  }
  const open = (id) => { if (id) book.focus(id); seen = ready(); hud.craft(false); m.panels[CRAFT_PANEL](); };
  m.craft = {
    /** เปิดหน้าทำของ · id = เปิดที่สูตรนี้ */
    open(id) { if (!m.leaving && !hero.busy) open(id); },
    toggle() {
      if (m.leaving || stopWork() || hero.busy) return;
      if (hud.picking(CRAFT_PANEL)) return hud.closePick();
      open();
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
    update(dt) { watchSteps(); blades.forEach((b) => b.update()); remind(dt); },
    event(e) { if (e.type === CRAFT_EVENT.tool) celebrate(); if (e.type === CRAFT_EVENT.known) book.known(e.id); },
    /** แตะพื้นเพื่อเดิน = หยุดมือด้วย แล้วปล่อยให้การแตะทำงานต่อ · งานที่ทำกับของตรงหน้า (offer.at) รับการแตะไว้ ไม่งั้นแตะโดนของชิ้นเดิมแล้วเริ่มใหม่ทันที */
    tap() { const here = !!hero.busy?.offer.at; return stopWork() && here; },
  };
}
