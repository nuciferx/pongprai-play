// sleepView.js — ภาพของการนอน : ม้านั่งข้างร้านเจฟ ปุ่ม "นอน" (Z) เมื่อค่ำหรือง่วง จอมืดระหว่างหลับ และการ์ดเช้าวันที่ 2 · ไม่แก้สถานะเกม
// ผลของการหลับเกิดในกติกาก้อนเดียวหลังจอมืดแล้ว ไฟล์นี้แค่คลุมจอไว้
import { Bucket, rgb, tint } from 'quad/mesh.js';
import { townOf } from './townSpot.js';
import { BED, DAY_ONE, SLEEP_ACT, SLEEP_EVENT, SLEEP_PANEL, SLEEP_TEXT as T, SLEEP_VIEW as VIEW, STREET } from './configSleep.js';
import { STREET_SPOT, sleepy } from './sleepRules.js';

const WOOD = rgb('#7a5534'), SEAT = rgb('#a87a48'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
function bench({ v, foot }, { x, z }) {
  const y = foot(x, z), b = new Bucket(), p = (dx, dy, dz) => ({ x: x + dx, y: y + dy, z: z + dz });
  for (const side of [-1, 1]) b.box(p(side * (STREET.w / 2 - 0.09), 0, 0), 0.07, 0.17, STREET.d - 0.04, WOOD, 0, tint(WOOD, 1.2));
  for (const dz of [-0.09, 0.02]) b.box(p(0, 0.17, dz), STREET.w, 0.035, 0.1, SEAT, 0, tint(SEAT, 1.15));
  b.box(p(0, 0.27, -STREET.d / 2 + 0.02), STREET.w, 0.09, 0.03, SEAT, 0, tint(SEAT, 1.15));
  v.put('sleepBench', b);
}
function restButton(open) {
  const b = document.createElement('button'), key = document.createElement('kbd');
  b.id = VIEW.id; b.hidden = true; b.title = T.buttonHint; b.setAttribute('aria-label', T.button); key.textContent = VIEW.key.slice(-1); b.append(T.button, key);
  document.getElementById('craft').after(b); b.addEventListener('click', open);
  return b;
}
/** การ์ดเช้าวันที่ 2 : อยู่จนกดปิด */
function morningCard({ text, next }) {
  const card = document.createElement('div'), box = document.createElement('div'), title = document.createElement('h1'), go = document.createElement('button'), key = document.createElement('kbd');
  const line = (t) => { const p = document.createElement('p'); p.textContent = t; return p; };
  card.className = 'card'; card.id = 'day-one'; title.textContent = DAY_ONE.title; go.textContent = DAY_ONE.go; key.textContent = 'Esc'; go.append(key); go.dataset.close = '';
  go.addEventListener('click', () => card.remove()); box.append(title, line(text), line(next), go); card.append(box); document.body.append(card); go.focus();
}

export function createSleepView(m) {
  const { g, S, hero, hud } = m;
  const town = townOf(S);
  if (town) bench(m, town.place(STREET_SPOT));
  let dark = false, over = false, morning = null;   // dark = จอกำลังมืดเพื่อหลับ · over = หลับแล้ว รอเปิดจอ
  const button = restButton(() => { if (!hero.busy && !m.leaving && !dark && !hud.picking() && !m.place?.active()) m.play([{ type: 'panel', panel: SLEEP_PANEL }], hero.at); });
  m.rest = () => { if (!button.hidden) button.click(); };   // คีย์ Z (keyInput.js)
  const lying = () => hero.busy?.offer.kind === SLEEP_ACT.go;
  function lift() { dark = over = false; hero.locked = false; if (morning) { morningCard(morning); morning = null; } }
  /** ที่นอนอยู่ไกลจากที่กด (ม้านั่งจากป้ายที่พัก ที่นอนหญ้าจากปุ่มนอน) : ย้ายไปที่นั่นตอนจอมืด */
  function standBy(e) {
    if (e.kind === BED.lodge || Math.hypot(hero.at.x - e.spot.x, hero.at.z - e.spot.z) < VIEW.far) return;
    hero.at.x = e.spot.x; hero.at.z = e.spot.z + (e.kind === BED.street ? STREET.stand : 0); hero.yaw = 0; m.tap.clear();
  }
  async function wake(e) {
    over = true; hero.locked = true; standBy(e);
    const caption = e.startled ? VIEW.midnight : e.nap ? VIEW.rested : VIEW.morning(g.day);
    await hud.leave(caption); await wait(VIEW.hold);
    await hud.curtain(() => {}, caption); lift(); hud.say(e.text);
  }
  return {
    update() {
      const show = sleepy(g); if (button.hidden === show) button.hidden = !show;
      if (lying() && !dark) { dark = true; hud.leave(''); }
      else if (dark && !over && !hero.busy) { over = true; hud.curtain(() => {}, '').then(lift); }   // ถูกขัดก่อนหลับ
    },
    event(e) {
      if (e.type === SLEEP_EVENT.slept) wake(e);
      if (e.type === SLEEP_EVENT.dayOne) { if (dark) morning = e; else morningCard(e); }
    },
  };
}
