// siteMain.js — ตัวเดินแผนที่สถานที่เก่า (โรงสีริมน้ำ ปั๊มน้ำมันเก่า) : ต่อผัง ภาพ กติกา เครื่องจักร และตัวเรา
// SITE จาก <id>Site.js = { id, view: { fog, shade, haze }, make(g) → S, scenes(v, S, g, art) → { update(dt, t, dark), finds() }, rigs: { [machineId]: factory }, hello }
// SITE.panels?({ g, hud, play }) → { [ชื่อแผง]() } เปิดแผงของแผนที่ (ร้านแลกของ บอร์ดงาน) เมื่อเกิดเหตุการณ์ { type: 'panel', panel }
//   S (ผัง) ต้องมี : height(x,z) footY?(x,z) slow?(x,z,g) ตัวคูณความเร็วจากพื้น start {x,z,yaw} exit?{x,z,r} doors?[] arrive?{} npcs?[] finds[] machines {id:{x,z,yaw,r,scale}} blocks(radius) → collide(p, from)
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

export async function startSite(SITE, saved, art) {
  const g = saved.g, S = SITE.make(g), foot = S.footY ?? S.height, collide = npcBlock(S.npcs, S.blocks(RADIUS), RADIUS), want = { x: 0, y: 0 }, sound = createSound();
  const v = createView({ height: foot, ...SITE.view });
  let hero, hud, vit, beasts, ctl, tap, panels = {}, offer = null, saveIn = 0, leaving = false, last = 0;
  enterSite(g, S);
  const things = siteThings(S), table = siteOffers(S), look = SITE.scenes(v, S, g, art);
  const list = Object.entries(S.machines).map(([id, m]) => ({ id, rig: SITE.rigs[id], at: { x: m.x, y: S.height(m.x, m.z), z: m.z, yaw: m.yaw ?? 0 }, scale: m.scale ?? 1 }));
  const npcs = createNpcs(v, S.npcs, foot);
  const mach = createMachines(v, g, art, list, sound, () => hero.at);

  const save = () => { if (!leaving) writeSave(g, hero, v.cam.yaw); };
  function play(events, at) {
    let lane = 0;
    const spot = { x: at.x, y: foot(at.x, at.z), z: at.z };
    for (const e of events) {
      if (BITS[e.type]) v.burst(spot, BITS[e.type], 8);
      if (e.type === 'gain') { const [x, y] = v.onScreen(at, 0.8); hud.float(e.id, e.n, x - 20, y - lane++ * 30); sound.play(e.n > 0 ? 'gain' : 'clank'); }
      if (e.type === 'say') { hud.say(e.text); if (events.length === 1) sound.play('no'); }
      if (e.type === 'find') { look.finds(); sound.play('find'); }
      if (e.type === 'inspect') { mach.peek(e.id); sound.play('find'); }
      if (e.type === 'fit') mach.fit(e.id, e.slot, e.part, { ...hero.at, y: foot(hero.at.x, hero.at.z) });
      if (e.type === 'start') mach.start(e.id, e.first);
      if (e.type === 'load') mach.sync();
      if (e.type === 'panel') panels[e.panel]?.();
      if (e.type === 'travel') { leaving = true; return e.to === 'home' ? travel(hud, g, FARM_AT, 'เดินกลับฟาร์ม…', SITE.id) : travel(hud, g, { x: hero.at.x, z: hero.at.z, yaw: hero.yaw }, e.caption ?? SITES[e.to].caption, SITE.id); }
    }
    save();
  }
  function press(o) {
    if (!o || hero.busy || leaving) return;
    sound.wake();
    if (beasts.press(o)) return;
    if (o.kind === 'drop') return hero.start(o, () => play(vit.pick(o.i), o.at));
    if (o.stop || !o.anim) return play(siteAct(g, S, o), o.at ?? hero.at);
    hero.start(o, () => play(siteAct(g, S, o), o.at));
  }
  function frame(ms) {
    const real = Math.min(0.5, (ms - last) / 1000), dt = Math.min(0.05, real), t = ms / 1000; last = ms; v.time.value = t; v.adapt(real);
    hero.move(tap.steer(ctl.steer(), hero, dt), dt, beasts.speed(vit, ctl.running() || hud.running()) * (S.slow?.(hero.at.x, hero.at.z, g) ?? 1)); tick(g, dt);
    offer = leaving ? null : beasts.offer(vit.offer(hero.at) ?? offerAt(g, things, hero.at, hero.yaw, table)); tap.reach(hero, press);
    if ((hud.held() || ctl.holding()) && !hero.busy && offer?.anim && !offer.stop) press(offer);
    hero.update(dt, t); vit.update(dt, t, hero); beasts.update(dt); npcs.update(dt, hero.at);
    const note = leaving ? null : doorNote(g, S, hero.at); if (note) hud.say(note.text); const dark = v.light(g.min); v.follow(dt, hero.at); v.bits(dt); look.update(dt, t, dark); mach.update(dt, t);
    const q = nextGoal(g); v.point(siteGoalAt(g, S, hero.at), hero.at, t, 2.4);
    hud.offer(offer); hud.hint(offer); hud.bag(g.bag, g.can); hud.goal(q, revived(g)); hud.clock(g.day, g.min);
    if ((saveIn += dt) > 5) { saveIn = 0; save(); }
    v.renderer.render(v.scene, v.camera); requestAnimationFrame(frame);
  }

  const arriving = !!g.enter; g.enter = false;
  const entry = arriving ? entryPoint(g, S) : saved.hero;
  g.came = null;
  hero = createHero(v.scene, art, v.solid, entry, { outfit: g.outfit, collide, height: foot }); v.cam.at.set(hero.at.x, 0.5, hero.at.z); v.cam.yaw = arriving ? (entry.cam ?? 0) : (saved.camYaw ?? 0);
  hud = createHud({ move: (x, y) => { want.x = x; want.y = y; }, act: () => press(offer), alt: () => press(offer?.alt), dress: () => wardrobe(hud, hero, g), eat: () => vit.menu(), sound: () => hud.muted(sound.toggle()), again: () => hud.end(false), reset: () => { leaving = true; localStorage.removeItem(RULE.save); location.reload(); } });
  vit = createVitals({ v, g, hud, where: SITE.id, height: foot, play, leave: () => { leaving = true; }, hero: () => hero });
  panels = SITE.panels?.({ g, hud, play: (events) => play(events, hero.at) }) ?? {};
  beasts = createBeasts({ v, g, hero, hud, where: SITE.id, art, height: foot, play, collide });
  tap = createTapMove(v, foot, () => things, (t, p, yaw) => offerAt(g, [t], p, yaw, table));
  hud.muted(sound.muted()); ctl = createControls(v, want, { press: () => press(offer), alt: () => press(offer?.alt), wake: () => sound.wake(), save, tap: tap.tap, over: tap.over }); v.resize(); hud.ready();
  const visit = g.sites[S.id];
  if (SITE.hello && !visit.met && !Object.keys(S.machines).some((id) => g.mach[id].seen)) hud.say(SITE.hello);
  visit.met = true;
  save();
  requestAnimationFrame((ms) => { last = ms; frame(ms); });
  window.__home = { ready: true, map: SITE.id, g, S, hero, cam: v.cam, scene: v.scene, npcs, info: v.renderer.info, offer: () => offer, press, things, machines: Object.keys(MACHINE) };
}
