// vitalsPlay.js — ต่อกติกาความอิ่มกับแรง (vitals.js) เข้ากับแผนที่ไหนก็ได้ : แถบบนจอ ท่าหอบและเซ กองของที่หล่น การ์ดกิน เป็นลมแล้วกลับบ้าน
import { WOUND_TEXT } from './ch1/configWound.js';
import { isWeak, limpOf } from './ch1/woundRules.js';
import { DodecahedronGeometry, Mesh, MeshStandardMaterial } from 'three';
import { BODY_SAY, ITEM, POSE, RAW_FOOD, REVIVE, RULE, VITAL } from './config.js';
import { passNight } from './rules.js';
import { travel } from './trip.js';
import { canRun, capOf, isSpent, eat, edibles, faint, lateStep, mealOf, pickDrop, slowOf, spend, stepVitals, strain, weight } from './vitals.js';
import { createClimb } from './climbPlay.js';
import { lateOf } from './machines.js';
import { loadLevel } from './gearLogic.js';
import { createBodyPose } from './ch1/bodyPose.js';
import { BODY_TEXT, HURT } from './ch1/configBody.js';
import { EAT_TEXT } from './ch1/configGrill.js';
import { eatRows } from './ch1/eatRules.js';
import { blackout, bodyAlarm, wokeText } from './ch1/faintRules.js';
import { hangOf } from './ch1/hangRules.js';
import { isChapter } from './ch1/mode.js';
import { pileKey as lookKey, pileOf } from './ch1/pileView.js';
import { PILE_LABEL } from './play/configPack.js';

const SACK = new DodecahedronGeometry(0.13, 0), CLOTH = new MeshStandardMaterial({ color: '#8A6A44', roughness: 1, flatShading: true });

/** ctx = { v, g, hud, where, sound?, height(x,z), play(events, at), leave() } · hero ส่งมาทีหลังผ่าน update */
export function createVitals(ctx) {
  const { v, g, hud, where } = ctx, chapter = isChapter(g), pose = chapter ? createBodyPose(g) : null, climb = createClimb(ctx);
  let piles = [], pileKey = '', lastMin = g.min, lastBusy = null, down = false, running = false, spent = isSpent(g), hungry = g.vit.food < VITAL.hungry;

  /** วาดกองของที่หล่นบนแผนที่นี้ใหม่เมื่อจำนวนเปลี่ยน */
  function drawPiles() {
    const key = g.drops.map((d) => d.where + (chapter ? lookKey(d) : d.x)).join(); if (key === pileKey) return; pileKey = key;
    for (const m of piles) v.scene.remove(m);
    piles = g.drops.map((d, i) => ({ d, i })).filter(({ d }) => d.where === where).map(({ d, i }) => {
      if (chapter) { const p = pileOf(d, ctx.height(d.x, d.z)); p.userData.i = i; v.scene.add(p); return p; }
      const m = new Mesh(SACK, CLOTH); m.scale.set(1.2, 0.7, 1); m.position.set(d.x, ctx.height(d.x, d.z) + 0.07, d.z); m.castShadow = true; m.userData.i = i;
      v.scene.add(m); return m;
    });
  }
  /** เลยดึกแล้วยังไม่นอน : เตือนครั้งแรก แล้วเป็นลมเมื่อหมดเวลาผ่อนผัน */
  function late(dt, hero) {
    const out = lateStep(g, dt, g.min >= lateOf(g));
    if (out === 'warn') hud.say(BODY_SAY.late);
    return out === 'faint' && !hero.busy;
  }
  /** opt = { faint, caption } : แรงหมดจากสัตว์ป่าส่งตัวเลือกเป็นลมแบบเบากับข้อความของตัวเอง · ไม่ใส่ = เป็นลมปกติ */
  function fall(hero, opt = {}) {
    if (down) return;
    if (chapter) return blackOut(hero, HURT);
    down = true; ctx.leave();
    faint(g, where, hero.at, passNight, opt.faint); g.ride = null;   // สลบ : สัตว์อยู่ที่เดิม
    g.where = 'home';
    travel(hud, g, REVIVE, opt.caption ?? 'หน้ามืด… ล้มลงไป');
  }

  /** บทที่ 1 : ล้มแล้วตื่นที่เดิมบนแผนที่เดิม (กติกาใน ch1/faintRules.js) */
  function blackOut(hero, why) {
    down = true; ctx.leave();
    blackout(g, hero.at, why); g.ride = null;
    travel(hud, g, { x: hero.at.x, z: hero.at.z, yaw: hero.yaw }, why === HURT ? BODY_TEXT.fall : BODY_TEXT.doze);
  }
  /** บทที่ 1 : บอกหลังตื่น เตือน หรือล้ม · กำลังออกจากแผนที่ (g.where เปลี่ยนแล้ว) = รอไปทำที่แผนที่ใหม่ · คืน true = ล้มแล้ว */
  function body(hero) {
    if (g.where !== where) return false;
    const woke = wokeText(g); if (woke) hud.say(woke);
    if (hero.busy) return false;
    const alarm = bodyAlarm(g);
    if (alarm?.warn) { hud.say(BODY_TEXT.warn[alarm.warn]); pose.alarm(); }
    if (alarm?.faint) blackOut(hero, alarm.faint);
    return down;
  }

  return {
    /** ตัวคูณความเร็วเดิน : wantRun = ผู้เล่นกดวิ่ง · วิ่งได้เมื่อมีแรง · แรงหมด = เดินช้าจนกว่าจะหยุดพัก */
    speed(wantRun) {
      const was = running; running = !!wantRun && canRun(g, was) && !isWeak(g);
      const out = isSpent(g); if (out && !spent) hud.say(BODY_SAY.spent); else if (was && wantRun && !running) hud.say(isWeak(g) ? WOUND_TEXT.weak : BODY_SAY.winded);
      spent = out;
      return slowOf(g) * limpOf(g) * (running ? RULE.run : 1);
    },
    running: () => running,
    /** ล้มหมดแรงจากภายนอก (สัตว์ป่า) : ตื่นที่บ้านผ่านทางเดียวกับเป็นลม */
    collapse: (hero, opt) => fall(hero, opt),
    /** กองของที่หล่นไว้ใกล้ตัว → offer */
    offer(at) {
      const m = piles.find((p) => Math.hypot(p.position.x - at.x, p.position.z - at.z) < VITAL.pick);
      return m ? { kind: 'drop', i: m.userData.i, label: chapter ? PILE_LABEL : 'เก็บของที่หล่นไว้', anim: 'gather', tool: null, ms: 900, at: { x: m.position.x, z: m.position.z } } : null;
    },
    pick: (i) => pickDrop(g, i),
    menu: () => (chapter ? eatCard(ctx) : eatMenu(ctx)),
    /** ทุกเฟรม หลัง hero.update */
    update(dt, t, hero) {
      if (down) return;
      const gameMin = chapter ? 0 : Math.max(0, g.min - lastMin); lastMin = g.min;   // บทที่ 1 หลอดเดินไปกับเวลาแล้วใน ch1/timeRules.js
      if (hero.busy && hero.busy !== lastBusy) spend(g, hero.busy.offer.anim); lastBusy = hero.busy;
      stepVitals(g, dt, { moving: hero.pace > 0.1, running, busy: !!hero.busy, sitting: !!hero.seat, tense: !!hero.tense, grade: climb.grade(hero) }, gameMin);
      if (chapter) { if (body(hero)) return; } else if (late(dt, hero)) return fall(hero);
      tired(g, hero, t); climb.pose(dt, hero); climb.breathe(dt); pose?.update(dt, t, hero); hungry = feel(g, hud, hungry); drawPiles();
      hud.vitals(g.vit.food, g.vit.energy, capOf(g), weight(g), VITAL.carry, chapter ? g.vit : null);
      hero.setLoad?.(loadLevel(weight(g), VITAL.carry)); if (chapter) hero.setHang?.(hangOf(g, hero.busy?.offer.tool));
    },
  };
}

/** ท่าเหนื่อย : แรงต่ำ → โน้มตัวหอบ (ตัวขยับขึ้นลงถี่) · เดินเซเล็กน้อยถ้ายังเดินอยู่ · ไม่กระทบความเร็ว */
function tired(g, hero, t) {
  const s = strain(g), P = POSE; if (!hero.root) return;
  const idle = hero.pace < 0.1 && !hero.busy && !hero.seat; hero.root.rotation.order = 'YXZ';   // โน้มไปข้างหน้าตามทิศที่หัน
  hero.root.rotation.x = (idle ? P.lean * s : 0) + (hero.lean ?? 0);   // hero.lean = เซ/ล้มจากสัตว์ป่า (huntingHurt.js)
  hero.root.rotation.z = s > P.swayFrom && !idle ? Math.sin(t * P.swayHz) * P.sway * (s - P.swayFrom) / (1 - P.swayFrom) : 0;
  hero.root.position.y += Math.sin(t * P.pantHz) * P.pant * s;
}
/** ร่างกายบอกเมื่อเริ่มหิว (ครั้งเดียวต่อครั้งที่อิ่มตกต่ำกว่าเกณฑ์) · คืนสถานะหิวตอนนี้ */
function feel(g, hud, was) {
  const now = g.vit.food < VITAL.hungry;
  if (now && !was) hud.say(BODY_SAY.hungry);
  return now;
}
/** การ์ดกินของบทที่ 1 : บอกดิบ/สุก และของที่ต้องย่างก่อน */
function eatCard(ctx) {
  const { g, hud } = ctx, rows = eatRows(g), now = mealOf(g);
  if (!rows.length) return hud.say(EAT_TEXT.none);
  hud.choose(now ? `${EAT_TEXT.title} · ${now.text}` : EAT_TEXT.title, rows, (i) => ctx.play(eat(g, rows[i].id), ctx.hero().at), 'eat');
}
/** การ์ดกินของในกระเป๋า · อาหารย่างที่มีผลพิเศษกินได้แม้อิ่มเต็ม */
function eatMenu(ctx) {
  const { g, hud } = ctx, list = edibles(g);
  if (!list.length) return hud.say('ไม่มีอะไรกินได้ในกระเป๋า');
  const now = mealOf(g), raw = (id) => (id in RAW_FOOD && id !== 'ration' ? ' (ดิบ)' : '');
  hud.choose(now ? `กินอะไรดี · ${now.text}` : 'กินอะไรดี', list.map((f) => ({ icon: f.id, label: ITEM[f.id] + raw(f.id), sub: `อิ่มขึ้น ${f.food}${f.meal ? ` · ${f.meal.text}` : ''} · มี ${g.bag[f.id]}`, ok: g.vit.food < VITAL.max || !!f.meal })), (i) => ctx.play(eat(g, list[i].id), ctx.hero().at), 'eat');
}
