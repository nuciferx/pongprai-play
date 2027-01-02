// gunPlay.js — มือของผู้เล่นตอนถืออาวุธยิง (ปุ่มแยกจากหอก) : คอม ปืนสั้น ลูกซอง หน้าไม้ = ขวาค้างเล็ง ซ้ายยิง · ธนู = ซ้ายค้างง้าง ปล่อยยิง ขวายกเลิก
// มือถือ = ลากจากปุ่มเพื่อเล็งหรือง้าง ปล่อยเพื่อยิง ลากกลับมาที่ปุ่มเพื่อยกเลิก แตะปุ่มเพื่อบรรจุ · กติกาอยู่ใน gunRules.js · huntingSite.js สร้างเป็น m.guns
import { AIM } from '../configAim.js';
import { dragPoint } from '../huntingAim.js';
import { createGroundPicker } from '../huntingAimView.js';
import { BOW, CROSSBOW, GUNS, GUN_TEXT as T, SHOT } from './configGuns.js';
import { createGunAim } from './gunAimView.js';
import { createGunFx } from './gunFx.js';
import { createGunHud } from './gunHud.js';
import { createGunModels } from './gunModel.js';
import { createGunMotion } from './gunMotion.js';
import { createGunPose } from './gunPose.js';

const LEFT = 1, RIGHT = 2, RAISE = 0.17, LINGER = 0.5, TELL = 1.2, KNEEL = Object.freeze(['foot', 'pull']), SHOTS = Object.freeze({ pistol: 'gunPistol', shotgun: 'gunShotgun', bow: 'bowShot', crossbow: 'xbowShot' });
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** free() = มือว่าง (ไม่ตกปลา ย่าง นั่ง) */
export function createGunPlay(m, free) {
  const { v, S, hero, g } = m, G = m.rules.guns, pick = createGroundPicker(v, S), pose = createGunPose(hero), models = createGunModels(pose.mount, (s) => pose.hands[s].p), motion = createGunMotion(), fx = createGunFx(m, pose.mount, models), aimView = createGunAim(m), hud = createGunHud(() => tap()), box = g.sites[S.id];
  hero.overlay = pose;
  let src = null, raise = -1, linger = 0, last = null, told = 0, frame = null;   // src = ใครเล็งอยู่ { touch, x, y, hold, fresh } · raise = วินาทีก่อนลั่นไก (ยิงโดยไม่ได้เล็งไว้)
  const view = () => G.view(), can = () => !!view() && !hero.busy && !g.ride && !hero.sit && !m.leaving && !m.shut() && free();
  const away = () => (last ? dist(last, hero.at) : 0);

  /* ---------- ชี้และเหนี่ยวไก ---------- */
  function mark() {
    if (!src) return;
    if (!src.touch) { last = pick(src.x, src.y) ?? last; src.off = false; return; }
    const p = dragPoint(hero.at, v.cam.yaw, src.dx, src.dy), k = GUNS[view().id].range / AIM.r1; src.off = !p;
    if (p) last = { x: hero.at.x + (p.x - hero.at.x) * k, z: hero.at.z + (p.z - hero.at.z) * k };
  }
  function raiseUp() { if (src?.off) { G.letGo(); return false; } const ok = G.begin(!!src?.fresh); if (src) src.fresh = false; return ok; }
  /** กดยิง : ยกปืนอยู่แล้วลั่นเลย ไม่งั้นยกขึ้นก่อนเสี้ยววินาที */
  function pull() {
    mark(); G.point(last, hero.yaw);
    if (view().aiming) { G.fire(); linger = LINGER; return; }
    if (!view().loaded || view().step) { G.fire(); return; }
    if (raiseUp()) { raise = RAISE; linger = RAISE + LINGER; }
  }
  function drop() { src = null; if (linger <= 0) G.letGo(); }

  /* ---------- เมาส์ ---------- */
  function mouse(e) {
    const bow = view().id === BOW, left = e.button === 0;
    if (!can() || (left && !m.ui && !view().aiming && m.tap.over(e.clientX, e.clientY))) return null;
    let was = e.buttons || (left ? LEFT : RIGHT); m.tap.clear();
    src = { x: e.clientX, y: e.clientY, hold: bow ? left : !left, fresh: true }; if (left && !bow) pull();
    return {
      keep: (buttons) => !!src && !bow && !!(buttons & (LEFT | RIGHT)),
      move(ev) {
        if (!src || !can()) return;
        const now = ev.buttons, down = now & ~was; was = now; src.x = ev.clientX; src.y = ev.clientY;
        if (bow) { if (down & RIGHT) { G.letGo(); src = null; } return; }
        src.hold = !!(now & RIGHT); if (down & LEFT) pull();
      },
      up(ok) { if (bow && src && ok) { mark(); G.point(last, hero.yaw); G.fire(); } drop(); },
    };
  }
  /* ---------- มือถือ ---------- */
  const touch = { down() { if (!can()) return false; m.tap.clear(); src = { touch: true, dx: 0, dy: 0, hold: true, off: true, fresh: true }; return true; }, drag(dx, dy) { if (!src?.touch) return false; src.dx = dx; src.dy = dy; return true; },
    up(ok) { if (!src?.touch) return false; mark(); if (ok && !src.off && can()) { G.point(last, hero.yaw); G.fire(); linger = LINGER; } drop(); return true; } };
  /** R หรือแตะปุ่ม · quiet = มีงานอื่นรอปุ่มนี้อยู่ ไม่ต้องบอกว่าหมด → true = ใช้ปุ่มไปแล้ว */
  function reload(quiet = false) {
    if (!can()) return false;
    if (G.reload()) return true;
    const s = view(); if (quiet || s.step || s.loaded >= s.cap || s.reserve > 0) return false;
    m.hud.say(T.none[s.id]); return true;
  }
  function tap() { if (!view()) return false; if (!reload()) m.hud.say((v.coarse ? T.touch : T.mouse)[view().id]); return true; }

  /* ---------- ทุกเฟรม ---------- */
  function aim(dt) {
    if (!can()) { if (view()) G.cancel(); src = null; raise = -1; linger = 0; return; }
    mark(); if (last) G.point(last, hero.yaw);
    if (src?.hold && !view().aiming && raise < 0) raiseUp(); if (src?.off) G.letGo();
    if (raise >= 0 && (raise -= dt) < 0) { raise = -1; G.fire(); }
    if (linger > 0 && (linger -= dt) <= 0 && !src?.hold) G.letGo();
  }
  function teach(dt, s) {
    if (!s || box.gunTold?.[s.id]) { told = 0; return; }
    if ((told += dt) < TELL || m.hud.picking()) return;
    (box.gunTold ??= {})[s.id] = 1; m.hud.say((v.coarse ? T.touch : T.mouse)[s.id]);
  }
  /** ปลายกระบอกก้มหาจุดที่ชี้ · ธนูเงยตามวิถีโค้ง */
  const dip = (s) => { const d = Math.max(1, s.shape.away); return s.id === BOW ? -Math.atan((4 * s.shape.arc - SHOT.hand) / d) * 57.3 : Math.min(9, Math.atan((SHOT.hand - SHOT.aimUp) / Math.max(1, away())) * 57.3); };
  function update(dt) {
    aim(dt);
    const s = can() ? view() : null; teach(dt, s);
    hero.face = s?.aiming ? s.yaw : null; pose.set(s?.id, null); models.show(s?.id ?? (pose.shown() ? frame?.id : null));
    if (s) { const f = motion.update(s, dt); frame = { id: s.id, ...f, sway: s.shape ? s.shape.yaw - s.yaw : 0, dip: s.shape ? dip(s) : 0 }; pose.set(s.id, frame); }
    if (frame) models.update(frame);
    aimView(hero.at, s?.shape ?? null, away()); hud(s); fx.update(dt);
  }
  function event(e) {
    if (e.type === 'gun-shot') { motion.shot(e.id); m.sound.play(SHOTS[e.id]); }
    if (e.type === 'gun-dry') { m.sound.play('gunDry'); if (!view()?.step) m.hud.say(T.none[e.id]); }
    if (e.type === 'gun-hit') m.sound.play('thud', 0.8);
    if (e.type === 'shaft-land') m.sound.play(e.on === 'tree' ? 'stuck' : 'soil', 0.6);
    fx.event(e);
  }
  return {
    update, event, mouse, touch, reload, tap,
    held: () => !!view(), aiming: () => !!view()?.aiming || !!src, cancel() { src = null; raise = -1; linger = 0; G.cancel(); },
    /** ลูกซองกับปืนสั้นเดินบรรจุได้ วิ่งไม่ได้ · หน้าไม้ขึ้นสายต้องอยู่กับที่ */
    pace: () => G.pace(), kneel: () => view()?.id === CROSSBOW && KNEEL.includes(view().step?.id), running: () => { if (view()?.step) G.pause(); },
    /** กล้องเลื่อนไปทางที่เล็ง */
    focus() { const s = view(); if (!s?.aiming || !last) return null; const d = away() || 1, k = ((src?.touch ? AIM.camTouch * 0.5 : AIM.cam) * Math.min(1, d / AIM.r1)) / d; return { x: hero.at.x + (last.x - hero.at.x) * k, z: hero.at.z + (last.z - hero.at.z) * k }; },
  };
}
