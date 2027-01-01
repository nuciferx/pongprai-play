// huntingInput.js — มือของผู้เล่นในทุ่งรอยเท้า : ปุ่มเดียวใช้ทั้งหอก เบ็ด ย่างอาหาร และตีประชิด (แทง ฟัน ตวัด · กดครั้งเดียว) · แตะเลือกสัตว์ · ท่าย่อ ง้าง พุ่ง · เลือกอาวุธ
// เล็งหอกเอง (ใช้หอกที่อยู่กับตัวเท่านั้น) : คอม = คลิกขวาค้าง (aimBegin/aimMove/aimEnd จาก view.js) · มือถือ = กดปุ่มพุ่งแล้วลากเกิน 18 px (drag จาก hud.js) ลากกลับมาที่ปุ่ม = ยกเลิก · ไม่ลาก = เป้าอัตโนมัติ/พุ่งไปข้างหน้า
// siteMain.js เรียกผ่าน m.live = { steer pace context offer note holding down up drag aimBegin aimMove aimEnd tap over event update } (SITE.live(m))
import { AIM, AIM_TEXT } from './configAim.js';
import { COOK_TEXT, COOK_VIEW } from './configCooking.js';
import { BUTCHER_ACT } from './ch1/configButcher.js';
import { THROW_ID, THROW_TEXT, THROW_VIEW } from './ch1/configThrow.js';
import { isGather, weaponsOf } from './ch1/huntRules.js';
import { isDead } from './ch1/woundRules.js';
import { BRAWL } from './ch1/configFoe.js';
import { createFightHand } from './ch1/fightHand.js';
import { HUNT_TEXT, SPEAR } from './configHuntPlay.js';
import { HUNT_GRASS, WILD } from './configHunting.js';
import { THREAT_VIEW } from './configHuntView.js';
import { WEAPONS } from './configWeapons.js';
import { cookMenu, cookNote, playCook } from './cookingMenu.js';
import { dragPoint, forwardPoint } from './huntingAim.js';
import { createGroundPicker } from './huntingAimView.js';
import { createMeleeHand } from './huntingMeleeHand.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const STILL = Object.freeze({ x: 0, z: 0 });
const PICKUP = ['carcass', 'spear', BUTCHER_ACT.field], HOLD = ['throw', 'fish', 'cook'];

/** views = [{ update(dt, t) }] ภาพที่ต้องรู้จักตัวเรา สร้างใน huntingSite.js */
export function createHuntInput(m, views) {
  const { g, S, v, hero, hud, rules: R } = m, F = R.fishing, C = R.cooking;
  const hand = createMeleeHand(m), pick = createGroundPicker(v, S), box = g.sites[S.id];
  const fight = m.fight = createFightHand(m);
  let grip = null, sneaking = false, running = false, scared = false, toldIn = 0;                    // grip = ใครครองปุ่มอยู่ : 'throw' | 'fish' | 'cook' | null
  let aimer = null;                                                                      // เล็งเอง : { kind: 'mouse', x, y (พิกเซลเมาส์) | 'touch', dx, dy (ลากจากปุ่ม), cancel, p (จุดดิบล่าสุด) } | null

  /** สัตว์ที่อยู่ในจอกับระยะพิกเซลถึงกลางจอ */
  function onScreen() {
    const list = [];
    for (const h of R.herd) {
      if (!h.visible) continue;
      const [x, y] = v.onScreen(h, 0.2 + (h.lift ?? 0));
      if (x > 0 && y > 0 && x < innerWidth && y < innerHeight) list.push({ id: h.id, x, y, px: Math.hypot(x - innerWidth / 2, y - innerHeight / 2) });
    }
    return list;
  }
  function near(x, y) {
    const hit = onScreen().map((p) => ({ id: p.id, d: Math.hypot(p.x - x, p.y - y) })).filter((p) => p.d < WILD.tap).sort((a, b) => a.d - b.d)[0];
    return hit ? R.herd.find((h) => h.id === hit.id) : null;
  }
  const inReach = (h) => !!h && !g.ride && dist(h, hero.at) <= SPEAR.reach;
  const drawing = () => R.arm.state === 'draw', low = () => !!m.ui?.pose.low();   // m.ui = หน้าจอเล่นของบทที่ 1 (play/)

  /* ---------- ถูกสัตว์ป่าคุกคาม : ปุ่มอาวุธชนะการเก็บของ กองไฟ ตกปลา ---------- */
  const threatened = () => !g.ride && !!R.threatened?.(hero.at);
  /** ปล่อยทุกอย่างที่ค้างมือ (ง้างหอก ตกปลา ย่าง) · ใช้ตอนถูกคุกคามและตอนโดนชน */
  function disarm() {
    const was = grip; grip = null; aimer = null; m.guns?.cancel();
    if (was === 'fish') F.cancel();
    if (was === 'cook') C.up(false);
    if (was === 'throw' || drawing()) R.cancel();
  }
  /** เริ่มถูกคุกคาม : ลุกจากที่นั่ง เลิกตกปลา เลิกย่าง */
  function alarm() {
    R.sitting = false; m.ui?.pose.rise();
    if (grip === 'fish' || grip === 'cook') disarm();   // ง้างหอกอยู่ไม่ตัด : ผู้เล่นอาจกำลังเล็งตัวที่ขู่
    if (F.state.mode !== 'idle') F.cancel();
    if (C.state.mode !== 'idle') C.up(false);
  }
  /** ปุ่มพุ่ง/ปาที่ไม่ต้องมีเป้า : ของอยู่กับตัวและถืออยู่ (ไม่ลาก = ไปข้างหน้า) */
  const armed = () => !!WEAPONS[R.weapon]?.thrown && R.arm.state === 'ready';
  const freeThrow = () => (armed() && !g.ride ? { kind: 'throw', throw: true, anim: null, id: null, label: R.throwLabel } : null);
  /** อาวุธที่ใช้ได้ตอนนี้ (ตีประชิด > หอก > พุ่งไม่มีเป้า > ฟันลม) · ไม่มี = null */
  function weaponOffer() {
    const spear = R.offerThrow(), melee = R.offerMelee(), o = spear?.held ? spear : melee ?? spear ?? freeThrow() ?? R.offerAir();
    return o && { ...o, at: hero.at };
  }

  /* ---------- ปุ่ม ---------- */
  const withAlt = (o, base) => ({ ...o, at: hero.at, alt: base && !base.alt && !base.stop ? base : undefined });
  /** นั่งอยู่ : ย่างหรือกินจากที่นั่งได้ · ไม่มีอะไรให้ย่าง = ลุกขึ้น */
  function seated() {
    const o = C.offer(S.camp);
    if (!o) return { kind: 'stand', anim: null, label: COOK_TEXT.stand, hint: COOK_TEXT.hintStand, at: hero.at };   // กองไฟดับ : แค่ลุก
    if (o.alt || C.state.mode !== 'idle') return { ...o, hint: o.hint ?? COOK_TEXT.hintStand };
    return { kind: 'stand', anim: null, label: COOK_TEXT.stand, at: hero.at, alt: { kind: 'cookMenu', label: COOK_TEXT.open, anim: null } };
  }
  /** ลำดับ : กำลังตก/ย่าง/ง้าง → เก็บซากหรือหอก → ของป่า → กองไฟ → อาวุธ (ตีประชิด · พุ่ง) → ตกปลา → ฟันลม → อย่างอื่น */
  function offer(base) {
    if (m.guns?.aiming()) return null;                                 // กำลังเล็งปืนหรือง้างธนู : ปุ่มอื่นเงียบ
    if (fight?.owns()) return m.ui ? null : fight.offer();              // คนเอาเรื่องอยู่ตรงหน้า : ไม่เก็บไม่เปิดอะไร (บทที่ 1 ตีด้วยคลิกหรือปุ่มใหญ่)
    if (scared) {                                                      // ถูกคุกคาม : อาวุธชนะ · ไม่มีอาวุธให้ใช้ก็ไม่เริ่มเก็บของ ย่าง ตกปลา นั่ง (ปุ่มอื่นเช่นทางออกยังใช้ได้)
      if (base?.kind === 'spear' && R.weapon === 'spear' && dist(hero.at, base.at) <= SPEAR.pick) return base;   // หอกตกอยู่ = เก็บขึ้นมาสู้ต่อได้
      const w = m.ui ? null : weaponOffer();
      return w ?? (base && !PICKUP.includes(base.kind) && !['find', 'sit'].includes(base.kind) ? base : null);
    }
    if (F.state.mode !== 'idle') return { ...F.offer(hero.at), at: hero.at };
    if (R.sitting) return seated();
    const cook = C.offer(hero.at); if (cook && C.state.mode !== 'idle') return cook;
    const spear = R.offerThrow(), fish = F.offer(hero.at), melee = R.offerMelee();
    if (spear?.held) return { ...spear, at: hero.at };
    if (base && PICKUP.includes(base.kind)) return dist(hero.at, base.at) <= SPEAR.pick ? base : null;
    if (isGather(base?.kind)) return base;
    if (base?.kind === 'sit' && dist(hero.at, S.sit) < dist(hero.at, S.camp)) return base;
    if (cook) return cook;
    if (m.ui) return fish?.ok ? withAlt(fish, base) : base ?? (fish && { ...fish, at: hero.at, stop: fish.hint });   // บทที่ 1 : ปุ่มนี้ไม่ใช่ของอาวุธ
    if (melee) return withAlt(melee, base);
    if (spear) return withAlt({ ...spear, hint: R.tutorial() ? HUNT_TEXT.hold : null }, base);
    if (fish?.ok) return withAlt(fish, base);
    const free = freeThrow(); if (free && (!base || base.stop)) return withAlt(free, base);   // ยืนข้างของที่ทำได้ (ขึ้นม้า ทางออก) = ปุ่มของสิ่งนั้นมาก่อน
    const air = R.offerAir();
    return base ?? (air && { ...air, at: hero.at }) ?? (fish && { ...fish, at: hero.at, stop: fish.hint });
  }
  /** กดลง · true = รับไว้แล้ว ห้ามส่งต่อเป็นงานปกติ */
  function down(o) {
    if (grip) return true;
    if (o?.kind === BRAWL) { fight.strike(); return true; }
    if (o?.kind === 'melee') return hand.swing(o);
    if (!HOLD.includes(o?.kind)) return false;
    if (hero.busy) return true;
    m.tap.clear(); grip = o.kind;
    if (grip === 'throw') R.down(true); else if (grip === 'cook') C.down(); else F.down(hero.at);
    return true;
  }
  /** ปล่อยปุ่ม · ok = false เมื่อหลุดมือ (สลับหน้าต่าง นิ้วถูกตัด) → ไม่พุ่ง */
  function up(ok) {
    if (m.guns?.touch.up(ok)) return;
    const was = grip; grip = null;
    if (was === 'fish') return ok ? F.up() : F.cancel();
    if (was === 'cook') return C.up(ok);
    if (was !== 'throw') return;
    syncAim();
    const dropped = !ok || aimer?.cancel; aimer = null;
    if (dropped) return R.cancel();
    release();
  }
  /** ปล่อยหอก : ตัดสินที่กติกา (ง้างไม่ถึง = ไม่พุ่ง) */
  function release() { const events = R.up(hero.at); if (events.length) m.play(events, hero.at); }

  /* ---------- เล็งเอง ---------- */
  /** เริ่มเล็งด้วยเมาส์ขวาได้ไหม : หอกอยู่กับตัวและว่างมือ (ไม่ขี่ ไม่ตกปลา ไม่ย่าง ไม่นั่ง ไม่ติดท่า ไม่เปิดแผง) · ถืออย่างอื่นอยู่ = สลับเป็นหอกให้ */
  function canAim() {
    if (grip || aimer || drawing() || g.ride || hero.busy || hud.picking() || R.sitting || m.leaving) return false;
    if (F.state.mode !== 'idle' || C.state.mode !== 'idle') return false;
    if (WEAPONS[R.weapon]?.thrown) return armed();
    return (R.spear.state === 'ready' && weaponsOf(g).includes('spear') && hand.select('spear')) || (weaponsOf(g).includes(THROW_ID) && hand.select(THROW_ID));
  }
  function aimBegin(x, y) {
    if (!canAim()) return false;
    const p = pick(x, y);
    if (!p || !R.down('aim')) return false;
    m.tap.clear(); aimer = { kind: 'mouse', x, y, p }; R.aim(p, 'aim');
    return true;
  }
  /** เมาส์ขยับ · false = เลิกเล็งแล้ว (ถูกชน เปิดแผง) */
  function aimMove(x, y) {
    if (aimer?.kind !== 'mouse' || !drawing()) return false;
    aimer.x = x; aimer.y = y;
    return true;
  }
  function aimEnd(ok) {
    if (aimer?.kind !== 'mouse') return;
    syncAim(); aimer = null;
    if (ok && drawing()) release(); else R.cancel();
  }
  /** นิ้วลากจากปุ่มพุ่ง : เกิน 18 px = เล็งเอง · ลากกลับมาในวง = เขตยกเลิก */
  function drag(dx, dy) {
    if (m.guns?.touch.drag(dx, dy)) return;
    if (grip !== 'throw' || !drawing() || (!aimer && Math.hypot(dx, dy) < AIM.drag.start)) return;
    aimer ??= { kind: 'touch', cancel: false, p: null };
    aimer.dx = dx; aimer.dy = dy;
  }
  /** ทุกเฟรม : แปลงนิ้ว/เมาส์เป็นจุดดิบบนพื้นส่งให้กติกา (ตัวเราเดินช้า ๆ กล้องหมุนได้ จุดจึงต้องคำนวณซ้ำ) · ไม่มีใครเล็ง = พุ่งไปข้างหน้า */
  function syncAim() {
    if (!drawing()) { aimer = null; return; }
    if (!aimer) { if (grip === 'throw' && R.arm.aiming) R.aim(forwardPoint(hero.at, hero.yaw, AIM.r1), 'fwd'); return; }
    if (aimer.kind === 'mouse') { const p = pick(aimer.x, aimer.y); if (p) aimer.p = p; R.aim(aimer.p, 'aim'); return; }
    const p = dragPoint(hero.at, v.cam.yaw, aimer.dx, aimer.dy);
    aimer.cancel = !p; if (p) aimer.p = p;
    R.aim(aimer.p, 'aim', aimer.cancel);
  }
  /** คำบอกครั้งแรก (จำในเซฟ) : บทสอนจบแล้วและหอกพร้อม */
  function tellAim(dt) {
    if (R.weapon === THROW_ID) return tellThrow(dt);
    if (box.aimTold || !R.state.taught || R.weapon !== 'spear' || R.spear.state !== 'ready' || hero.tense || R.sitting || hud.picking()) return;
    box.aimTold = true; hud.say(v.coarse ? AIM_TEXT.touch : m.ui ? AIM_TEXT.play : AIM_TEXT.mouse);
  }
  /** ถือหินครั้งแรกในทุ่ง : บอกวิธีปาหนึ่งครั้ง (จำในเซฟ) */
  function tellThrow(dt) {
    if (box.throwTold || hud.picking() || (toldIn += dt) < THROW_VIEW.tellAfter) return;
    box.throwTold = true; hud.say(v.coarse ? THROW_TEXT.touch : THROW_TEXT.mouse);
  }
  /** แตะตัวสัตว์ในระยะ = เลือกเป้า ไม่เดินเข้าหา */
  function tap(x, y) {
    const h = near(x, y); if (!inReach(h)) return false;
    m.tap.clear(); R.choose(h.id);
    return true;
  }

  /* ---------- ตัวเรา ---------- */
  /** จุดที่กล้องเลื่อนไปทาง : เป้าที่เล็ง (เล็งเอง = ส่วนหนึ่งของระยะไปจุดเล็ง) · ตกปลา = ทุ่น · กองไฟ */
  function focusOf(a, fishing, atFire) {
    const s = R.arm, L = drawing() && s.aiming && !s.cancel ? s.land ?? aimer?.p : null;
    if (a) return { x: a.x, z: a.z };
    if (L) { const d = dist(L, hero.at) || 1, k = (aimer?.kind === 'touch' ? AIM.camTouch : AIM.cam) * Math.min(1, d / AIM.r1) / d; return { x: hero.at.x + (L.x - hero.at.x) * k, z: hero.at.z + (L.z - hero.at.z) * k }; }
    return fishing ? { x: F.state.bobber.x, z: F.state.bobber.z } : atFire ? S.camp : null;
  }
  function pose() {
    syncAim();
    if (drawing() && hud.picking()) disarm();   // เปิดกระเป๋า/เมนูระหว่างเล็ง = ยกเลิก
    const s = R.arm, d = drawing(), a = d && !s.aiming ? R.herd.find((h) => h.id === s.id) : null;
    const cooking = C.state.mode === 'cook', atFire = C.state.mode !== 'idle' || R.sitting;
    const face = d && !s.cancel ? a ?? aimer?.p ?? s.land : null;   // ตัวเราหันหาจุดที่เล็ง
    hero.seat = R.sitting ? S.sit : m.ui?.pose.seat() ?? null;
    hero.crouch((sneaking || cooking || m.guns?.kneel()) && !hero.busy && !R.sitting);
    if (cooking && !R.sitting) hero.yaw = Math.atan2(S.camp.x - hero.at.x, S.camp.z - hero.at.z);
    hero.aim(d && !s.cancel ? s.draw : null, face && dist(face, hero.at) > 0.05 ? Math.atan2(face.x - hero.at.x, face.z - hero.at.z) : hero.yaw);
    const fishing = F.state.mode !== 'idle';
    const afraid = threatened(); if (afraid && !scared) alarm(); scared = afraid;
    hero.tense = !!R.hunted?.(hero.at) || isDead(g);   // กำลังถูกล่า : แรงไม่ฟื้น กล้องอยู่กลางตัวให้เห็นรอบทิศ
    v.cam.ahead = hero.tense ? 0 : WILD.ahead; v.cam.focus = m.guns?.focus() ?? focusOf(a, fishing, atFire); v.cam.close = atFire ? COOK_VIEW.close : fishing ? WILD.close.fish : aimer?.kind === 'touch' && innerWidth < innerHeight ? AIM.tall : d && aimer?.kind !== 'mouse' ? WILD.close.draw : hero.tense ? (innerWidth < innerHeight ? THREAT_VIEW.camTall : THREAT_VIEW.camClose) : 1;
  }
  function event(e) {
    if (e.type === 'throw') { hero.throwSpear(); m.sound.play(...WEAPONS[e.weapon ?? 'spear'].sound); }
    if (e.type === 'spear-land') { v.burst({ x: e.x, y: S.footY(e.x, e.z), z: e.z }, e.hit ? WILD.puff : WILD.soil, e.hit ? 12 : 6); m.sound.play(e.hit ? 'find' : 'soil'); }
    hand.event(e); fight?.event(e);
    if (e.type === 'splash') { S.stream.splash(e.x, e.z, e.power); m.sound.play('splash', Math.min(1, 0.4 + e.power)); }
    if (e.type === 'bite') m.sound.play('pop');
    if (e.type === 'cook-menu') cookMenu(g, hud, C);
    playCook(m.sound, e);
    for (const view of views) view.event?.(e);
  }
  return {
    offer, down, up, tap, event,
    /** ปุ่มเดียวของมือถือ : เริ่มง้างเพื่อเล็ง · คลิกซ้าย : ตีหรือฟัน → true = มีอาวุธให้ใช้ */
    throwDown: () => (m.guns?.held() ? m.guns.touch.down() : armed() && down({ kind: 'throw' })),
    swing() { const o = R.offerMelee() ?? R.offerAir(); return !!o && !hero.busy && down({ ...o, at: hero.at }); },
    select: hand.select, disarm, drag, aimBegin, aimMove, aimEnd,
    over: (x, y) => inReach(near(x, y)),
    holding: () => !!grip || !!aimer || !!m.guns?.aiming(),
    /** กำลังตกปลาหรือย่าง : ซ่อนลูกศรนำทาง */
    quiet: () => hero.tense || R.sitting || F.state.mode !== 'idle' || C.state.mode !== 'idle',
    note: () => (!hero.tense && !R.sitting && F.state.mode === 'idle' && R.arm.state !== 'flight' ? (drawing() ? null : cookNote(R)) ?? R.tutorial()?.text ?? null : null),
    /** กดย่างอยู่ = ยืนนิ่ง (ง้างหอกเดินช้า ๆ ได้ : pace) · นั่งอยู่แล้วบังคับเดินหรือขึ้นขี่ = ลุก */
    steer(dir) {
      if (grip === 'cook') return STILL;
      if (g.ride || Math.hypot(dir.x, dir.z) > 0.05) R.sitting = false;
      return dir;
    },
    /** ตัวคูณความเร็วจากการย่องและการเล็ง : ช้าลงเพราะย่อหรือง้างหอก ไม่เกี่ยวกับแรง */
    pace() { running = m.vit.running(); sneaking = (R.covered(hero.at) || low()) && !running && !g.ride; if (running) m.guns?.running(); return Math.min(sneaking ? HUNT_GRASS.slow : 1, drawing() ? AIM.slow : 1, m.guns?.pace() ?? 1); },
    context: (dir) => ({ low: low(), moving: Math.hypot(dir.x, dir.z) > 0.05 && !hero.busy, running, ride: !!g.ride, busy: !!hero.busy, work: hero.busy?.offer.kind, panel: hud.picking(), screen: onScreen(), camYaw: v.cam.yaw }),
    update(dt, t) {
      const near = 1 - dist(hero.at, S.camp) / COOK_VIEW.hear;
      if (R.campLit && near > 0 && Math.random() < dt * 6) m.sound.play('crack', near * near * (0.3 + Math.random() * 0.6) + 0.002);
      pose(); tellAim(dt); for (const view of views) view.update(dt, t);
      fight?.update(dt);   // หลังปืน : ปืนคืนทิศตัวเป็นว่างทุกเฟรมที่ไม่ได้เล็ง
    },
  };
}
