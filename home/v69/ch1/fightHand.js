// fightHand.js — มือของผู้เล่นตอนสู้กับคน : ตี (X คลิก ปุ่มหลัก) กัน (C) ถอยหลบ (V) · หันหาเขาเองตอนยืน · ปุ่มสองปุ่มบนจอสัมผัส
// กติกาอยู่ใน fightRules.js (m.rules.foe) · สร้างใน huntingInput.js → m.fight
import { MELEE } from '../configWeapons.js';
import { advance } from '../heroMove.js';
import { ICON } from '../play/playIcons.js';
import { ARMS, BRAWL, FIGHT_VIEW as V, FOE_BODY, FOE_TEXT as T, GUARD, clipOf } from './configFoe.js';
import { CLUB } from './configClub.js';
import { isDead, isWeak } from './woundRules.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), yawTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z), STEP = 0.06;

/** ปุ่มกันกับถอยหลบบนจอสัมผัส */
function createButtons(list) {
  const box = document.createElement('div'); box.id = 'p-fight'; box.hidden = true;
  for (const [name, icon, go] of list) {
    const b = document.createElement('button'); b.type = 'button'; b.tabIndex = -1; b.id = `p-${icon}`; b.innerHTML = ICON[icon]; b.setAttribute('aria-label', name);
    b.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); go(); }); box.append(b);
  }
  (document.getElementById('play') ?? document.body).append(box);
  return (on) => { if (box.hidden === on) box.hidden = !on; };
}

/** → { hot(), close() = เขาอยู่ในระยะเอื้อม, offer(), strike(), guard(), dodge(), click(), update(dt), event(e) } | null = แผนที่นี้ไม่มีศัตรู */
export function createFightHand(m) {
  const { g, hero, hud, rules: { foe } } = m;
  if (!foe) return null;
  const st = { turn: 0, slide: null, wait: 0, mine: false, told: false, was: false, calm: 0 }, him = foe.body;
  let buttons = null;
  hero.prepareFight();
  const able = () => !g.ride && !m.shut() && !hero.locked && !isDead(g) && !m.live?.holding();
  /** สัตว์ร้ายถึงตัวแล้วแต่เขายังอยู่นอกระยะมือ : ปุ่มตีเป็นของสัตว์ */
  const beast = () => m.rules.threatened(hero.at) && dist(him, hero.at) > ARMS[foe.arm()].range + FOE_BODY.radius;
  const hot = () => able() && foe.hot(hero.at), close = () => foe.alive() && dist(him, hero.at) <= V.near;
  /** ท่าก่อนหน้าออกแรงไปแล้ว = ตัดไปท่าใหม่ได้ */
  const ready = () => able() && (!hero.busy || (hero.busy.fight && hero.busy.hit));
  function begin(name, opts) {
    hero.cancel(); m.tap.clear();
    if (!hero.act(name, opts)) return false;
    hero.busy.fight = true; return true;
  }
  const aid = () => { if (dist(him, hero.at) <= V.aid) hero.yaw = yawTo(hero.at, him); };

  function strike() {
    if (beast()) return !!m.live?.swing();
    const id = foe.arm(); if (!ready() || st.calm > 0 || !(hot() || close() || id === CLUB)) return false;
    const A = ARMS[id], clip = A.clips[st.turn++ % A.clips.length]; aid(); foe.drop(); m.sound.play('myHeave', 0.9);
    const k = foe.wind(), land = () => m.play(foe.strike(id, hero.at, hero.yaw, k), hero.at);
    if (!begin(clip, { onHit: land, tool: A.tool ?? (id === 'bare' ? null : MELEE.grip) })) land();
    else if (id === 'bare') hero.busy.offer.fist = 1;
    return true;
  }
  function guard() {
    if (!ready() || !(hot() || close())) return;
    aid(); if (foe.guard(hero.yaw) && begin(clipOf('guard', foe.arm()), { tool: ARMS[foe.arm()].tool ?? (foe.arm() === 'bare' ? null : MELEE.grip) })) { hero.busy.hit = true; m.sound.play('wear', 0.6); }
  }
  function dodge() {
    if (!ready() || st.wait > 0 || !(hot() || close()) || !foe.dodge()) return;
    aid(); m.sound.play('wear', 0.6); const d = dist(him, hero.at) || 1;
    st.slide = { x: (hero.at.x - him.x) / d, z: (hero.at.z - him.z) / d, t: 0 }; st.wait = GUARD.dodge.wait;
    begin(clipOf('dodge', foe.arm()), { tool: ARMS[foe.arm()].tool }); m.sound.play('soil', 0.5);
  }
  const eased = (t) => { const k = Math.min(1, t / GUARD.dodge.secs); return GUARD.dodge.dist * (1 - (1 - k) ** 2); };
  function slide(dt) {
    const s = st.slide; if (!s) return;
    const before = eased(s.t); s.t += dt; advance(hero.at, s, eased(s.t) - before, m.collide, STEP);
    if (s.t >= GUARD.dodge.secs) st.slide = null;
  }
  /** ยืนอยู่ : หันหน้าหาเขาไว้เสมอ · เดินหรือเล็งปืน = ปล่อย */
  function lock(on) {
    const hold = on && hero.pace < 0.1 && dist(him, hero.at) <= V.lock;
    if (hold) { hero.face = yawTo(hero.at, him); st.mine = true; } else if (st.mine) { if (!m.guns?.aiming()) hero.face = null; st.mine = false; }
  }
  return {
    /** ปุ่มหลักเป็นของการสู้ : กำลังสู้ หรือเพิ่งจบ (กดรัวอยู่ไม่ไปฟันคนยอมแพ้และไม่เปิดลังเอง) */
    owns: () => !beast() && (hot() || st.calm > 0), hot, close, strike, guard, dodge, offer: () => ({ kind: BRAWL, anim: null, label: T.strike, at: hero.at }),
    /** คลิกซ้าย : ตีเมื่อกำลังสู้ · true = รับคลิกไว้แล้ว */
    click() { if (!hot() || beast()) return false; strike(); return true; },
    update(dt) {
      const on = hot(); st.wait -= dt;
      hero.stance = on && !isWeak(g) ? clipOf('stand', foe.arm()) : null; lock(on); slide(dt);
      buttons ??= createButtons([[T.guard, 'guard', guard], [T.dodge, 'dodge', dodge]]); buttons(on && document.body.dataset.play === 'touch');
      if (on && !st.was) { m.ui?.pose.rise(); m.rules.sitting = false; }
      if (on && !st.told) { st.told = true; st.tell = V.tell; }
      if (st.tell > 0 && (st.tell -= dt) <= 0) hud.say(document.body.dataset.play === 'touch' ? T.keysTouch : T.keysMouse);
      st.calm = on ? 0 : st.was ? V.calm : st.calm - dt; st.was = on;
    },
    event(e) {
      if (e.type === 'hurt') { st.slide = null; if (e.kind !== 'braced') foe.drop(); }
      if (e.type === BRAWL) { m.sound.play('whoosh', e.hit ? 0.5 : 0.9); if (e.hit) m.sound.play(ARMS[e.arm].sound); }
      if (e.type === 'parry') m.sound.play(e.armed ? 'block' : 'thud', 0.9);
    },
  };
}
