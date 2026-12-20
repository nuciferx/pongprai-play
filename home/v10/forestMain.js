// forestMain.js — แผนที่ป่าผืนแรก : ต่อผังป่า ภาพ กติกา และตัวเราเข้าด้วยกัน
import { Mesh, MeshStandardMaterial, PlaneGeometry } from 'three';
import { Bucket } from 'quad/mesh.js';
import { RULE } from './config.js';
import { blocksOf, footY, height, makeForest } from './forestPlan.js';
import { HOME_AT, enterForest, forestAct, forestGoalAt, forestOffers, forestThings } from './forestRules.js';
import { nextGoal, offerAt, revived, tick } from './rules.js';
import { RADIUS, createHero } from './hero.js';
import { createHud } from './hud.js';
import { createTapMove } from './tapMove.js';
import { wardrobe } from './wardrobe.js';
import { createSound } from './sound.js';
import { createControls, createView } from './view.js';
import { BITS, travel, writeSave } from './trip.js';
import * as look from './forestArt.js';
import { createVitals } from './vitalsPlay.js';

const v = createView({ height: footY, fog: [13, 36], shade: 0.88, haze: '#9FBF9A' }), want = { x: 0, y: 0 }, sound = createSound();
const SOUND = Object.freeze({ mushroom: 'gain', herb: 'cut', stick: 'log', scrap: 'rock', door: 'log', station: 'find' });
let F, g, vit, hero, hud, water, things, table, ctl, tap, protos, offer = null, saveIn = 0, leaving = false;

/** ของที่ยังไม่ถูกเก็บ รวมเป็นก้อนเดียว วาดใหม่เมื่อเก็บไป */
function drawFinds() {
  const b = new Bucket();
  F.finds.forEach((f, i) => { if (g.wild.got[i]) b.model({ parts: { m: protos[i] } }, { x: f.x, y: height(f.x, f.z), z: f.z }, 1, f.yaw); });
  v.put('finds', b);
}
/** พื้นมืดนอกขอบแผนที่ ไม่ให้เห็นช่องว่างตอนยืนใกล้ขอบ */
function skirt() {
  const m = new Mesh(new PlaneGeometry(140, 140), new MeshStandardMaterial({ color: '#33452A', roughness: 1 }));
  m.rotation.x = -Math.PI / 2; m.position.y = -0.45; m.receiveShadow = true; v.scene.add(m);
}
function scenes() {
  skirt();
  v.put('ground', look.ground(F), { cast: false }); water = look.water(F); v.scene.add(water.mesh);
  v.put('trees', look.trees(F), { mat: v.seeThrough(4.2) }); v.put('bridge', look.bridge()); v.put('blockade', look.blockade()); v.put('sign', look.homeSign());
  v.put('station', look.station(g.wild.door)); protos = F.finds.map((f, i) => look.find(f.kind, i)); drawFinds();
}

function play(events, at) {
  let lane = 0;
  const spot = { x: at.x, y: footY(at.x, at.z), z: at.z };
  for (const e of events) {
    if (BITS[e.type]) v.burst(spot, BITS[e.type], 8);
    if (SOUND[e.type]) sound.play(SOUND[e.type]);
    if (e.type === 'gain') { const [x, y] = v.onScreen(at, 0.8); hud.float(e.id, e.n, x - 20, y - lane++ * 30); sound.play('gain'); }
    if (e.type === 'say') { hud.say(e.text); if (events.length === 1) sound.play('no'); }
    if (['mushroom', 'herb', 'stick', 'scrap'].includes(e.type)) drawFinds();
    if (e.type === 'door') v.put('station', look.station(true));
    if (e.type === 'travel') { leaving = true; return travel(hud, g, HOME_AT, 'เดินกลับบ้าน…'); }
  }
  save();
}
function save() { if (!leaving) writeSave(g, hero, v.cam.yaw); }
function press(o) {
  if (!o || hero.busy || leaving) return;
  sound.wake();
  if (o.kind === 'drop') return hero.start(o, () => play(vit.pick(o.i), o.at));
  if (o.stop || !o.anim) return play(forestAct(g, F, o), o.at ?? hero.at);
  hero.start(o, () => play(forestAct(g, F, o), o.at));
}

let last = 0;
function frame(ms) {
  const real = Math.min(0.5, (ms - last) / 1000), dt = Math.min(0.05, real), t = ms / 1000; last = ms; v.time.value = t; v.adapt(real);
  hero.move(tap.steer(ctl.steer(), hero, dt), dt, vit.speed(ctl.running() || hud.running())); tick(g, dt);
  offer = leaving ? null : vit.offer(hero.at) ?? offerAt(g, things, hero.at, hero.yaw, table); tap.reach(hero, press);
  if ((hud.held() || ctl.holding()) && !hero.busy && offer?.anim && !offer.stop) press(offer);
  hero.update(dt, t); vit.update(dt, t, hero); water.update(t); v.light(g.min); v.follow(dt, hero.at); v.bits(dt);
  const q = nextGoal(g); v.point(forestGoalAt(g, F, q), hero.at, t, 2.3);
  hud.offer(offer); hud.hint(offer); hud.bag(g.bag, g.can); hud.goal(q, revived(g)); hud.clock(g.day, g.min);
  if ((saveIn += dt) > 5) { saveIn = 0; save(); }
  v.renderer.render(v.scene, v.camera); requestAnimationFrame(frame);
}
/** saved = { g, hero } จาก boot.js · g.where === 'forest' */
export async function start(saved, art) {
  F = makeForest(); g = saved.g; enterForest(g, F); things = forestThings(F); table = forestOffers(F); scenes();
  hero = createHero(v.scene, art, v.solid, saved.hero, { outfit: g.outfit, collide: blocksOf(F, RADIUS), height: footY }); v.cam.at.set(hero.at.x, 0.5, hero.at.z); v.cam.yaw = saved.camYaw ?? 0;
  hud = createHud({ move: (x, y) => { want.x = x; want.y = y; }, act: () => press(offer), alt: () => press(offer?.alt), dress: () => wardrobe(hud, hero, g), eat: () => vit.menu(), sound: () => hud.muted(sound.toggle()), again: () => hud.end(false), reset: () => { leaving = true; localStorage.removeItem(RULE.save); location.reload(); } });
  vit = createVitals({ v, g, hud, where: 'forest', height: footY, play, leave: () => { leaving = true; }, hero: () => hero });
  tap = createTapMove(v, footY, () => things, (t, p, yaw) => offerAt(g, [t], p, yaw, table));
  hud.muted(sound.muted()); ctl = createControls(v, want, { press: () => press(offer), alt: () => press(offer?.alt), wake: () => sound.wake(), save, tap: tap.tap, over: tap.over }); v.resize(); hud.ready();
  if (!g.wild.door) hud.say('ป่าทึบกว่าที่คิด เดินตามทางดินไปหาสถานีร้าง');
  save();
  requestAnimationFrame((ms) => { last = ms; frame(ms); });
  window.__home = { ready: true, map: 'forest', g, F, hero, cam: v.cam, pace: v.pace, info: v.renderer.info, offer: () => offer, press, things };
}
