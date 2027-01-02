// siteMain.js — ตัวเดินแผนที่สถานที่เก่า (โรงสีริมน้ำ ปั๊มน้ำมันเก่า ทุ่งรอยเท้า) : ต่อผัง ภาพ กติกา เครื่องจักร และตัวเรา
// SITE จาก <id>Site.js = { id, view: { fog, shade, haze }, make(g) → S, scenes(v, S, g, art, rules) → { update(dt, t, dark, heroAt), finds() }, rigs: { [machineId]: factory }, hello }
// SITE.panels?({ g, hud, play }) → { [ชื่อแผง]() } เปิดแผงของแผนที่ (ร้านแลกของ บอร์ดงาน) เมื่อเกิดเหตุการณ์ { type: 'panel', panel }
// SITE.rules?(g, S, heroAt) → กติกาเสริมของแผนที่ (ไม่มี = ใช้ siteRules.js อย่างเดียว · ทุกตัวไม่ใส่ก็ได้) :
//   { things: [], offers: { [kind](g, i) }, act(g, S, offer), step(g, S, heroAt, dt) → events เมื่อสถานะเปลี่ยน, goal(g, S, heroAt) → จุดที่ลูกศรชี้ก่อน | null }
// SITE.live?(m) → มือของแผนที่ที่ใช้ปุ่มแบบกดค้าง (หอก เบ็ด) : ดูรายการใน huntingInput.js (drag ลากนิ้วบนปุ่ม · aimBegin/aimMove/aimEnd เล็งด้วยเมาส์ขวา) · ไม่มี = ปุ่มกดแล้วทำงานตามปกติ
// SITE.mini?(m, open) → { box, update() } วงแผนที่มุมจอ · SITE.paper?(m) → ตัววาดแผ่นใหญ่แทนแผนที่กระดาษของบท (valleyMap.js)
// SITE.ghost = true → เห็นเงาตัวเราทะลุพงและลำต้น
// ch1/parts.js → ชิ้นส่วนของบทที่ 1 (ของ ปุ่ม ผล ก้าว ลูกศร แผง ภาพ) รวมกับกติกาของแผนที่ใน ch1/joinSite.js · เกมเดิม = ไม่มีชิ้นส่วน
//   S (ผัง) ต้องมี : height(x,z) footY?(x,z) slow?(x,z,g) ตัวคูณความเร็วจากพื้น standAt?(p) → จุดยืนที่ใช้ได้จากเซฟ start {x,z,yaw} exit?{x,z,r} doors?[] arrive?{} npcs?[] finds[] machines {id:{x,z,yaw,r,scale}} blocks(radius) → collide(p, from)
import { MACHINE, SITES } from './config.js';
import { nextGoal, offerAt, revived } from './rules.js';
import { FARM_AT, enterSite } from './siteRules.js';
import { RADIUS, createHero } from './hero.js';
import { createHud } from './hud.js';
import { workOn } from './itemLayer.js';
import { createTapMove } from './tapMove.js';
import { dressGear, wardrobe } from './wardrobe.js';
import { createSound } from './sound.js';
import { SAMPLES } from './sounds/configSounds.js';
import { createBank } from './sounds/sampleBank.js';
import { createControls, createView } from './view.js';
import { createMachines } from './machines3d.js';
import { BITS, travel, writeSave } from './trip.js';
import { clearSave } from './ch1/saveStore.js';
import { createVitals } from './vitalsPlay.js';
import { doorNote, entryPoint } from './doorRules.js';
import { npcBlock } from './npcTalk.js';
import { createNpcs } from './npcsView.js';
import { createBeasts } from './beastsPlay.js';
import { joinSite } from './ch1/joinSite.js';
import { createMood, moodOf } from './mood/mood.js';
import { createKeys } from './ch1/keyInput.js';
import { isChapter } from './ch1/mode.js';
import { createPlayUi } from './play/playUi.js';
import { chapterParts } from './ch1/parts.js';
import { laysDown, spill, spotOf } from './ch1/lootRules.js';
import { greet, openPlan } from './ch1/sitePlan.js';
import { passMinutes, stepTime } from './ch1/timeRules.js';

/** จุดยืนและมุมกล้องตอนเปิด : เพิ่งมาถึง = จุดเกิดของแผนที่ · โหลดเซฟ = ที่เดิม (พิกัดใช้ไม่ได้ → S.standAt พากลับจุดเกิด) */
function entryOf(g, S, saved) {
  const arriving = !!g.enter; g.enter = false;
  const entry = arriving ? entryPoint(g, S) : S.standAt?.(saved.hero) ?? saved.hero;
  g.came = null;
  return { entry, arrived: arriving, yaw: arriving || entry !== saved.hero ? (entry.cam ?? 0) : (saved.camYaw ?? 0) };
}
/** m.shut() = บทที่ 1 เมนูเปิด จอมืด หรือกำลังเดินทาง : ทุกปุ่มหยุด (keyInput.js) · เกมเดิม = false เสมอ */
/** m = สถานะร่วมของแผนที่ที่เปิดอยู่ (ฉาก กติกา สิ่งที่แตะได้) · ตัวเรา HUD และสัตว์เติมทีหลังใน addPlayer */
function createStage(SITE, saved, art) {
  const g = saved.g, S = openPlan(SITE, g), foot = S.footY ?? S.height, sound = createSound(isChapter(g) ? createBank(SAMPLES) : null), v = createView({ height: foot, ...SITE.view });
  const m = { SITE, g, S, foot, sound, v, art, collide: null, want: { x: 0, y: 0 }, panels: {}, views: [], shut: () => false, offer: null, saveIn: 0, leaving: false, last: 0 };
  v.mood = moodOf(SITE.id);
  enterSite(g, S);
  Object.assign(m, entryOf(g, S, saved));
  m.rules = SITE.rules?.(g, S, m.entry) ?? {};
  m.parts = chapterParts(g, S); m.join = joinSite(g, S, m.rules, m.parts);
  m.collide = npcBlock(S.npcs, m.join.collide(S.blocks(RADIUS), RADIUS), RADIUS);
  m.look = SITE.scenes(v, S, g, art, m.rules);
  const list = Object.entries(S.rigged ?? S.machines).map(([id, o]) => ({ id, rig: SITE.rigs[id], at: { x: o.x, y: S.height(o.x, o.z), z: o.z, yaw: o.yaw ?? 0 }, scale: o.scale ?? 1 }));
  m.npcs = createNpcs(v, S.npcs, foot);
  m.mach = createMachines(v, g, art, list, sound, () => m.hero.at);
  return m;
}

/* ---------- เหตุการณ์จากกติกา ---------- */
function save(m) { if (!m.leaving) writeSave(m.g, m.hero, m.v.cam.yaw); }
function leave(m, e) {
  const { g, hero, hud, SITE } = m; m.leaving = true;
  return e.to === 'home' ? travel(hud, g, FARM_AT, 'เดินกลับฟาร์ม…', SITE.id) : travel(hud, g, { x: hero.at.x, z: hero.at.z, yaw: hero.yaw }, e.caption ?? SITES[e.to].caption, SITE.id);
}
/** เล่นเหตุการณ์หนึ่งตัว (นอกจากของที่ได้กับการเดินทาง) · alone = มีเหตุการณ์เดียวในชุด */
function show(m, e, alone) {
  const { hud, sound, mach, look, hero, foot } = m;
  if (e.sound) sound.play(e.sound);
  if (e.type === 'say') { hud.say(e.text); if (alone) sound.play('no'); }
  if (e.type === 'find') { look.finds(); sound.play('find'); }
  if (e.type === 'refresh') look.finds();
  if (e.type === 'things') m.join.refresh();
  m.live?.event(e); m.ui?.event(e);
  for (const view of m.views) view.event?.(e);
  if (e.type === 'inspect') { mach.peek(e.id); sound.play('find'); }
  if (e.type === 'fit') mach.fit(e.id, e.slot, e.part, { ...hero.at, y: foot(hero.at.x, hero.at.z) });
  if (e.type === 'start') mach.start(e.id, e.first);
  if (e.type === 'load') mach.sync();
  if (e.type === 'panel') m.panels[e.panel]?.();
}
function play(m, events, at) {
  const { v, hud, sound } = m, spot = { x: at.x, y: m.foot(at.x, at.z), z: at.z };
  let lane = 0;
  for (const e of events) {
    if (BITS[e.type]) v.burst(spot, BITS[e.type], 8);
    if (e.type === 'gain') { const [x, y] = v.onScreen(at, 0.8); hud.float(e.id, e.n, x - 20, y - lane++ * 30); if (!e.sound) sound.play(e.n > 0 ? 'gain' : isChapter(m.g) ? 'give' : 'clank'); }
    show(m, e, events.length === 1);
    if (e.type === 'travel') return leave(m, e);
  }
  save(m);
}
/** งานจบ : เดินเวลาตาม offer.min ก่อน แล้วจึงเกิดผล (บอทใช้ลำดับเดียวกัน) */
function finish(m, o, at) {
  if (o.min && !o.stop) play(m, passMinutes(m.g, o.min, m.hero.at), at);
  play(m, result(m, o), at);
}
/** บทที่ 1 : ของที่ได้ลงพื้นให้เลือกเก็บ ไม่เข้าตัวเอง (ch1/lootRules.js) */
function result(m, o) {
  if (!isChapter(m.g) || o.stop || !laysDown(o.kind)) return m.join.act(o);
  const lay = spotOf(m.SITE.id, m.hero.at, o.at);
  return spill(m.g, o, m.join.act({ ...o, lay }), lay);
}
function press(m, o) {
  const { hero } = m;
  if (!o || hero.busy || m.leaving) return;
  m.sound.wake();
  if (m.beasts.press(o)) return;
  if (o.kind === 'drop' && m.ui) return m.ui.loot(m.g.drops[o.i]);
  if (o.kind === 'drop') return hero.start(o, () => play(m, m.vit.pick(o.i), o.at));
  if (o.stop || !o.anim) return finish(m, o, o.at ?? hero.at);
  hero.start(o, () => finish(m, o, o.at ?? hero.at));   // งานจากการ์ดไม่มีของตรงหน้า = เกิดผลที่ตัวเรา
}

/* ---------- ทุกเฟรม ---------- */
const STILL = Object.freeze({ x: 0, z: 0 });
function walk(m, dt) {
  const { g, S, hero, ctl, hud } = m;
  const want = m.shut() || m.grill?.holding() ? STILL : m.tap.steer(ctl.steer(), hero, dt), dir = m.live?.steer(want) ?? want, speed = m.beasts.speed(m.vit, ctl.running() || hud.running() || !!m.ui?.running());
  m.ui?.pose.steer(dir);
  hero.move(dir, dt, speed * (S.slow?.(hero.at.x, hero.at.z, g) ?? 1) * (m.live?.pace() ?? 1) * (m.ui?.pose.slow() ?? 1));
  const dawn = stepTime(g, dt, hero.at), events = m.leaving ? null : [...dawn, ...m.join.step(hero.at, dt, m.live?.context(dir))];
  if (events?.length) play(m, events, hero.at);
}
/** กองของที่พื้นกับงานตรงหน้า : ทำได้ทั้งคู่ = กองเป็นทางเลือกที่สอง */
const withPile = (m, o, pile) => (pile && m.ui && o?.anim && !o.stop && !o.alt ? { ...o, alt: pile } : pile ?? o);
/** จอสัมผัสและเกมเดิม : ของที่ยืนใกล้ที่สุด · คอมในบทที่ 1 ใช้ชิ้นที่จุดขาวชี้ (play/dotPlay.js) */
function beside(m) {
  const { g, hero } = m, o = m.beasts.offer(withPile(m, offerAt(g, m.join.things(), hero.at, hero.yaw, m.join.table), m.vit.offer(hero.at)));
  return m.live ? m.live.offer(o) : o;
}
/** สิ่งที่ทำได้ตรงหน้า และลงมือเองเมื่อเดินถึงของที่แตะไว้หรือกดปุ่มค้าง */
function reach(m) {
  const { g, hero, hud } = m, act = (o) => press(m, o);
  m.offer = m.leaving ? null : m.ui && !m.ui.touch() ? m.ui.pointed() : beside(m);
  if (m.place?.active() && !m.leaving) m.offer = m.place.offer();   // กำลังเลือกจุดวางของ : ปุ่มหลักคือวาง
  if (m.grill?.active() && !m.leaving) m.offer = m.grill.offer();   // กำลังย่างหรือเพิ่งสุก : ปุ่มหลักเป็นของกองไฟ
  if (m.shut() || m.live?.holding() || m.grill?.holding()) return;
  m.tap.reach(hero, (o) => { if (m.ui) m.ui.arrive(o); else act(o); });
  if ((hud.held() || m.ctl.holding()) && !hero.busy && m.offer?.anim && !m.offer.stop && !m.offer.once && !m.ui?.twoWays(m.offer)) act(m.offer);
}
function status(m, dt, t) {
  const { g, v, hero, hud, offer } = m;
  v.point(m.live?.quiet() || m.grill?.active() || m.ui?.arrow() === false ? null : m.join.goal(hero.at), hero.at, t, 2.4);
  if (m.ui) return m.ui.update(dt, t);
  hud.offer(offer); hud.hint(offer, m.live?.note()); hud.bag(g.bag, g.can); hud.goal(nextGoal(g), revived(g)); hud.clock(g.day, g.min);
}
function frame(m, ms) {
  const { g, S, v, hero, hud } = m, real = Math.min(0.5, (ms - m.last) / 1000), step = Math.min(0.05, real), dt = m.ui?.dt(step) ?? step, t = ms / 1000; m.last = ms; v.time.value = t; v.adapt(real);
  walk(m, dt); reach(m);
  hero.update(dt, t); m.vit.update(dt, t, hero); m.beasts.update(dt); m.live?.update(dt, t); m.grill?.pose(); m.npcs.update(dt, hero.at);
  const note = m.leaving ? null : doorNote(g, S, hero.at); if (note) hud.say(note.text);
  const dark = v.light(g.min); v.follow(dt, hero.at); m.mood?.update(dt, t, dark); v.bits(dt); m.look.work = workOn(hero, 'find'); m.look.update(dt, t, dark, hero.at); m.mach.update(dt, t);
  for (const view of m.views) view.update?.(dt, t, dark);
  status(m, step, t);
  if ((m.saveIn += dt) > 5) { m.saveIn = 0; save(m); }
  v.renderer.render(v.scene, v.camera); requestAnimationFrame((next) => frame(m, next));
}

/* ---------- เปิดแผนที่ ---------- */
/** ตัวเรา HUD ความอิ่ม สัตว์ และการควบคุม */
function addPlayer(m) {
  const { SITE, g, v, art, foot, collide, want, sound, entry } = m, act = () => { sound.wake(); if (m.ui && hero.busy?.fight && !m.fight?.hot()) hero.cancel(); if (m.shut()) return; if (!m.grill?.down(m.offer) && !m.live?.down(m.leaving ? null : m.offer)) press(m, m.offer); }, release = (ok) => { m.grill?.up(ok); m.live?.up(ok); }, alt = () => { if (!m.shut()) press(m, m.offer?.alt); }, where = SITE.id, run = (events, at) => play(m, events, at);
  const hero = m.hero = createHero(v.scene, art, v.solid, entry, { outfit: g.outfit, collide, height: foot, ghost: !!SITE.ghost }); v.cam.at.set(hero.at.x, 0.5, hero.at.z); v.cam.yaw = m.yaw;
  dressGear(hero, g);
  const hud = m.hud = createHud({ move: (x, y) => { want.x = x; want.y = y; }, act, release, drag: (dx, dy) => m.live?.drag?.(dx, dy), alt, dress: () => wardrobe(hud, hero, g), eat: () => m.vit.menu(), turn: () => m.place?.turn(), unplace: () => m.place?.cancel(), sound: () => hud.muted(sound.toggle()), again: () => hud.end(false), reset: () => { m.leaving = true; clearSave(); location.reload(); } });
  m.vit = createVitals({ v, g, hud, where, sound, height: foot, play: run, leave: () => { m.leaving = true; }, hero: () => hero });
  m.panels = m.join.panels(SITE, { g, hud, play: (events) => run(events, hero.at), start: (o) => press(m, o) });
  m.beasts = createBeasts({ v, g, hero, hud, where, art, height: foot, play: run, collide });
  const tap = m.tap = createTapMove(v, foot, m.join.things, (t, p, yaw) => (t.offer ? t.offer(p) : offerAt(g, [t], p, yaw, m.join.table)), () => !m.ui);
  m.play = run; m.press = (o) => press(m, o); m.live = SITE.live?.(m) ?? null;
  if (isChapter(g)) m.ui = createPlayUi(m, { act, release, alt });
  const keys = m.ui ? createKeys(m, alt) : null; if (keys) m.shut = keys.shut;
  hud.muted(sound.muted()); m.ctl = createControls(v, want, { press: act, release, alt, key: keys?.key, patient: () => !!m.place?.active(), wake: () => sound.wake(), save: () => save(m), tap: (x, y) => m.views.some((view) => view.tap?.(x, y)) || m.ui?.click(x, y) || m.live?.tap(x, y) || tap.tap(x, y), grab: m.ui?.grab, wheel: () => !!m.ui && m.shut(), over: (x, y) => m.live?.over(x, y) || (!m.ui && tap.over(x, y)), aimBegin: (x, y) => !m.ui && !m.leaving && !m.place?.active() && !m.grill?.active() && !!m.live?.aimBegin?.(x, y), aimMove: (x, y) => !!m.live?.aimMove?.(x, y), aimEnd: (ok) => m.live?.aimEnd?.(ok) }); v.resize();
}
/** ภาพของชิ้นส่วนบท : โหลดเสร็จเมื่อไรขึ้นเมื่อนั้น · โหลดไม่ได้ = เล่นต่อโดยไม่มีภาพนั้น */
function addViews(m) {
  for (const part of m.parts) {
    if (!part.view) continue;
    Promise.resolve(part.view(m)).then((view) => { if (view) m.views.push(view); }).catch((e) => console.error(`สร้างภาพของ ${part.id} ไม่ได้`, e));
  }
}
export async function startSite(SITE, saved, art) {
  const m = createStage(SITE, saved, art), { g, S, v } = m;
  addPlayer(m); m.mood = createMood(m); addViews(m);
  const hello = greet(SITE, S, g);
  save(m);
  const entered = m.hud.ready(() => m.sound.wake());   // ต้องเรียกก่อนขอเฟรมแรก : ม่านโหลดกักเฟรมไว้จนเริ่มเล่น
  requestAnimationFrame((ms) => { m.last = ms; frame(m, ms); });
  await entered;
  if (hello) m.hud.say(hello);
  window.__home = { ready: true, map: SITE.id, g, S, hero: m.hero, cam: v.cam, camera: v.camera, scene: v.scene, npcs: m.npcs, pace: v.pace, info: v.renderer.info, offer: () => m.offer, press: (o) => press(m, o), get things() { return m.join.things(); }, live: m.live, rules: m.rules, machines: Object.keys(MACHINE) };
}
