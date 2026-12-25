// placeView.js — เลือกจุดวาง : เงาเขียว/แดงตามเมาส์หรือหน้าตัวเรา หมุน ยกเลิก และปุ่มวาง · ไม่แก้สถานะเกม (วางจริงใน placeRules.js)
import { CRAFT_EVENT } from './configCraft.js';
import { PLACE, PLACE_ACT, PLACE_EVENT, PLACE_TEXT as T, PLACE_VIEW as VIEW } from './configPlace.js';
import { ghostModel } from './placeModels.js';
import { createPlaceInput, groundAt } from './placeInput.js';
import { clampSpot, findSpot, frontSpot, placeBlocked, placeOffer } from './placeRules.js';
import { createPlacedView } from './placedView.js';

const WALK = 0.05;   // ตัวเราขยับเกินนี้ = เดินแล้ว เงากลับมาอยู่หน้าตัว
const near = (a, b, d) => Math.hypot(a.x - b.x, a.z - b.z) < d;

/** m.place = { active(), offer(), turn(), cancel() → true = มีอะไรให้ยกเลิก } ให้ siteMain.js เรียก */
export function createPlaceView(m) {
  const { g, S, v, hero, hud, foot } = m, placed = createPlacedView(m);
  let now = null;   // { kind, recipe, yaw, spot, ghost, stood, offer, wait } กำลังเลือกจุด
  const acting = () => hero.busy?.offer.kind === PLACE_ACT.here;

  function begin({ kind, recipe }) {
    const why = placeBlocked(g, S, kind) ?? (hero.busy || g.ride || m.live?.quiet?.() ? T.busy : null);
    if (why) { hud.say(why); m.sound.play('no'); return; }
    end(); m.tap.clear();
    const mine = now = { kind, recipe, yaw: hero.yaw + Math.PI, spot: findSpot(g, S, kind, hero.at, hero.yaw), ghost: null, stood: { ...hero.at }, offer: null, wait: 0 };
    input.mouse = null; check(); hud.placing(true);
    ghostModel(kind).then((ghost) => { if (now === mine) { mine.ghost = ghost; v.scene.add(ghost.root); draw(); } });
  }
  function end() {
    if (now?.ghost) v.scene.remove(now.ghost.root);
    now = null; hud.placing(false);
  }
  function cancel() {
    if (!now) return false;
    if (acting()) { if (hero.busy.hit) return true; hero.cancel(); }
    end(); hud.say(T.stop);
    return true;
  }
  function turn() { if (now && !acting()) { now.yaw += PLACE.turn * Math.PI / 180; check(); } }

  function check() {
    now.wait = VIEW.every;
    now.offer = { ...placeOffer(g, S, { ...now, at: hero.at }), hint: input.touch ? T.touch : T.mouse };
  }
  function move(p) {
    if (near(p, now.spot, 1e-3)) return;
    now.spot = p; check();
  }
  /** จุดของเงาเฟรมนี้ : ใต้เมาส์ · ไม่มีเมาส์ = อยู่ที่เดิมจนเดิน แล้วจึงย้ายมาหน้าตัว */
  function follow() {
    const p = input.mouse && groundAt(v, foot, input.mouse.x, input.mouse.y);
    if (p) return move(clampSpot(now.kind, p, hero.at, hero.yaw));
    if (near(hero.at, now.stood, WALK)) return;
    now.stood = { ...hero.at }; move(frontSpot(now.kind, hero.at, hero.yaw));
  }
  function draw() {
    const { ghost, spot, yaw, offer } = now;
    if (!ghost) return;
    ghost.root.position.set(spot.x, foot(spot.x, spot.z) + VIEW.lift, spot.z); ghost.root.rotation.y = yaw; ghost.tint(!offer.stop);
  }
  const input = createPlaceInput(v, { active: () => !!now, cancel });
  m.place = { active: () => !!now, offer: () => now?.offer ?? null, turn, cancel };
  return {
    update(dt) {
      placed.update();
      if (!now) return;
      if (hud.picking() || m.leaving) { cancel(); return; }
      if (!acting()) { follow(); if ((now.wait -= dt) <= 0) check(); }
      draw();
    },
    event(e) {
      if (e.type === CRAFT_EVENT.place) begin(e);
      if (e.type === PLACE_EVENT.placed || (now && e.type === 'down')) end();
    },
    /** คอม : คลิกพื้น = วางตรงนั้น · มือถือ : แตะพื้น = ย้ายเงา */
    tap(x, y) {
      if (!now) return false;
      if (acting()) return true;
      const p = groundAt(v, foot, x, y); if (p) move(clampSpot(now.kind, p, hero.at, hero.yaw));
      now.stood = { ...hero.at };
      if (!input.touch) m.press(now.offer);
      return true;
    },
  };
}
