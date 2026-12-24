// siteMain.js — ตัวเดินแผนที่สถานที่เก่า (โรงสีริมน้ำ ปั๊มน้ำมันเก่า ทุ่งรอยเท้า) : ต่อผัง ภาพ กติกา เครื่องจักร และตัวเรา
// SITE จาก <id>Site.js = { id, view: { fog, shade, haze }, make(g) → S, scenes(v, S, g, art, rules) → { update(dt, t, dark, heroAt), finds() }, rigs: { [machineId]: factory }, hello }
// SITE.panels?({ g, hud, play }) → { [ชื่อแผง]() } เปิดแผงของแผนที่ (ร้านแลกของ บอร์ดงาน) เมื่อเกิดเหตุการณ์ { type: 'panel', panel }
// SITE.rules?(g, S, heroAt) → กติกาเสริมของแผนที่ (ไม่มี = ใช้ siteRules.js อย่างเดียว · ทุกตัวไม่ใส่ก็ได้) :
//   { things: [], offers: { [kind](g, i) }, act(g, S, offer), step(g, S, heroAt, dt) → events เมื่อสถานะเปลี่ยน, goal(g, S, heroAt) → จุดที่ลูกศรชี้ก่อน | null }
// SITE.live?(m) → มือของแผนที่ที่ใช้ปุ่มแบบกดค้าง (หอก เบ็ด) : ดูรายการใน huntingInput.js (drag ลากนิ้วบนปุ่ม · aimBegin/aimMove/aimEnd เล็งด้วยเมาส์ขวา) · ไม่มี = ปุ่มกดแล้วทำงานตามปกติ
// SITE.ghost = true → เห็นเงาตัวเราทะลุพงและลำต้น
//   S (ผัง) ต้องมี : height(x,z) footY?(x,z) slow?(x,z,g) ตัวคูณความเร็วจากพื้น standAt?(p) → จุดยืนที่ใช้ได้จากเซฟ start {x,z,yaw} exit?{x,z,r} doors?[] arrive?{} npcs?[] finds[] machines {id:{x,z,yaw,r,scale}} blocks(radius) → collide(p, from)
import { MACHINE, RULE, SITES } from './config.js';
import { nextGoal, offerAt, revived, tick } from './rules.js';
import { FARM_AT, enterSite, siteAct, siteGoalAt, siteOffers, siteThings } from './siteRules.js';
import { RADIUS, createHero } from './hero.js';
import { createHud } from './hud.js';
import { createTapMove } from './tapMove.js';
import { wardrobe } from './wardrobe.js';
import { createSound } from './sound.js';
import { createControls, createView } from './view.js';
import { createMachines } from './machines3d.js';
import { BITS, travel, writeSave } from './trip.js';
import { createVitals } from './vitalsPlay.js';
import { doorNote, entryPoint } from './doorRules.js';
import { npcBlock } from './npcTalk.js';
import { createNpcs } from './npcsView.js';
import { createBeasts } from './beastsPlay.js';

/** จุดยืนและมุมกล้องตอนเปิด : เพิ่งมาถึง = จุดเกิดของแผนที่ · โหลดเซฟ = ที่เดิม (พิกัดใช้ไม่ได้ → S.standAt พากลับจุดเกิด) */
function entryOf(g, S, saved) {
  const arriving = !!g.enter; g.enter = false;
  const entry = arriving ? entryPoint(g, S) : S.standAt?.(saved.hero) ?? saved.hero;
  g.came = null;
  return { entry, yaw: arriving || entry !== saved.hero ? (entry.cam ?? 0) : (saved.camYaw ?? 0) };
}
/** m = สถานะร่วมของแผนที่ที่เปิดอยู่ (ฉาก กติกา สิ่งที่แตะได้) · ตัวเรา HUD และสัตว์เติมทีหลังใน addPlayer */
function createStage(SITE, saved, art) {
  const g = saved.g, S = SITE.make(g), foot = S.footY ?? S.height, sound = createSound(), v = createView({ height: foot, ...SITE.view });
  const m = { SITE, g, S, foot, sound, v, art, collide: npcBlock(S.npcs, S.blocks(RADIUS), RADIUS), want: { x: 0, y: 0 }, panels: {}, offer: null, saveIn: 0, leaving: false, last: 0 };
  enterSite(g, S);
  Object.assign(m, entryOf(g, S, saved));
  m.rules = SITE.rules?.(g, S, m.entry) ?? {};
  m.things = [...siteThings(S), ...(m.rules.things ?? [])]; m.table = { ...siteOffers(S), ...m.rules.offers };
  m.look = SITE.scenes(v, S, g, art, m.rules);
  const list = Object.entries(S.machines).map(([id, o]) => ({ id, rig: SITE.rigs[id], at: { x: o.x, y: S.height(o.x, o.z), z: o.z, yaw: o.yaw ?? 0 }, scale: o.scale ?? 1 }));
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
  if (e.type === 'things') m.things = [...siteThings(m.S), ...m.rules.things];
  m.live?.event(e);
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
    if (e.type === 'gain') { const [x, y] = v.onScreen(at, 0.8); hud.float(e.id, e.n, x - 20, y - lane++ * 30); sound.play(e.n > 0 ? 'gain' : 'clank'); }
    show(m, e, events.length === 1);
    if (e.type === 'travel') return leave(m, e);
  }
  save(m);
}
function press(m, o) {
  const { g, S, hero } = m, act = () => (m.rules.act ?? siteAct)(g, S, o);
  if (!o || hero.busy || m.leaving) return;
  m.sound.wake();
  if (m.beasts.press(o)) return;
  if (o.kind === 'drop') return hero.start(o, () => play(m, m.vit.pick(o.i), o.at));
  if (o.stop || !o.anim) return play(m, act(), o.at ?? hero.at);
  hero.start(o, () => play(m, act(), o.at));
}

/* ---------- ทุกเฟรม ---------- */
function walk(m, dt) {
  const { g, S, hero, ctl, hud } = m;
  const want = m.tap.steer(ctl.steer(), hero, dt), dir = m.live?.steer(want) ?? want, speed = m.beasts.speed(m.vit, ctl.running() || hud.running());
  hero.move(dir, dt, speed * (S.slow?.(hero.at.x, hero.at.z, g) ?? 1) * (m.live?.pace() ?? 1)); tick(g, dt);
  const events = m.leaving ? null : m.rules.step?.(g, S, hero.at, dt, m.live?.context(dir));
  if (events?.length) play(m, events, hero.at);
}
/** สิ่งที่ทำได้ตรงหน้า และลงมือเองเมื่อเดินถึงของที่แตะไว้หรือกดปุ่มค้าง */
function reach(m) {
  const { g, hero, hud } = m, act = (o) => press(m, o);
  m.offer = m.leaving ? null : m.beasts.offer(m.vit.offer(hero.at) ?? offerAt(g, m.things, hero.at, hero.yaw, m.table));
  if (m.live && !m.leaving) m.offer = m.live.offer(m.offer);
  if (m.live?.holding()) return;
  m.tap.reach(hero, act);
  if ((hud.held() || m.ctl.holding()) && !hero.busy && m.offer?.anim && !m.offer.stop) act(m.offer);
}
function status(m, t) {
  const { g, S, v, hero, hud, offer } = m, q = nextGoal(g);
  v.point(m.live?.quiet() ? null : m.rules.goal?.(g, S, hero.at) ?? siteGoalAt(g, S, hero.at), hero.at, t, 2.4);
  hud.offer(offer); hud.hint(offer, m.live?.note()); hud.bag(g.bag, g.can); hud.goal(q, revived(g)); hud.clock(g.day, g.min);
}
function frame(m, ms) {
  const { g, S, v, hero, hud } = m, real = Math.min(0.5, (ms - m.last) / 1000), dt = Math.min(0.05, real), t = ms / 1000; m.last = ms; v.time.value = t; v.adapt(real);
  walk(m, dt); reach(m);
  hero.update(dt, t); m.vit.update(dt, t, hero); m.beasts.update(dt); m.live?.update(dt, t); m.npcs.update(dt, hero.at);
  const note = m.leaving ? null : doorNote(g, S, hero.at); if (note) hud.say(note.text);
  const dark = v.light(g.min); v.follow(dt, hero.at); v.bits(dt); m.look.update(dt, t, dark, hero.at); m.mach.update(dt, t);
  status(m, t);
  if ((m.saveIn += dt) > 5) { m.saveIn = 0; save(m); }
  v.renderer.render(v.scene, v.camera); requestAnimationFrame((next) => frame(m, next));
}

/* ---------- เปิดแผนที่ ---------- */
/** ตัวเรา HUD ความอิ่ม สัตว์ และการควบคุม */
function addPlayer(m) {
  const { SITE, g, v, art, foot, collide, want, sound, entry } = m, act = () => { sound.wake(); if (!m.live?.down(m.leaving ? null : m.offer)) press(m, m.offer); }, release = (ok) => m.live?.up(ok), alt = () => press(m, m.offer?.alt), where = SITE.id, run = (events, at) => play(m, events, at);
  const hero = m.hero = createHero(v.scene, art, v.solid, entry, { outfit: g.outfit, collide, height: foot, ghost: !!SITE.ghost }); v.cam.at.set(hero.at.x, 0.5, hero.at.z); v.cam.yaw = m.yaw;
  const hud = m.hud = createHud({ move: (x, y) => { want.x = x; want.y = y; }, act, release, drag: (dx, dy) => m.live?.drag?.(dx, dy), alt, dress: () => wardrobe(hud, hero, g), eat: () => m.vit.menu(), sound: () => hud.muted(sound.toggle()), again: () => hud.end(false), reset: () => { m.leaving = true; localStorage.removeItem(RULE.save); location.reload(); } });
  m.vit = createVitals({ v, g, hud, where, height: foot, play: run, leave: () => { m.leaving = true; }, hero: () => hero });
  m.panels = SITE.panels?.({ g, hud, play: (events) => run(events, hero.at) }) ?? {};
  m.beasts = createBeasts({ v, g, hero, hud, where, art, height: foot, play: run, collide });
  const tap = m.tap = createTapMove(v, foot, () => m.things, (t, p, yaw) => offerAt(g, [t], p, yaw, m.table));
  m.play = run; m.live = SITE.live?.(m) ?? null;
  hud.muted(sound.muted()); m.ctl = createControls(v, want, { press: act, release, alt, wake: () => sound.wake(), save: () => save(m), tap: (x, y) => m.live?.tap(x, y) || tap.tap(x, y), over: (x, y) => m.live?.over(x, y) || tap.over(x, y), aimBegin: (x, y) => !m.leaving && !!m.live?.aimBegin?.(x, y), aimMove: (x, y) => !!m.live?.aimMove?.(x, y), aimEnd: (ok) => m.live?.aimEnd?.(ok) }); v.resize(); hud.ready();
}
export async function startSite(SITE, saved, art) {
  const m = createStage(SITE, saved, art), { g, S, v } = m;
  addPlayer(m);
  const visit = g.sites[S.id];
  if (SITE.hello && !visit.met && !Object.keys(S.machines).some((id) => g.mach[id].seen)) m.hud.say(SITE.hello);
  visit.met = true;
  save(m);
  requestAnimationFrame((ms) => { m.last = ms; frame(m, ms); });
  window.__home = { ready: true, map: SITE.id, g, S, hero: m.hero, cam: v.cam, camera: v.camera, scene: v.scene, npcs: m.npcs, pace: v.pace, info: v.renderer.info, offer: () => m.offer, press: (o) => press(m, o), get things() { return m.things; }, live: m.live, rules: m.rules, machines: Object.keys(MACHINE) };
}
