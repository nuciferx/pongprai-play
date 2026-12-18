// main.js — แผนที่ที่ดินของเรา : ต่อทุกชิ้นเข้าด้วยกัน และเล่นเหตุการณ์จากกติกา
import { PointLight } from 'three';
import { Bucket } from 'quad/mesh.js';
import { PLACE, RULE, SPOT } from './config.js';
import { height, makePlot } from './plot.js';
import { GOAL_AT, SOIL, act, listThings, nextGoal, offerAt, revived, tick } from './rules.js';
import { createGround, createWater } from './ground.js';
import { createGarden } from './garden.js';
import { createBlocks, createHero } from './hero.js';
import { createHud } from './hud.js';
import { createFires } from './fire.js';
import { createSound } from './sound.js';
import { createControls, createView } from './view.js';
import { BITS, travel, writeSave } from './trip.js';
import * as scenery from './scenery.js';

const v = createView({ height }), lamp = new PointLight('#FFC46B', 0, 5), want = { x: 0, y: 0 }, sound = createSound();
let P, g, art, hero, hud, garden, ground, water, things, fires, ctl, offer = null, sleeping = false, saveIn = 0;

/* ---------- ของในฉาก ---------- */
const modelAt = (m, p, scale, yaw = 0) => { const b = new Bucket(); b.model(m, { x: p.x, y: height(p.x, p.z), z: p.z }, scale, yaw, ['fire_glow']); return b; };
const drawHouse = () => v.put('house', modelAt(art.buildings[g.house ? 'bldg_61_ruin_home_a' : 'bldg_59_ruin_house_a'], PLACE.house, 1.22, PLACE.house.yaw));
const drawShed = () => v.put('shed', scenery.shed(g.shed)), drawGate = () => v.put('gate', scenery.gate(g.gate <= 0)), drawDitch = () => v.put('ditch', scenery.ditch(P, g.pump > 1));
function scenes() {
  v.put('forest', scenery.borderForest(P)); v.put('fence', scenery.fence(P)); v.put('village', scenery.villageView(P)); v.put('yard', scenery.yard(P, art)); drawDitch();
  v.put('pump', modelAt(art.buildings.bldg_69_item_pump, PLACE.pump, 0.72, 0)); v.put('car', modelAt(art.buildings.bldg_76_sub_car, PLACE.car, 1.5, 0.6));
  v.put('sign', modelAt(art.buildings.bldg_78_sub_sign, { x: 10.7, z: 3 }, 0.75, 0)); drawHouse(); drawShed(); drawGate();
  lamp.position.set(PLACE.house.x, 1.1, PLACE.house.z + PLACE.house.d / 2 + 0.5); v.scene.add(lamp);
}
/** กองไฟกลางลาน เตาหน้าบ้าน (ติดเมื่อซ่อมบ้านแล้ว) และปล่องควันหมู่บ้าน */
function hearths() {
  const H = PLACE.house, F = PLACE.fire, own = (x, z, y, size, more) => ({ x, z, y: height(x, z) + y, size, ...more });
  return [own(F.x, F.z, 0.08, 0.5, { light: 7, smoke: 1 }), own(H.x + 0.82, H.z + 1.23, 0.1, 0.24, { light: 3, smoke: 0.35, on: () => g.house }), ...scenery.SMOKE.map((o) => ({ ...o, size: 0.66, flame: false, smoke: 0.75 }))];
}

/* ---------- เหตุการณ์จากกติกา ---------- */
function play(events, at) {
  const cut = events.filter((e) => e.type === 'cut'); let lane = 0;
  if (cut.length) { cut.forEach(garden.cut); ground.paint(cut.map((e) => (e.bed === undefined ? P.weeds[e.weed].cell : P.bed[e.bed]))); sound.play('cut'); }
  const spot = { x: at.x, y: height(at.x, at.z), z: at.z };
  for (const e of events) {
    if (BITS[e.type]) v.burst(spot, BITS[e.type], e.type === 'house' ? 30 : 8);
    if (e.type === 'gain') { const [x, y] = v.onScreen(at, 0.8); hud.float(e.id, e.n, x - 20, y - lane++ * 30); sound.play('gain'); }
    if (e.type === 'say') { hud.say(e.text); if (events.length === 1) sound.play('no'); }
    if (e.type === 'soil') { garden.soil(); sound.play('soil'); }
    if (e.type === 'water') sound.play('water');
    if (['rock', 'log', 'fruit'].includes(e.type)) { garden.sync(); garden.shake(e.type, e.i); sound.play(e.type); }
    if (e.type === 'gate') { drawGate(); sound.play('log'); }
    if (e.type === 'shed') { drawShed(); sound.play('find'); }
    if (e.type === 'car' || e.type === 'pump') sound.play('find');
    if (e.type === 'fixed') { drawDitch(); sound.play('build'); hud.end(true, `ใช้เวลา ${g.day} วัน · ที่ดินฟื้นแล้ว ${revived(g)}%`); }
    if (e.type === 'house') { drawHouse(); sound.play('build'); }
    if (e.type === 'travel') { leaving = true; return travel(hud, g, { x: SPOT.enter.x + 2.6, z: SPOT.enter.z, yaw: Math.PI / 2 }, 'เดินเข้าป่า…'); }
  }
  save();
}
let leaving = false;
function save() { if (!leaving) writeSave(g, hero, v.cam.yaw); }
async function sleep() {
  if (sleeping) return; sleeping = true;
  await hud.curtain(() => { play(act(g, P, { kind: 'sleep' }), hero.at); garden.soil(); garden.sync(); hero.yaw = 0; }, `เช้าวันที่ ${g.day + 1}`);
  sleeping = false;
}
function press(o) {
  if (!o || hero.busy || sleeping) return;
  sound.wake();
  if (o.kind === 'sleep') return sleep();
  if (o.stop || !o.anim) return play(act(g, P, o), o.at ?? hero.at);
  hero.start(o, () => play(act(g, P, o), o.at));
}
/** เสียงฟืนปะทุ ดังขึ้นเมื่อเข้าใกล้กองไฟ */
function crackle(dt) {
  const near = 1 - Math.hypot(hero.at.x - PLACE.fire.x, hero.at.z - PLACE.fire.z) / 5.5;
  if (near > 0 && Math.random() < dt * 7) sound.play(Math.random() < 0.2 ? 'pop' : 'crack', near * near * (0.3 + Math.random() * 0.7) + 0.002);
}

let last = 0;
function frame(ms) {
  const real = Math.min(0.5, (ms - last) / 1000), dt = Math.min(0.05, real), t = ms / 1000; last = ms; v.time.value = t; v.adapt(real);
  const dir = ctl.steer(), deep = P.weeds.some((w, i) => g.weeds[i] && Math.hypot(w.x - hero.at.x, w.z - hero.at.z) < 0.5);
  if (!sleeping) { hero.move(dir, dt, deep ? RULE.weedSlow : 1); tick(g, dt); }
  offer = sleeping ? null : offerAt(g, things, hero.at, hero.yaw);
  if ((hud.held() || ctl.holding()) && !hero.busy && offer?.anim && !offer.stop) press(offer);
  hero.update(dt, t); garden.update(dt); water.update(t);
  const dark = v.light(g.min); lamp.intensity = g.house ? dark * 6 : 0;
  v.follow(dt, hero.at); fires.update(dt, t, dark, v.camera); v.bits(dt); crackle(dt);
  const q = nextGoal(g); v.point(q && GOAL_AT[q.id], hero.at, t, q?.id === 'house' ? 3.5 : 2.3); hud.offer(offer); hud.bag(g.bag, g.can); hud.goal(q, revived(g)); hud.clock(g.day, g.min);
  if ((saveIn += dt) > 5) { saveIn = 0; save(); }
  v.renderer.render(v.scene, v.camera); requestAnimationFrame(frame);
}
/** saved = { g, hero } จาก boot.js (ตรวจแล้ว) */
export async function start(saved, artData) {
  art = artData; P = makePlot(); g = saved.g; things = listThings(P);
  const wild = new Map([...P.weeds.map((w, i) => [w.cell, () => g.weeds[i]]), ...P.bed.map((c, i) => [c, () => g.bed[i].s === SOIL.wild])]);
  ground = createGround(v.scene, P, v.solid, (c) => (wild.get(c)?.() ? 0 : 1)); water = createWater(v.scene); garden = createGarden(v.scene, P, g, art, v.solid, v.time); scenes();
  fires = createFires(v.scene, hearths());
  hero = createHero(v.scene, art, v.solid, saved.hero, { collide: createBlocks(P, g, scenery.YARD_BLOCKS), height }); v.cam.at.set(hero.at.x, 0.5, hero.at.z); v.cam.yaw = saved.camYaw ?? 0;
  hud = createHud({ move: (x, y) => { want.x = x; want.y = y; }, act: () => press(offer), alt: () => press(offer?.alt), sound: () => hud.muted(sound.toggle()), again: () => hud.end(false), reset: () => { leaving = true; localStorage.removeItem(RULE.save); location.reload(); } });
  hud.muted(sound.muted()); ctl = createControls(v, want, { press: () => press(offer), alt: () => press(offer?.alt), wake: () => sound.wake(), save }); v.resize(); hud.ready();
  if (saved.fresh) hud.say(v.coarse ? 'ดันวงกลมซ้ายเพื่อเดิน กดปุ่มขวาค้างเพื่อถางหญ้า' : 'เดินด้วย WASD กด Space ค้างเพื่อถางหญ้า ลากเมาส์เพื่อหันกล้อง');
  requestAnimationFrame((ms) => { last = ms; frame(ms); });
  window.__home = { ready: true, map: 'home', g, P, hero, cam: v.cam, pace: v.pace, info: v.renderer.info, offer: () => offer, press, things };
}
