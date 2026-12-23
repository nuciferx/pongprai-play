// vitalsPlay.js — ต่อกติกาความอิ่มกับแรง (vitals.js) เข้ากับแผนที่ไหนก็ได้ : แถบบนจอ ท่าหอบและเซ กองของที่หล่น การ์ดกิน เป็นลมแล้วกลับบ้าน
import { DodecahedronGeometry, Mesh, MeshStandardMaterial } from 'three';
import { BODY_SAY, ITEM, POSE, RAW_FOOD, REVIVE, RULE, VITAL } from './config.js';
import { passNight } from './rules.js';
import { travel } from './trip.js';
import { canRun, capOf, eat, edibles, faint, lateStep, mealOf, pickDrop, slowOf, spend, stepVitals, strain, weight } from './vitals.js';
import { lateOf } from './machines.js';

const SACK = new DodecahedronGeometry(0.13, 0), CLOTH = new MeshStandardMaterial({ color: '#8A6A44', roughness: 1, flatShading: true });

/** ctx = { v, g, hud, where, height(x,z), play(events, at), leave() } · hero ส่งมาทีหลังผ่าน update */
export function createVitals(ctx) {
  const { v, g, hud, where } = ctx;
  let piles = [], pileKey = '', lastMin = g.min, lastBusy = null, down = false, running = false, hungry = g.vit.food < VITAL.hungry;

  /** วาดกองของที่หล่นบนแผนที่นี้ใหม่เมื่อจำนวนเปลี่ยน */
  function drawPiles() {
    const key = g.drops.map((d) => d.where + d.x).join(); if (key === pileKey) return; pileKey = key;
    for (const m of piles) v.scene.remove(m);
    piles = g.drops.map((d, i) => ({ d, i })).filter(({ d }) => d.where === where).map(({ d, i }) => {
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
    if (down) return; down = true; ctx.leave();
    faint(g, where, hero.at, passNight, opt.faint); g.where = 'home'; g.ride = null;   // สลบ : สัตว์อยู่ที่เดิม
    travel(hud, g, REVIVE, opt.caption ?? 'หน้ามืด… ล้มลงไป');
  }

  return {
    /** ตัวคูณความเร็วเดิน : wantRun = ผู้เล่นกดวิ่ง · วิ่งได้เมื่อมีแรง หมดแรงกลับเป็นเดินปกติ (ไม่ช้ากว่าเดิน) */
    speed(wantRun) {
      const was = running; running = !!wantRun && canRun(g, was);
      if (was && wantRun && !running) hud.say(BODY_SAY.winded);
      return slowOf(g) * (running ? RULE.run : 1);
    },
    running: () => running,
    /** ล้มหมดแรงจากภายนอก (สัตว์ป่า) : ตื่นที่บ้านผ่านทางเดียวกับเป็นลม */
    collapse: (hero, opt) => fall(hero, opt),
    /** กองของที่หล่นไว้ใกล้ตัว → offer */
    offer(at) {
      const m = piles.find((p) => Math.hypot(p.position.x - at.x, p.position.z - at.z) < VITAL.pick);
      return m ? { kind: 'drop', i: m.userData.i, label: 'เก็บของที่หล่นไว้', anim: 'gather', tool: null, ms: 900, at: { x: m.position.x, z: m.position.z } } : null;
    },
    pick: (i) => pickDrop(g, i),
    menu: () => eatMenu(ctx),
    /** ทุกเฟรม หลัง hero.update */
    update(dt, t, hero) {
      if (down) return;
      const gameMin = Math.max(0, g.min - lastMin); lastMin = g.min;
      if (hero.busy && hero.busy !== lastBusy) spend(g, hero.busy.offer.anim); lastBusy = hero.busy;
      stepVitals(g, dt, { moving: hero.pace > 0.1, running, busy: !!hero.busy, sitting: !!hero.seat, tense: !!hero.tense }, gameMin);
      if (late(dt, hero)) return fall(hero);
      tired(g, hero, t); hungry = feel(g, hud, hungry); drawPiles();
      hud.vitals(g.vit.food, g.vit.energy, capOf(g), weight(g), VITAL.carry);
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
/** การ์ดกินของในกระเป๋า · อาหารย่างที่มีผลพิเศษกินได้แม้อิ่มเต็ม */
function eatMenu(ctx) {
  const { g, hud } = ctx, list = edibles(g);
  if (!list.length) return hud.say('ไม่มีอะไรกินได้ในกระเป๋า');
  const now = mealOf(g), raw = (id) => (id in RAW_FOOD && id !== 'ration' ? ' (ดิบ)' : '');
  hud.choose(now ? `กินอะไรดี · ${now.text}` : 'กินอะไรดี', list.map((f) => ({ icon: f.id, label: ITEM[f.id] + raw(f.id), sub: `อิ่มขึ้น ${f.food}${f.meal ? ` · ${f.meal.text}` : ''} · มี ${g.bag[f.id]}`, ok: g.vit.food < VITAL.max || !!f.meal })), (i) => ctx.play(eat(g, list[i].id), ctx.hero().at), 'eat');
}
