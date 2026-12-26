// ringView.js — วงเวลาใกล้ตัวเรา : วงเต็มขึ้นตามท่า กับเวลาในเกมตอนเสร็จ · หน้าตาอยู่ใน ui/theme.css (#work-ring) · ไม่แก้สถานะเกม
import { RING_TEXT, RING_VIEW as VIEW } from './configRing.js';
import { endClock, progressOf, showsRing } from './ringRules.js';

export function createRingView({ g, v, hero }) {
  const box = document.createElement('div'), dial = document.createElement('i'), label = document.createElement('span');
  box.id = VIEW.id; box.hidden = true; box.setAttribute('role', 'progressbar'); box.append(dial, label); document.body.append(box);
  let work = null;   // hero.busy ของงานที่วงนี้กำลังแสดง
  function open(b) { work = b; label.textContent = RING_TEXT.until(endClock(g.min, b.offer)); box.setAttribute('aria-label', label.textContent); }
  function place() {
    const [headX, headY] = v.onScreen(hero.at, VIEW.up), half = box.offsetHeight / 2, beside = headY < innerHeight * VIEW.high;
    const x = beside ? headX + VIEW.side : headX, y = beside ? headY : headY - half - VIEW.gap, w = box.offsetWidth / 2 + VIEW.edge, h = half + VIEW.edge;
    box.style.left = `${Math.min(innerWidth - w, Math.max(w, x))}px`; box.style.top = `${Math.min(innerHeight - h, Math.max(h, y))}px`;
  }
  function update() {
    const b = hero.busy, on = !!b && !b.hit && showsRing(b.offer);
    if (box.hidden === on) box.hidden = !on;
    if (!on) { work = null; return; }
    if (work !== b) open(b);
    const k = progressOf(b); box.style.setProperty('--k', k.toFixed(3)); box.setAttribute('aria-valuenow', String(Math.round(k * 100)));
    place();
  }
  return { update };
}
