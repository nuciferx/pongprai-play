// playUi.js — หน้าจอเล่นของบทที่ 1 : ประกอบวงแหวน วงโคจร เข็มทิศ คำข้างของ วงล้อ ปุ่มมือถือ ห่อผ้า แผนที่ และการ์ดพัก เข้ากับเวทีของ siteMain.js
// ไม่มีกติกาเกมในนี้ : ทำทุกอย่างผ่านทางเดิม (m.press m.play startRecipe eat) · เกมเดิม (ไร่ ป่า) ไม่สร้างตัวนี้ ใช้ hud.js เหมือนเดิม
import { GRILL_ACT } from '../ch1/configGrill.js';
import { BRAWL } from '../ch1/configFoe.js';
import { BAG_CARD, MAP_CARD } from '../ch1/configKeys.js';
import { startRecipe } from '../ch1/craftPart.js';
import { pinOffer, togglePin } from '../ch1/craftRules.js';
import { CRAFT_EVENT } from '../ch1/configCraft.js';
import { eatRows } from '../ch1/eatRules.js';
import { recipeOf } from '../ch1/craftRules.js';
import { hasTorch, torchLit } from '../ch1/torchRules.js';
import { VITAL } from '../config.js';
import { COOK } from '../configCooking.js';
import { eat, weight } from '../vitals.js';
import { BUNDLE_TEXT } from './configBundle.js';
import { ARROW_DAYS, ME_CARD, PLAY_TEXT as T, TOUCH, HAND, WHEEL, ZOOM } from './configPlay.js';
import { LOOT_CARD, LOOT_EVENT } from './configPack.js';
import { createLoot } from './lootView.js';
import { createAsk } from './askPlay.js';
import { createBundle } from './bundleView.js';
import { createCompass, createDial } from './dialView.js';
import { el } from './dom.js';
import { createGlow } from './glowView.js';
import { createHand } from './handPlay.js';
import { createGrab, wirePad } from './inputPlay.js';
import { hasMap } from './mapRules.js';
import { createMap } from './mapView.js';
import { createNotes, goalText, pinLine } from './noteView.js';
import { createPose } from './posePlay.js';
import { createPrompt } from './promptView.js';
import { createRings } from './ringsView.js';
import { createSettings } from './settingsView.js';
import { toggleTorch, wheelItems } from './wheelItems.js';
import { createWheel } from './wheelView.js';

const ARMS = Object.freeze(['throw', 'melee', BRAWL]), STAGE = Object.freeze(['fish', 'cook', 'stand', GRILL_ACT.hold]);
const COACH_MS = 11000, LAY_MS = COOK.place * 1000 + 150;

/** การ์ดห่อผ้า ตัวเรา และแผนที่ (ใช้กล่องการ์ดเดิมของ hud.js) */
function cards(m, ui) {
  const { g, hud, hero } = m, ctx = m.craftCtx, at = () => hero.at, food = (id) => eatRows(g).find((r) => r.id === id);
  const open = (kind, title) => hud.choose(title, [], () => {}, kind);
  ui.openBag = () => { if (!hero.busy && !m.leaving) { ui.pose.rise(); hud.openBag(); } };
  ui.openMap = () => { if (!hasMap(g)) hud.say(T.noMap); else if (!hero.busy) { ui.pose.rise(); open(MAP_CARD, T.map); } };
  hud.paint(BAG_CARD, createBundle({
    g, say: hud.say, close: hud.closePick, food, map: ui.openMap, hasMap: () => hasMap(g), me: () => open(ME_CARD, BUNDLE_TEXT.me),
    start(x) { hud.closePick(); if (x.offer) m.press(x.offer); else startRecipe(ctx, x.recipe, x.opts); },
    pin(x) { togglePin(g, pinOffer(x.recipe).i); hud.openBag(); },
    canHold: (id) => ui.hand.list().includes(id), held: ui.hand.held, hold: (id) => ui.hand.pick(id, true),
    eat: (id) => m.play(eat(g, id), at()), torch: () => toggleTorch(m), lit: () => torchLit(g), hasTorch: () => hasTorch(g),
    goal: () => goalText(g), pinned: () => pinLine(g), load: () => BUNDLE_TEXT.load(weight(g), VITAL.carry),
  }), BUNDLE_TEXT.title);
  ui.loot = createLoot({ g, hud, play: (events) => m.play(events, at()) });
  hud.paint(MAP_CARD, m.SITE.paper?.(m) ?? createMap(() => ({ g, where: m.S.id, at: at() })), T.map);
}
/** ป้ายหน้าจอทั้งหมดและชนิดตัวชี้ล่าสุด (body[data-play] = mouse | touch) */
function mount(m, parts) {
  const layer = el('div'); layer.id = 'play'; layer.append(...parts); document.body.append(layer);
  const mode = (touch) => { document.body.dataset.play = touch ? 'touch' : 'mouse'; };
  mode(m.v.coarse); addEventListener('pointerdown', (e) => mode(e.pointerType !== 'mouse'), true);
  return () => document.body.dataset.play === 'touch';
}

/** m = เวทีของ siteMain.js (หลังมี hud live tap แล้ว) · on = { act, release, alt } ทางเดียวกับปุ่มเดิม → m.ui */
export function createPlayUi(m, on) {
  const { g, v, hero, hud } = m, ui = { hand: createHand(m), pose: createPose(m) };
  m.craftCtx = { g, hud, play: (events) => m.play(events, hero.at), start: (o) => m.press(o) };
  const rings = createRings(g), dial = createDial(g), compass = createCompass(g, v.cam), notes = createNotes(g), prompt = createPrompt(v), glow = createGlow(m), rest = createSettings();
  const pad = el('button'); pad.id = 'p-act'; pad.type = 'button';
  ui.wheel = createWheel(() => wheelItems(m, ui)); cards(m, ui);
  const mini = m.SITE.mini?.(m, () => ui.openMap());   // วงแผนที่มุมจอ : เฉพาะแผนที่ที่ประกาศ SITE.mini
  const shade = el('div'); shade.id = 'p-shade';
  const touch = mount(m, [shade, rings.box, dial.box, compass.box, notes.goal, notes.tip, prompt.box, pad, rest.gear, ui.wheel.box, ...(mini ? [mini.box] : [])]); document.body.append(rest.card);
  let coach = !g.uiTold;
  const mine = (o) => ARMS.includes(o.kind) || STAGE.includes(o.kind) || !!m.place?.active(), asking = createAsk(mine);
  ui.ask = asking.ask;

  /** แตะย่าง : กฎเดิมต้องกดค้างจนวางไม้เสร็จ จึงถือแทนให้จนถึงตอนนั้น แล้วผู้เล่นกดค้างรอพลิกเอง */
  let lay = 0;
  const layDown = () => { on.act(); clearTimeout(lay); lay = setTimeout(() => on.release(false), LAY_MS); notes.tell(T.flip, LAY_MS * 4); };
  ui.busy = () => { clearTimeout(lay); return !!m.grill?.active(); };
  ui.tap = () => { const o = m.offer; if (o?.kind === BRAWL) m.fight.strike(); else if (o?.kind === GRILL_ACT.hold) layDown(); else if (o && !ARMS.includes(o.kind)) { on.act(); on.release(true); } else if (ui.pose.seat()) ui.pose.rise(); else if (m.guns?.tap()) return; else if (ui.hand.throwable()) notes.tell(T.drag, 3000); else ui.hand.use(); };
  ui.grab = createGrab(m, ui); wirePad(m, ui, pad, on);
  /** คลิกพื้นสั้น ๆ ตอนถือมีดหรืออาวุธ = ใช้ของนั้น ไม่ใช่เดิน */
  ui.click = (x, y) => !touch() && !m.guns?.held() && (!!m.fight?.click() || !!ui.hand.held() && !m.tap.over(x, y) && (ui.hand.throwable() ? (m.live.tap(x, y), true) : ui.hand.use()));
  ui.zoom = (dir) => { const c = v.cam; c.dist = Math.min(c.max, Math.max(c.min, c.dist * ZOOM.step ** dir)); };
  ui.torch = () => { if (!hero.busy) toggleTorch(m); };
  ui.settings = () => rest.open();
  /** กำลังเลือกของ = โลกหยุดรอ */
  ui.dt = (dt) => (hud.picking(LOOT_CARD) ? dt * 0.001 : ui.wheel.open() ? dt * WHEEL.slow : dt);
  ui.running = () => touch() && Math.hypot(m.want.x, m.want.y) >= TOUCH.run;
  ui.arrow = () => g.dawned <= ARROW_DAYS;
  /** ต้องเลือกก่อนทำ : ไม่ลงมือเองจากการกดค้าง */
  ui.twoWays = asking.needs;
  ui.event = (e) => { if (e.type === LOOT_EVENT && !e.quiet) ui.loot(e.drop); if (e.type === CRAFT_EVENT.known) notes.idea(T.idea(recipeOf(e.id).name)); };

  function words(o) {
    if (m.place?.active()) return [touch() ? { text: o.label, go: on.act, stop: !!o.stop } : { key: T.place, text: o.label, stop: !!o.stop }, { key: touch() ? '' : 'R', text: T.turn, go: () => m.place.turn() }, { key: touch() ? '' : 'Esc', text: T.unplace, go: () => m.place.cancel() }];
    if (!mine(o) && !asking.open(o)) return [{ hand: true, key: touch() ? '' : 'E', go: on.act, stop: !!o.stop || o.ok === false }];
    const main = { key: touch() ? '' : 'E', text: o.label, go: on.act, stop: !!o.stop || o.ok === false };
    if (!o.alt) return [main];
    return [main, { key: touch() ? '' : 'R', text: o.alt.label, go: on.alt }];
  }
  /** รูปมือที่ของตรงหน้า → งานที่กำลังทำ → ไม่มีอะไร */
  function point(thing, spot) {
    const doing = hero.busy?.offer;
    if (thing) return prompt.show(words(thing), spot ?? hero.at, spot === hero.at ? 1 : HAND.up);
    if (doing?.label && doing.kind && !mine(doing)) return prompt.show([{ text: doing.label }], hero.at, 1);
    return prompt.show([], null);
  }
  /** ทุกเฟรม หลังรู้ข้อเสนอแล้ว */
  ui.update = (dt, t) => {
    const o = m.shut() || hero.busy || ui.wheel.open() ? null : m.offer, thing = o && !ARMS.includes(o.kind) ? o : null, spot = thing?.at ?? null;
    ui.pose.update(); rings.update(); dial.update(); compass.update(); mini?.update(); notes.update(dt);
    glow(spot && !STAGE.includes(o.kind) && !m.place?.active() ? spot : null, dt, t);
    asking.watch(o); point(thing, spot);
    notes.why(!o ? null : m.place?.active() ? o.stop : mine(o) ? o.stop || o.hint || m.live?.note?.() : asking.open(o) ? o.hint : null);
    const label = o ? (o.kind === 'throw' ? T.swing : mine(o) ? o.label : T.act) : m.guns?.held() ? T.aim : ui.hand.held() ? T.swing : ui.pose.seat() ? T.stand : T.act;
    if (pad.textContent !== label) pad.textContent = label;
    pad.classList.toggle('idle', !o); pad.classList.toggle('stop', !!o?.stop);
    if (coach) { coach = false; g.uiTold = 1; notes.tell(touch() ? T.coachTouch : T.coachMouse, COACH_MS); }
  };
  return ui;
}
