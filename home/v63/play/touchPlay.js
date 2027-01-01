// touchPlay.js — มือถือทั้งหมด : แตะของในฉาก = เดินไปทำเอง (ไม่มีเครื่องหมายบนของ) · ปุ่มมือ = เก็บ ค้น คุยกับของที่ยืนใกล้ · ปุ่มใหญ่ = ของในมือ · ปุ่มวงล้อ = เปลี่ยนของ กิน ไฟ พันแผล
// ของที่ทำได้สองอย่างถามเป็นคำข้างของหลังเดินถึง และจำชิ้นที่แตะไว้ ของข้าง ๆ แย่งไม่ได้
import { GRILL_ACT } from '../ch1/configGrill.js';
import { MOW_KIND } from '../ch1/configMow.js';
import { HAND_ITEM } from '../ch1/configEquip.js';
import { treatOffer } from '../ch1/woundRules.js';
import { COOK } from '../configCooking.js';
import { itemArt } from '../itemArt.js';
import { ASK_LEAVE, PLAY_TEXT as T } from './configPlay.js';
import { el, srcOf } from './dom.js';
import { onLost, primary } from '../inputGuard.js';
import { AIM } from '../configAim.js';
import { PAD, padOf } from './padRules.js';
import { ICON } from './playIcons.js';
import { hitOf, tallOf } from './tapRules.js';
import { touchThings } from './tapThings.js';

const QUIET = Object.freeze(['stand', MOW_KIND]);   // ลุกด้วยจอย · ฟันหญ้าด้วยปุ่มใหญ่
const JOB_ART = Object.freeze({ fish: 'fish', grill: 'meatGrill' });
const LAY_MS = COOK.place * 1000 + 150, gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** ตัวของบนจอ : เฉพาะที่อยู่หน้ากล้อง */
function onGlass(m, t) {
  const { v, foot } = m, c = v.camera.position, a = v.cam.at, far = Math.hypot(t.x - c.x, foot(t.x, t.z) - c.y, t.z - c.z);
  if ((t.x - c.x) * (a.x - c.x) + (t.z - c.z) * (a.z - c.z) <= 0) return null;
  const base = v.onScreen(t, 0), side = v.onScreen({ x: t.x + Math.cos(v.cam.yaw) * 0.5, z: t.z - Math.sin(v.cam.yaw) * 0.5 }, 0);
  return { thing: t, foot: base, head: v.onScreen(t, tallOf(t)), wide: Math.hypot(side[0] - base[0], side[1] - base[1]) * 2 * t.r, far };
}
function pick(m, x, y) {
  const spot = m.tap.ground(x, y), usable = (t) => t.mute || m.tap.can(t), list = [];
  let water = null;
  for (const t of touchThings(m)) {
    if (t.wet) { if (spot && t.wet(spot)) water = t; continue; }
    const c = onGlass(m, t); if (c && usable(t)) list.push(c);
  }
  return { thing: hitOf(x, y, list) ?? water, spot };
}

/** ปุ่มใหญ่ : ตัดสินจากของในมือตั้งแต่ตอนนิ้วลง · on = { act, release } ทางของงานที่ครองปุ่ม */
function wirePad(m, pad, { planNow, use, on }) {
  let id = null, x0 = 0, y0 = 0, plan = null, aiming = false;
  function down(e) {
    e.preventDefault(); if (id !== null || !primary(e) || m.shut()) return;
    id = e.pointerId; x0 = e.clientX; y0 = e.clientY; aiming = false; plan = planNow(); pad.setPointerCapture(id); pad.classList.add('down'); m.sound.wake();
    if (plan.tap === PAD.job) on.act(); else if (!plan.drag) use(plan.tap);
  }
  function move(e) {
    if (e.pointerId !== id) return;
    const dx = e.clientX - x0, dy = e.clientY - y0;
    if (plan.drag && !aiming && Math.hypot(dx, dy) >= AIM.drag.start) { aiming = true; m.tap.clear(); m.live?.throwDown(); }
    if (aiming || plan.tap === PAD.job) m.live?.drag?.(dx, dy);
  }
  function up(e, ok) {
    if (id === null || (e && e.pointerId !== id)) return;
    id = null; pad.classList.remove('down');
    if (aiming || plan.tap === PAD.job) on.release(ok); else if (plan.drag && ok) use(plan.tap);
  }
  pad.addEventListener('pointerdown', down); pad.addEventListener('pointermove', move);
  pad.addEventListener('pointerup', (e) => up(e, true));
  for (const t of ['pointercancel', 'lostpointercapture']) pad.addEventListener(t, (e) => up(e, false));
  onLost(() => up(null, false));
}
/** ปุ่มวงล้อ : กดแล้วกางทันที · ลากไปปล่อยที่ของ หรือปล่อยนิ้วแล้วค่อยแตะเลือก */
function wireWheel(m, b, wheel, opened) {
  let id = null;
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (id !== null || !primary(e) || m.shut()) return; id = e.pointerId; b.setPointerCapture(id); m.sound.wake(); opened(); wheel.begin(e.clientX, e.clientY, true); });
  b.addEventListener('pointermove', (e) => { if (e.pointerId === id) wheel.move(e.clientX, e.clientY); });
  b.addEventListener('pointerup', (e) => { if (e.pointerId !== id) return; id = null; wheel.lift(); });
  for (const t of ['pointercancel', 'lostpointercapture']) b.addEventListener(t, (e) => { if (e.pointerId === id) { id = null; wheel.end(false); } });
}
const round = (id, icon, name) => { const b = el('button'); b.id = id; b.type = 'button'; b.tabIndex = -1; b.innerHTML = icon; b.setAttribute('aria-label', name); return b; };

/** → { parts, tap(x, y), arrive(o), words(), update(), job() } · on = { act, release } ทางเดียวกับคีย์ E */
export function createTouch(m, ui, notes, on) {
  const { g, hero, hud } = m, pad = round('p-act', '', T.act), ring = round('p-wheelbtn', ICON.wheel, T.wheel), pic = new Image(), line = el('i'), take = round('p-take', `${ICON.hand}<span></span>`, T.take), verb = take.lastChild;
  pic.alt = ''; pic.draggable = false; pad.append(pic, line);
  let asked = null, lay = 0, shown = '';   // asked = { o, at: จุดยืนตอนถาม }
  const fishing = () => !!m.rules.fishing && m.rules.fishing.state.mode !== 'idle', grilling = () => !!m.grill?.active();
  const job = () => (m.place?.active() ? 'ok' : fishing() ? 'fish' : grilling() ? 'grill' : null);
  const planNow = () => padOf({ held: ui.hand.held(), job: job(), fighting: !!m.fight?.hot() });
  const close = () => { asked = null; };

  function use(what) {
    close(); m.tap.clear();
    if (what === PAD.swing) ui.hand.strike();
    if (what === PAD.reload) m.guns?.tap();
    if (what === PAD.tell) notes.tell(T.drag, 3000);
  }
  /** ย่าง : กฎเดิมต้องกดค้างจนวางไม้เสร็จ จึงถือแทนให้ แล้วปุ่มใหญ่เป็นของการย่าง */
  function grill(o) {
    if (!m.grill.down(o)) return;
    clearTimeout(lay); lay = setTimeout(() => m.grill.up(false), LAY_MS); notes.tell(T.flip, LAY_MS * 4);
  }
  function run(o) {
    close(); if (!o || m.shut() || hero.busy) return;
    if (o.kind === 'fish') { if (!o.ok) hud.say(o.hint); else if (m.live.down(o)) m.live.up(true); }
    else if (o.kind === GRILL_ACT.hold && !grilling()) grill(o);
    else m.press(o);
  }
  /** เดินถึงของที่แตะหรือกดปุ่มมือแล้ว : ทำได้สองอย่าง = ถามก่อน */
  function meet(o) {
    if (m.fight?.hot()) return;
    if (!o.stop && (o.alt || ASK_LEAVE.includes(o.kind))) asked = { o, at: { x: hero.at.x, z: hero.at.z } }; else run(o);
  }
  /** ของที่ปุ่มมือทำได้ตอนนี้ · กำลังสู้หรือทำงานค้างอยู่ = ไม่มี */
  const nearby = () => { const o = m.offer; return !o || asked || job() || hero.busy || m.shut() || m.fight?.hot() || QUIET.includes(o.kind) || (o.kind === 'fish' && o.stop) ? null : o; };
  take.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); const o = nearby(); if (!o) return; m.sound.wake(); m.tap.clear(); ui.pose.rise(); meet(o); });
  /** กดปุ่มระหว่างรอวางไม้ = ผู้เล่นถือเองแล้ว */
  wirePad(m, pad, { planNow, use, on: { act() { clearTimeout(lay); on.act(); }, release: on.release } });
  wireWheel(m, ring, ui.wheel, close);

  function draw() {
    const held = ui.hand.held(), plan = planNow(), now = job(), src = now in JOB_ART ? itemArt(JOB_ART[now]) : now ? '' : srcOf(HAND_ITEM[held]?.icon ?? ''), icon = src ? '' : ICON[now ?? 'fist'], key = `${src}|${icon}`;
    if (key !== shown) { shown = key; pic.hidden = !src; if (src) pic.src = src; line.innerHTML = icon; }
    pad.hidden = !plan.tap && !plan.drag; pad.setAttribute('aria-label', HAND_ITEM[held]?.name ?? T.hand);
    const o = nearby(); take.hidden = !o; if (o && verb.textContent !== o.label) verb.textContent = o.label ?? '';
    pad.classList.toggle('away', ui.hand.away());   // หอกพุ่งออกไปแล้ว : รูปจาง
    ring.classList.toggle('hurt', !!m.wound && !!treatOffer(g));
  }
  return {
    parts: [pad, ring, take], job,
    /** แตะฉาก : ของที่ใช้ได้ = เดินไปทำ · คน = ไม่เกิดอะไร · พื้น = เดิน */
    tap(x, y) {
      close();
      if (m.place?.active()) return false;
      const { thing, spot } = m.fight?.hot() ? { thing: null, spot: m.tap.ground(x, y) } : pick(m, x, y);   // กำลังสู้ : แตะ = เดินอย่างเดียว
      if (thing?.mute || (thing?.wet && fishing())) return true;
      if (thing) { ui.pose.rise(); m.tap.go(thing, thing); } else if (!m.live?.tap(x, y) && spot) m.tap.go(spot, null);
      return true;
    },
    arrive: meet,
    /** คำถามที่ค้างอยู่ → { o, main(), other() } | null */
    asked: () => asked && { o: asked.o, main: () => run(asked?.o), other: () => run(asked?.o.alt) },
    update() {
      if (asked && (hero.busy || m.fight?.hot() || gap(asked.at, hero.at) > 0.5)) close();
      draw();
    },
  };
}
