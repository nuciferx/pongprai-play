// playUi.js — หน้าจอเล่นของบทที่ 1 : ประกอบวงแหวน วงโคจร เข็มทิศ คำข้างของ วงล้อ ปุ่มมือถือ ห่อผ้า แผนที่ และการ์ดพัก เข้ากับเวทีของ siteMain.js
// ไม่มีกติกาเกมในนี้ : ทำทุกอย่างผ่านทางเดิม (m.press m.play startRecipe eat) · เกมเดิม (ไร่ ป่า) ไม่สร้างตัวนี้ ใช้ hud.js เหมือนเดิม
import { BRAWL } from '../ch1/configFoe.js';
import { BAG_CARD, MAP_CARD, PAGE_CARDS } from '../ch1/configKeys.js';
import { startRecipe } from '../ch1/craftPart.js';
import { pinOffer, togglePin } from '../ch1/craftRules.js';
import { CRAFT_EVENT } from '../ch1/configCraft.js';
import { eatRows } from '../ch1/eatRules.js';
import { standAt } from '../ch1/reachRules.js';
import { recipeOf } from '../ch1/craftRules.js';
import { hasTorch, torchLit } from '../ch1/torchRules.js';
import { VITAL } from '../config.js';
import { eat, weight } from '../vitals.js';
import { BUNDLE_TEXT } from './configBundle.js';
import { ARROW_DAYS, ASK_LEAVE, ME_CARD, KEY_TEXT as K, PLAY_TEXT as T, TOUCH, WHEEL, WORDS, ZOOM } from './configPlay.js';
import { LOOT_EVENT } from './configPack.js';
import { createLoot } from './lootView.js';
import { createDot } from './dotPlay.js';
import { createCompass, createDial } from './dialView.js';
import { el } from './dom.js';
import { createGlow } from './glowView.js';
import { createHand } from './handPlay.js';
import { createGrab } from './inputPlay.js';
import { hasMap } from './mapRules.js';
import { createMap } from './mapView.js';
import { createNotes, goalText, pinLine } from './noteView.js';
import { createPose } from './posePlay.js';
import { createPrompt } from './promptView.js';
import { createQuick } from './quickView.js';
import { createRings } from './ringsView.js';
import { createSettings } from './settingsView.js';
import { createTouch } from './touchPlay.js';
import { toggleTorch, wheelItems } from './wheelItems.js';
import { createWheel } from './wheelView.js';

const ARMS = Object.freeze(['throw', 'melee', BRAWL]), SEAT = 'stand';   // ข้อเสนอที่เป็นของอาวุธ · ลุกจากที่นั่ง
const COACH_MS = 11000, COACH = 8;   // COACH = รุ่นของคำแนะนำ : เปลี่ยนวิธีบังคับแล้วบอกใหม่หนึ่งครั้ง

/** การ์ดห่อผ้า ตัวเรา และแผนที่ (ใช้กล่องการ์ดเดิมของ hud.js) */
function cards(m, ui) {
  const { g, hud, hero } = m, ctx = m.craftCtx, at = () => hero.at, food = (id) => eatRows(g).find((r) => r.id === id);
  const open = (kind, title) => hud.choose(title, [], () => {}, kind);
  ui.openBag = () => { if (!hero.busy && !m.leaving) { ui.pose.rise(); hud.openBag(); } };
  ui.openMap = () => { if (!hasMap(g)) hud.say(T.noMap); else if (!hero.busy) { ui.pose.rise(); open(MAP_CARD, T.map); } };
  /** ทางไปหน้าอื่นจากแถบบนสุด */
  ui.pages = () => ({ [BAG_CARD]: ui.openBag, craft: () => m.craft?.open(), [ME_CARD]: () => open(ME_CARD, T.me), ...(hasMap(g) ? { [MAP_CARD]: ui.openMap } : {}) });
  const bag = createLoot({
    g, hud, pages: ui.pages, close: hud.closePick, shown: () => hud.picking(BAG_CARD), play: (events) => m.play(events, at()), craft: (id) => m.craft?.open(id),
    start(x) { hud.closePick(); if (x.offer) m.press(x.offer); else startRecipe(ctx, x.recipe, x.opts); },
    pin: (x) => togglePin(g, pinOffer(x.recipe).i),
    canHold: (id) => ui.hand.list().includes(id), held: ui.hand.held, hold: (id) => ui.hand.pick(id, true),
    food, eat: (id) => m.play(eat(g, id), at()), torch: () => toggleTorch(m), lit: () => torchLit(g), hasTorch: () => hasTorch(g),
    goal: () => goalText(g), pinned: () => pinLine(g), load: () => BUNDLE_TEXT.load(weight(g), VITAL.carry),
  });
  hud.paint(BAG_CARD, bag.draw, BUNDLE_TEXT.title);
  /** กองตรงหน้าหรือของที่เพิ่งได้ (got) */
  ui.loot = (d, got = d.bag) => bag.got(d, got);
  standAt(g, () => ({ where: m.S.id, x: at().x, z: at().z }));
  hud.paint(MAP_CARD, m.SITE.paper?.(m) ?? createMap(() => ({ g, where: m.S.id, at: at() })), T.map);
}
/** ป้ายหน้าจอทั้งหมดและชนิดตัวชี้ล่าสุด (body[data-play] = mouse | touch) */
function mount(m, parts) {
  const layer = el('div'); layer.id = 'play'; layer.append(...parts); document.body.append(layer);
  const mode = (touch) => { document.body.dataset.play = touch ? 'touch' : 'mouse'; };
  mode(m.v.coarse); for (const type of ['pointerdown', 'pointermove']) addEventListener(type, (e) => { if (type === 'pointerdown' || e.pointerType === 'mouse') mode(e.pointerType !== 'mouse'); }, true);
  return () => document.body.dataset.play === 'touch';
}

/** m = เวทีของ siteMain.js (หลังมี hud live tap แล้ว) · on = { act, release, alt } ทางเดียวกับปุ่มเดิม → m.ui */
export function createPlayUi(m, on) {
  const { g, v, hero, hud } = m, ui = { hand: createHand(m), pose: createPose(m) };
  m.craftCtx = { g, hud, play: (events) => m.play(events, hero.at), start: (o) => m.press(o) };
  const rings = createRings(g), dial = createDial(g), compass = createCompass(g, v.cam), notes = createNotes(g), prompt = createPrompt(v), glow = createGlow(m), rest = createSettings();
  ui.wheel = createWheel(() => wheelItems(m, ui)); cards(m, ui);
  const finger = createTouch(m, ui, notes, on), quick = ui.quick = createQuick(m, ui);
  const mini = m.SITE.mini?.(m, () => ui.openMap());   // วงแผนที่มุมจอ : เฉพาะแผนที่ที่ประกาศ SITE.mini
  const shade = el('div'); shade.id = 'p-shade';
  const touch = mount(m, [shade, rings.box, dial.box, compass.box, notes.goal, notes.tip, prompt.box, quick.box, ...finger.parts, rest.gear, ui.wheel.veil, ui.wheel.box, ...(mini ? [mini.box] : [])]); document.body.append(rest.card);
  let coach = (g.uiTold ?? 0) < COACH;
  /** ปุ่มเป็นของอาวุธหรืองานที่กำลังทำ ไม่ใช่ของชิ้นที่อยู่ตรงหน้า */
  const mine = (o) => ARMS.includes(o.kind) || o.kind === SEAT || !!finger.job(), dot = createDot(m);
  ui.touch = touch; ui.arrive = finger.arrive;
  /** คอม : ข้อเสนอของชิ้นที่จุดขาวชี้ · จอสัมผัสใช้ของที่ยืนใกล้ (siteMain.js) */
  ui.pointed = dot.offer;

  ui.grab = createGrab(m, ui, on);
  /** มีคำขึ้นข้างจุดขาวอยู่ : คลิกซ้ายทำสิ่งนั้น */
  ui.pointing = () => !m.shut() && !hero.busy && !ui.wheel.open() && showing(m.offer);
  /** กำลังตกปลา ย่าง หรือวางของ : คลิกไม่ตีและไม่เดิน */
  ui.working = () => !!finger.job();
  /** คอม : มือเปล่าคลิกพื้น = เดินไป · ไม่เก็บ ไม่เปิด ไม่คุยถ้าจุดขาวไม่ได้ชี้ของที่มีคำขึ้น */
  function clickGround(x, y) {
    if (ui.working()) return !m.place?.active();
    if (ui.hand.throwable()) { if (!m.guns?.held() && !m.live.tap(x, y)) ui.hand.strike(); return true; }
    const spot = ui.hand.held() ? null : m.tap.ground(x, y); if (spot) m.tap.go(spot, null);
    return true;
  }
  ui.click = (x, y) => (touch() ? finger.tap(x, y) : clickGround(x, y));
  ui.zoom = (dir) => { const c = v.cam; c.dist = Math.min(c.max, Math.max(c.min, c.dist * ZOOM.step ** dir)); };
  ui.torch = () => { if (!hero.busy) toggleTorch(m); };
  ui.settings = () => rest.open();
  /** กำลังเลือกของ = โลกหยุดรอ */
  ui.dt = (dt) => (PAGE_CARDS.some((kind) => hud.picking(kind)) ? dt * 0.001 : ui.wheel.open() ? dt * WHEEL.slow : dt);
  ui.running = () => { const push = Math.hypot(m.want.x, m.want.y); return touch() && (push >= TOUCH.run || (ui.pose.dash() && (push > 0 || m.tap.going()))); };
  ui.arrow = () => g.dawned <= ARROW_DAYS;
  /** ต้องเลือกก่อนทำ : ไม่ลงมือเองจากการกดค้าง */
  ui.twoWays = (o) => !mine(o) && (!!o.alt || ASK_LEAVE.includes(o.kind));
  ui.event = (e) => { if (e.type === LOOT_EVENT && !e.quiet) ui.loot(e.drop, e.got); if (e.type === CRAFT_EVENT.known) notes.idea(T.idea(recipeOf(e.id).name)); };

  /** ทำได้สองอย่าง = สองบรรทัด · คอมมีคีย์นำหน้า */
  const lines = (o, main, other) => [{ key: touch() ? '' : K.act, text: o.label, go: main, stop: !!o.stop || o.ok === false }, ...(o.alt ? [{ key: touch() ? '' : K.alt, text: o.alt.label, go: other }] : [])];
  const placing = (o) => [touch() ? { text: o.label, go: on.act, stop: !!o.stop } : { key: T.place, text: o.label, stop: !!o.stop }, { key: touch() ? '' : 'R', text: T.turn, go: () => m.place.turn() }, { key: touch() ? '' : 'Esc', text: T.unplace, go: () => m.place.cancel() }];
  /** คำบนจอ : วางของ → งานที่กำลังทำ → คำถามที่ค้าง (จอสัมผัส) → ของที่จุดขาวชี้อยู่ (คอม) */
  function point(o, spot) {
    const doing = hero.busy?.offer, q = touch() ? finger.asked() : null, up = spot === hero.at ? 1 : WORDS.up;
    if (o && m.place?.active()) return prompt.show(placing(o), spot, up);
    if (o && !ARMS.includes(o.kind) && (finger.job() || (o.kind === SEAT && !touch()))) return prompt.show(lines(o, on.act, on.alt), spot, up);
    if (q) return prompt.show(lines(q.o, q.main, q.other), q.o.at ?? hero.at, WORDS.up);
    if (doing?.label && doing.kind && !ARMS.includes(doing.kind)) return prompt.show([{ text: doing.label }], hero.at, 1);
    return prompt.show(o && !touch() ? lines(o, on.act, on.alt) : [], showing(o) ? dot.at() : null);
  }
  /** จุดขาวอยู่บนของที่ทำได้ */
  const showing = (o) => !!o && !touch() && !mine(o) && !!dot.aimed();
  /** เหตุที่ทำไม่ได้หรือคำสอน ใต้จอ */
  function reason(o) {
    if (!o) return m.shut() || hero.busy || ui.wheel.open() ? null : m.live?.note?.();
    if (m.place?.active()) return o.stop;
    return mine(o) || showing(o) ? o.stop || o.hint || m.live?.note?.() : null;
  }
  /** ทุกเฟรม หลังรู้ข้อเสนอแล้ว */
  ui.update = (dt, t) => {
    if (ui.wheel.open() && m.fight?.hot()) ui.wheel.close();
    const o = m.shut() || hero.busy || ui.wheel.open() ? null : m.offer, near = showing(o) ? dot.aimed() : null;
    ui.pose.update(); rings.update(); dial.update(); compass.update(); mini?.update(); notes.update(dt);
    quick.update(); glow(near && near.kind !== 'pool' ? near : null, dt, t); document.body.toggleAttribute('data-dot', !!near); finger.update(); point(o, o?.at ?? hero.at); notes.why(reason(o));
    if (coach) { coach = false; g.uiTold = COACH; notes.tell(touch() ? T.coachTouch : T.coachMouse, COACH_MS); }
  };
  return ui;
}
