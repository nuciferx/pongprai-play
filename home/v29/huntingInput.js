// huntingInput.js — มือของผู้เล่นในทุ่งรอยเท้า : ปุ่มเดียวใช้ทั้งหอก เบ็ด ย่างอาหาร และตีประชิด (แทง ฟัน ตวัด · กดครั้งเดียว) · แตะเลือกสัตว์ · ท่าย่อ ง้าง พุ่ง · เลือกอาวุธ · ไม่รู้จัก Three
// siteMain.js เรียกผ่าน m.live = { steer pace context offer note holding down up tap over event update } (SITE.live(m))
import { COOK_TEXT, COOK_VIEW } from './configCooking.js';
import { HUNT_TEXT, SPEAR } from './configHuntPlay.js';
import { HUNT_GRASS, WILD } from './configHunting.js';
import { cookMenu, cookNote, playCook } from './cookingMenu.js';
import { createMeleeHand } from './huntingMeleeHand.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const STILL = Object.freeze({ x: 0, z: 0 });
const PICKUP = ['carcass', 'spear'], HOLD = ['throw', 'fish', 'cook'];

/** views = [{ update(dt, t) }] ภาพที่ต้องรู้จักตัวเรา สร้างใน huntingSite.js */
export function createHuntInput(m, views) {
  const { g, S, v, hero, hud, rules: R } = m, F = R.fishing, C = R.cooking;
  const hand = createMeleeHand(m);
  let grip = null, sneaking = false, running = false;                    // grip = ใครครองปุ่มอยู่ : 'throw' | 'fish' | 'cook' | null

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
  const drawing = () => R.spear.state === 'draw';

  /* ---------- ปุ่ม ---------- */
  const withAlt = (o, base) => ({ ...o, at: hero.at, alt: base && !base.alt && !base.stop ? base : undefined });
  /** นั่งอยู่ : ย่างหรือกินจากที่นั่งได้ · ไม่มีอะไรให้ย่าง = ลุกขึ้น */
  function seated() {
    const o = C.offer(S.camp);
    if (o.alt || C.state.mode !== 'idle') return { ...o, hint: o.hint ?? COOK_TEXT.hintStand };
    return { kind: 'stand', anim: null, label: COOK_TEXT.stand, at: hero.at, alt: { kind: 'cookMenu', label: COOK_TEXT.open, anim: null } };
  }
  /** ลำดับ : กำลังตก/ย่าง/ง้าง → เก็บซากหรือหอก → ของป่า → กองไฟ → อาวุธ (ตีประชิด · พุ่ง) → ตกปลา → ฟันลม → อย่างอื่น */
  function offer(base) {
    if (F.state.mode !== 'idle') return { ...F.offer(hero.at), at: hero.at };
    if (R.sitting) return seated();
    const cook = C.offer(hero.at); if (cook && C.state.mode !== 'idle') return cook;
    const spear = R.offerThrow(), fish = F.offer(hero.at), melee = R.offerMelee();
    if (spear?.held) return { ...spear, at: hero.at };
    if (base && PICKUP.includes(base.kind)) return dist(hero.at, base.at) <= SPEAR.pick ? base : null;
    if (base?.kind === 'find') return base;
    if (base?.kind === 'sit' && dist(hero.at, S.sit) < dist(hero.at, S.camp)) return base;
    if (cook) return cook;
    if (melee) return withAlt(melee, base);
    if (spear) return withAlt({ ...spear, hint: R.tutorial() ? HUNT_TEXT.hold : null }, base);
    if (fish?.ok) return withAlt(fish, base);
    const air = R.offerAir();
    return base ?? (air && { ...air, at: hero.at }) ?? (fish && { ...fish, at: hero.at, stop: fish.hint });
  }
  /** กดลง · true = รับไว้แล้ว ห้ามส่งต่อเป็นงานปกติ */
  function down(o) {
    if (grip) return true;
    if (o?.kind === 'melee') return hand.swing(o);
    if (!HOLD.includes(o?.kind)) return false;
    if (hero.busy) return true;
    m.tap.clear(); grip = o.kind;
    if (grip === 'throw') R.down(); else if (grip === 'cook') C.down(); else F.down(hero.at);
    return true;
  }
  /** ปล่อยปุ่ม · ok = false เมื่อหลุดมือ (สลับหน้าต่าง นิ้วถูกตัด) → ไม่พุ่ง */
  function up(ok) {
    const was = grip; grip = null;
    if (was === 'fish') return ok ? F.up() : F.cancel();
    if (was === 'cook') return C.up(ok);
    if (was !== 'throw') return;
    if (!ok) return R.cancel();
    const events = R.up(hero.at); if (events.length) m.play(events, hero.at);
  }
  /** แตะตัวสัตว์ในระยะ = เลือกเป้า ไม่เดินเข้าหา */
  function tap(x, y) {
    const h = near(x, y); if (!inReach(h)) return false;
    m.tap.clear(); R.choose(h.id);
    return true;
  }

  /* ---------- ตัวเรา ---------- */
  function pose() {
    const s = R.spear, a = drawing() && R.herd.find((h) => h.id === s.id);
    const cooking = C.state.mode === 'cook', atFire = C.state.mode !== 'idle' || R.sitting;
    hero.seat = R.sitting ? S.sit : null;
    hero.crouch((sneaking || cooking) && !hero.busy && !R.sitting);
    if (cooking && !R.sitting) hero.yaw = Math.atan2(S.camp.x - hero.at.x, S.camp.z - hero.at.z);
    hero.aim(a ? s.draw : null, a ? Math.atan2(a.x - hero.at.x, a.z - hero.at.z) : hero.yaw);
    const fishing = F.state.mode !== 'idle';
    v.cam.ahead = WILD.ahead; v.cam.focus = a ? { x: a.x, z: a.z } : fishing ? { x: F.state.bobber.x, z: F.state.bobber.z } : atFire ? S.camp : null; v.cam.close = atFire ? COOK_VIEW.close : fishing ? WILD.close.fish : drawing() ? WILD.close.draw : 1;
  }
  function event(e) {
    if (e.type === 'throw') { hero.throwSpear(); m.sound.play('cut'); }
    if (e.type === 'spear-land') { v.burst({ x: e.x, y: S.footY(e.x, e.z), z: e.z }, e.hit ? WILD.puff : WILD.soil, e.hit ? 12 : 6); m.sound.play(e.hit ? 'find' : 'soil'); }
    hand.event(e);
    if (e.type === 'splash') { S.stream.splash(e.x, e.z, e.power); m.sound.play('splash', Math.min(1, 0.4 + e.power)); }
    if (e.type === 'bite') m.sound.play('pop');
    if (e.type === 'cook-menu') cookMenu(g, hud, C);
    playCook(m.sound, e);
  }
  return {
    offer, down, up, tap, event, select: hand.select,
    over: (x, y) => inReach(near(x, y)),
    holding: () => !!grip,
    /** กำลังตกปลาหรือย่าง : ซ่อนลูกศรนำทาง */
    quiet: () => R.sitting || F.state.mode !== 'idle' || C.state.mode !== 'idle',
    note: () => (!R.sitting && F.state.mode === 'idle' && R.spear.state !== 'flight' ? (drawing() ? null : cookNote(R)) ?? R.tutorial()?.text ?? null : null),
    /** ง้างหรือกดย่างอยู่ = ยืนนิ่ง · นั่งอยู่แล้วบังคับเดินหรือขึ้นขี่ = ลุก */
    steer(dir) {
      if (drawing() || grip === 'cook') return STILL;
      if (g.ride || Math.hypot(dir.x, dir.z) > 0.05) R.sitting = false;
      return dir;
    },
    /** ตัวคูณความเร็วจากการย่อง : ช้าลงเพราะย่อ ไม่เกี่ยวกับแรง */
    pace() { running = m.vit.running(); sneaking = R.covered(hero.at) && !running && !g.ride; return sneaking ? HUNT_GRASS.slow : 1; },
    context: (dir) => ({ moving: Math.hypot(dir.x, dir.z) > 0.05 && !hero.busy, running, ride: !!g.ride, busy: !!hero.busy, panel: hud.picking(), screen: onScreen(), camYaw: v.cam.yaw }),
    update(dt, t) {
      const near = 1 - dist(hero.at, S.camp) / COOK_VIEW.hear;
      if (near > 0 && Math.random() < dt * 6) m.sound.play('crack', near * near * (0.3 + Math.random() * 0.6) + 0.002);
      pose(); for (const view of views) view.update(dt, t);
    },
  };
}
