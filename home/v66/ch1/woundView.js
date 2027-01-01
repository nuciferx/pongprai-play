// woundView.js — ภาพและมือของบาดแผล : คราบเลือด หยดบนพื้น เดินกะเผลก หอบ ปุ่มพันแผล และฉากตายแล้วย้อนกลับไปจุดปลอดภัยล่าสุด
// กติกาอยู่ใน woundRules.js · เซและล้มตอนโดนชนอยู่ใน huntingHurt.js · ตายแล้วโลกทั้งใบกลับไปตามสำเนาใน saveStore.js
import { itemArt } from '../itemArt.js';
import { FOE_ID } from './configFoe.js';
import { pack } from '../rules.js';
import { travel } from '../trip.js';
import { WOUND as W, WOUND_ACT, WOUND_CLIP as C, WOUND_TEXT as T, WOUND_VIEW as V } from './configWound.js';
import { clearSave, putSafe, putSave, readSafe } from './saveStore.js';
import { createDrops, paintBody } from './woundBlood.js';
import { bleeding, isCalm, isDead, isWeak, lifeOf, treatOffer, woundOf } from './woundRules.js';

const wait = (ms) => new Promise((done) => setTimeout(done, ms)), near = (k, to, d) => k + (to - k) * Math.min(1, d);

/** ปุ่มพันแผล : รูปผ้า ขึ้นเฉพาะตอนมีแผลให้ทำ · คอมมีคีย์ B กำกับ */
function createButton(go) {
  const b = document.createElement('button'), pic = new Image(), key = document.createElement('kbd');
  b.id = 'p-wound'; b.type = 'button'; b.hidden = true; b.tabIndex = -1; pic.src = itemArt('cloth'); pic.alt = ''; key.textContent = 'B'; b.append(pic, key);
  b.addEventListener('pointerdown', (e) => e.stopPropagation()); b.addEventListener('click', go);
  (document.getElementById('play') ?? document.body).append(b);
  return (offer) => { const on = !!offer; if (b.hidden === on) b.hidden = !on; if (on && b.ariaLabel !== offer.label) { b.ariaLabel = offer.label; b.classList.toggle('bare', offer.kind === WOUND_ACT.press); } };
}
/** ขอบจอมืดลงตามชีวิตที่เหลือ */
function createEdge() {
  const d = document.createElement('div'), E = V.edge;
  d.style.cssText = `position:fixed;inset:0;pointer-events:none;opacity:0;z-index:1;box-shadow:inset 0 0 ${E.spread}px ${Math.round(E.spread * 0.35)}px rgb(${E.color})`; document.body.append(d);
  return (k) => { const v = (k * E.max).toFixed(2); if (d.style.opacity !== v) d.style.opacity = v; };
}
/** จำจุดปลอดภัย : ตอนเพิ่งมาถึงแผนที่ และหลังตื่นนอน */
function createSafe(m) {
  const { g, hero } = m;
  let slept = g.vit.slept?.end;
  const keep = () => { if (isCalm(g) && !hero.tense) putSafe(pack(g, { x: hero.at.x, z: hero.at.z, yaw: hero.yaw }, m.v.cam.yaw)); };
  if (m.arrived || !readSafe()) keep();
  return () => { const now = g.vit.slept?.end; if (now !== slept) { slept = now; keep(); } };
}
/** สำเนาที่อ่านได้และยังมีชีวิต | null */
function safeCopy() { try { const old = JSON.parse(readSafe()); return old?.g?.vit && old.hero && !(old.g.vit.life <= 0) ? old : null; } catch { return null; } }
/** ย้อนโลกกลับไปจุดปลอดภัย · ไม่มีสำเนา (ที่เก็บถูกปิด) = ฟื้นตรงเดิมแบบอ่อนแรง */
async function goBack(m) {
  const { g, hero, hud } = m, old = safeCopy();
  m.leaving = true; await hud.leave(T.died); await wait(V.dark);
  if (!old) { g.vit.life = W.weak; delete g.vit.wound; return travel(hud, g, { x: hero.at.x, z: hero.at.z, yaw: hero.yaw }, T.died); }
  old.g.vit.back = 1;
  const text = JSON.stringify(old);
  if (!putSave(text)) { clearSave(); putSave(text); }   // ที่เก็บเต็ม : ล้างก้อนที่ตายแล้วก่อน
  location.reload();
}

/** ตาย : ท่าล้มค้างท่าสุดท้าย เลือดนองใต้ตัว จอมืด */
function createDeath(m, drops) {
  const { hero, g } = m, shut = m.shut;
  let t = -1, end = 0, struck = 0;
  m.shut = () => t >= 0 || shut();
  return {
    on: () => t >= 0,
    struck() { struck = 0.6; },
    start() {
      if (t >= 0) return;
      m.hud.closeCard(); m.hud.closePick(); m.ui?.wheel.end(false); m.beasts.stop();   // การ์ดที่เปิดอยู่ทำให้เวลาเกือบหยุด
      m.live?.disarm?.(); hero.cancel(); m.tap.clear(); m.ui?.pose.rise(); g.ride = null; hero.locked = true; hero.limp = false; t = 0;
      const name = struck > 0 && hero.actInfo(C.struck) ? C.struck : C.bled, dur = hero.act(name, { hold: true }) ? hero.actInfo(name).dur : 0;
      end = dur + V.hold; m.sound.play('thud', 0.7);
    },
    update(dt) {
      struck -= dt; if (t < 0 || m.leaving) return;
      const was = t; t += dt;
      const body = hero.root.getObjectByName(V.pool.bone), spill = Math.max(0, end - V.hold - 0.3);
      if (was <= spill && t > spill && body) { const p = body.getWorldPosition(body.position.clone()); drops.drop(p, V.pool.r, V.pool.secs, 999); }
      if (t >= end) goBack(m);
    },
  };
}

export function createWoundView(m) {
  const { g, v, hero, hud, sound } = m;
  hero.prepareWound(); hero.prepareHurt();
  const drops = createDrops(v, m.foot), body = paintBody(hero.root.getObjectByProperty('isSkinnedMesh', true), v.solid), edge = createEdge(), safe = createSafe(m), death = createDeath(m, drops);
  const wet = V.stain.map(() => 0);
  let dripIn = 0, gaspIn = 0, weak = isWeak(g), hello = g.vit.back ? 1 : 0, told = !!woundOf(g);
  const treat = () => { const o = treatOffer(g); if (!o) return woundOf(g) ? undefined : hud.say(T.none); if (!hero.busy && !g.ride && !m.shut()) { m.tap.clear(); m.live?.disarm?.(); m.press(o); } };
  const button = createButton(treat); m.wound = { treat };
  delete g.vit.back;
  if (isDead(g)) death.start();   // เปิดหน้าใหม่ระหว่างฉากตาย

  function spill(dt, w) {
    if (!bleeding(g) || (dripIn -= dt) > 0) return;
    dripIn = V.drop.every[w.level]; const s = V.drop.spread, at = { x: hero.at.x + (Math.random() - 0.5) * s * 2, z: hero.at.z + (Math.random() - 0.5) * s * 2 };
    drops.drop(at, V.drop.r * (0.5 + Math.random()) * (w.level > 1 ? 1.4 : 1));
  }
  function breathe(dt) {
    const now = isWeak(g); if (now && !weak) hud.say(T.weak); weak = now;
    hero.limp = now && !death.on();
    if (now && !death.on() && (gaspIn -= dt) <= 0) { gaspIn = V.gasp; sound.play('gasp', 0.5 + 0.5 * (1 - lifeOf(g) / W.weak)); }
    edge(now ? 1 - lifeOf(g) / W.weak * 0.7 : 0);
  }
  function stain(dt, w) {
    const want = [w ? 0.55 + 0.25 * w.level : 0, w?.level > 1 ? 1 : 0];
    wet.forEach((k, i) => { wet[i] = near(k, want[i], dt / V.grow); }); body.set(wet, !!w?.bound);
  }
  m.blood = drops;   // หยดเลือดบนพื้นของฉาก ใช้ร่วมกับคนอื่น (ch1/foeView.js)
  return {
    event(e) {
      if (e.type === 'wound') { death.struck(); if (e.id !== FOE_ID) m.sound.play('myOof'); if (!e.level) return; v.burst({ x: hero.at.x, y: m.foot(hero.at.x, hero.at.z) + 0.3, z: hero.at.z }, V.wet, V.splash, V.size); if (!told) { told = true; hud.say(document.body.dataset.play === 'touch' ? T.firstTouch : T.firstMouse); } }
      if (e.type === 'died') { death.start(); m.sound.play('myDie', 1, { delay: 0.2 }); }
    },
    update(dt) {
      const w = woundOf(g);
      if (hello && (hello -= dt) <= 0) { hello = 0; hud.say(T.back); }
      spill(dt, w); breathe(dt); stain(dt, w); drops.update(dt); death.update(dt); safe();
      button(hero.busy || m.shut() || g.ride || isDead(g) ? null : treatOffer(g));
    },
  };
}
