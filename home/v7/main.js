// main.js — แผนที่ที่ดินของเรา : ต่อทุกชิ้นเข้าด้วยกัน และเล่นเหตุการณ์จากกติกา
import { PointLight } from 'three';
import { ITEM, PLACE, RULE, SITES, SPOT, STORE, VITAL } from './config.js';
import { stock } from './bag.js';
import { bagList, deposit, depositAll, keptList, withdraw } from './storage.js';
import { weight } from './vitals.js';
import { height, makePlot } from './plot.js';
import { GOAL_AT, SOIL, act, listThings, nextGoal, offerAt, revived, tick } from './rules.js';
import { createGround, createWater } from './ground.js';
import { createGarden } from './garden.js';
import { createBlocks, createHero } from './hero.js';
import { createHud } from './hud.js';
import { createTapMove } from './tapMove.js';
import { wardrobe } from './wardrobe.js';
import { createFires } from './fire.js';
import { createSound } from './sound.js';
import { createControls, createView } from './view.js';
import { BITS, travel, writeSave } from './trip.js';
import * as scenery from './scenery.js';
import { createMachines } from './machines3d.js';
import { pumpRig } from './pumpRig.js';
import { loadWalkIn, placeWalkIn } from './walkIn.js';
import { createVitals } from './vitalsPlay.js';
import { powered, recipes } from './machines.js';

const v = createView({ height }), lamp = new PointLight('#FFC46B', 0, 5), want = { x: 0, y: 0 }, sound = createSound();
let P, g, art, home, shed, vit, hero, hud, garden, ground, water, things, fires, ctl, mach, tap, offer = null, sleeping = false, saveIn = 0;

/* ---------- ของในฉาก (โมเดลชุด bl_farm วางด้วย scale 1 ผ่าน scenery.js) ---------- */
const drawCar = () => v.put('car', scenery.car(g.strip));
const drawGate = () => v.put('gate', scenery.gate(g.gate <= 0)), drawDitch = () => v.put('ditch', scenery.ditch(P, g.pump > 1));
function scenes() {
  v.put('forest', scenery.borderForest(P)); v.put('fence', scenery.fence()); v.put('village', scenery.villageView()); v.put('yard', scenery.yard()); drawDitch();
  v.put('sign', scenery.sign()); drawCar(); drawGate();
  lamp.position.set(scenery.PORCH.x, scenery.PORCH.y, scenery.PORCH.z + 0.25); v.scene.add(lamp);
}
/** กองไฟกลางลาน เตาฟืนในบ้านกับควันปล่อง (ติดเมื่อซ่อมบ้านแล้ว) และปล่องควันหมู่บ้าน */
function hearths() {
  const F = PLACE.fire, S = home.mark.stove, y0 = home.root.position.y, own = (x, z, y, size, more) => ({ x, z, y: height(x, z) + y, size, ...more });
  return [own(F.x, F.z, 0.08, 0.5, { light: 7, smoke: 1 }), { x: S.x, z: S.z + S.d / 2 - 0.08, y: y0 + 0.2, size: 0.12, light: 2.5, smoke: 0, on: () => g.house },
    { x: S.x, z: S.z, y: S.top, size: 0.2, flame: false, smoke: 0.35, on: () => g.house }, ...scenery.SMOKE.map((o) => ({ ...o, size: 0.66, flame: false, smoke: 0.75 }))];
}

/** จุดพื้นของอาคาร : สูงสุดของมุมทั้งสี่กับกลาง ไม่ให้ดินโผล่ทะลุพื้น (w d ตามแกนโมเดล หมุนตาม yaw) */
function floorAt(B) {
  const turn = Math.abs(Math.sin(B.yaw)) > 0.5, w = turn ? B.d : B.w, d = turn ? B.w : B.d;
  return { x: B.x, z: B.z, y: Math.max(...[[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => height(B.x + a * w / 2, B.z + b * d / 2))) };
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
    if (e.type === 'shed') { shed.open(true); sound.play('find'); }
    if (e.type === 'car' || e.type === 'strip') sound.play('find');
    if (e.type === 'strip') drawCar();
    if (e.type === 'inspect') { mach.peek(e.id); sound.play('find'); }
    if (e.type === 'fit') mach.fit(e.id, e.slot, e.part, { ...hero.at, y: height(hero.at.x, hero.at.z) });
    if (e.type === 'start') { mach.start(e.id, e.first); setTimeout(drawDitch, 1600); finale(); }
    if (e.type === 'craft') sound.play('craft');
    if (e.type === 'bench') bench();
    if (e.type === 'storage') openStore(e.i);
    if (e.type === 'stored') sound.play('craft');
    if (e.type === 'go') roads();
    if (e.type === 'house') sound.play('build');
    if (e.type === 'travel') { leaving = true; g.enter = e.to !== 'forest'; return travel(hud, g, g.enter ? { x: 0, z: 0 } : { x: SPOT.enter.x + 2.6, z: SPOT.enter.z, yaw: Math.PI / 2 }, SITES[e.to].caption); }
  }
  save();
}
let leaving = false;
/** โต๊ะช่าง : เลือกสูตร → ตัวเราตอกค้อนแล้วได้อะไหล่ */
function bench() {
  const use = (u) => Object.entries(u).map(([id, n]) => ({ text: `${ITEM[id]} ${Math.min(n, stock(g, id))}/${n}`, miss: stock(g, id) < n }));
  hud.choose('โต๊ะช่าง', recipes(g).map((r) => ({ icon: r.out, label: `${ITEM[r.out]}${r.n > 1 ? ' ×' + r.n : ''}`, sub: use(r.use), ok: r.ok })),
    (i) => hero.start({ kind: 'make', recipe: i, anim: 'hammer', tool: 'tool_hammer', ms: 1400, at: shed.mark.bench }, () => play(act(g, P, { kind: 'make', recipe: i }), hero.at)));
}
/** ที่ฝากของ : การ์ดสองฝั่ง กระเป๋า ↔ ที่ฝาก i · แตะย้ายทั้งกอง */
function openStore(i) {
  const read = () => ({ bag: bagList(g), kept: keptList(g, i), load: `แบกอยู่ ${Math.round(weight(g))}/${VITAL.carry} กก.` });
  hud.trade(STORE[i].name, read, (dir, id) => play(dir === 'in' ? deposit(g, i, id) : withdraw(g, i, id), hero.at), () => play(depositAll(g, i), hero.at));
}
/** ประตูฟาร์ม : เลือกว่าจะเดินไปไหน */
function roads() {
  const ids = Object.keys(SITES);
  hud.choose('จะไปไหน', ids.map((id) => ({ label: SITES[id].name, sub: SITES[id].note, ok: true })), (i) => press({ kind: 'travel', to: ids[i], label: '', anim: null, ms: 0 }));
}
/** ครบทั้งสามเครื่อง → การ์ดจบต้นแบบ (ครั้งเดียว) */
function finale() {
  if (g.won || !Object.values(g.mach).every((m) => m.on)) return;
  g.won = true; setTimeout(() => hud.end(true, `ใช้เวลา ${g.day} วัน · ที่ดินฟื้นแล้ว ${revived(g)}%`), 3600);
}
function save() { if (!leaving) writeSave(g, hero, v.cam.yaw); }
async function sleep() {
  if (sleeping) return; sleeping = true;
  await hud.curtain(() => { play(act(g, P, { kind: 'sleep' }), hero.at); garden.soil(); garden.sync(); hero.yaw = 0; }, `เช้าวันที่ ${g.day + 1}`);
  sleeping = false;
}
function press(o) {
  if (!o || hero.busy || sleeping || leaving) return;
  sound.wake();
  if (o.kind === 'drop') return hero.start(o, () => play(vit.pick(o.i), o.at));
  if (o.kind === 'sleep' && !o.stop) return sleep();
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
  if (!sleeping && !hud.picking()) { hero.move(tap.steer(dir, hero, dt), dt, (deep ? RULE.weedSlow : 1) * vit.slow()); tick(g, dt); }
  offer = sleeping || leaving || hud.picking() ? null : vit.offer(hero.at) ?? offerAt(g, things, hero.at, hero.yaw); tap.reach(hero, press);
  if ((hud.held() || ctl.holding()) && !hero.busy && offer?.anim && !offer.stop) press(offer);
  hero.update(dt, t); if (!sleeping) vit.update(dt, t, hero); home.update(dt, hero.at, v.camera.position); shed.update(dt, hero.at, v.camera.position); garden.update(dt); water.update(t); mach.update(dt, t);
  const dark = v.light(g.min), on = powered(g); lamp.intensity = on ? 2 + dark * 9 : g.house ? dark * 6 : 0; lamp.color.set(on ? '#FFF1D0' : '#FFC46B');
  v.follow(dt, hero.at); fires.update(dt, t, dark, v.camera); v.bits(dt); crackle(dt);
  const q = nextGoal(g); v.point(q && GOAL_AT[q.id], hero.at, t, q?.id === 'house' ? 3.5 : 2.3); hud.offer(offer); hud.hint(offer); hud.bag(g.bag, g.can); hud.goal(q, revived(g)); hud.clock(g.day, g.min);
  if ((saveIn += dt) > 5) { saveIn = 0; save(); }
  v.renderer.render(v.scene, v.camera); requestAnimationFrame(frame);
}
/** saved = { g, hero } จาก boot.js (ตรวจแล้ว) */
export async function start(saved, artData) {
  art = artData; scenery.useArt(art); P = makePlot(); g = saved.g;
  const [homeModel, shedModel] = await Promise.all([loadWalkIn('home_interior.glb'), loadWalkIn('shed_interior.glb')]);
  home = placeWalkIn(v.scene, homeModel, floorAt(PLACE.house), PLACE.house.yaw); shed = placeWalkIn(v.scene, shedModel, floorAt(PLACE.shed), PLACE.shed.yaw); shed.open(g.shed);
  things = listThings(P, { home, shed });
  const wild = new Map([...P.weeds.map((w, i) => [w.cell, () => g.weeds[i]]), ...P.bed.map((c, i) => [c, () => g.bed[i].s === SOIL.wild])]);
  ground = createGround(v.scene, P, v.solid, (c) => (wild.get(c)?.() ? 0 : 1)); water = createWater(v.scene); garden = createGarden(v.scene, P, g, art, v.solid, v.time); scenes();
  fires = createFires(v.scene, hearths());
  mach = createMachines(v, g, art, [{ id: 'pump', rig: pumpRig, at: { x: PLACE.pump.x, y: height(PLACE.pump.x, PLACE.pump.z), z: PLACE.pump.z, yaw: Math.PI / 2 }, scale: 1 }], sound, () => hero.at);
  hero = createHero(v.scene, art, v.solid, saved.hero, { outfit: g.outfit, collide: createBlocks(P, g, scenery.YARD_BLOCKS, [...home.walls, ...home.props, ...shed.walls, ...shed.props]), height }); v.cam.at.set(hero.at.x, 0.5, hero.at.z); v.cam.yaw = saved.camYaw ?? 0;
  hud = createHud({ move: (x, y) => { want.x = x; want.y = y; }, act: () => press(offer), alt: () => press(offer?.alt), dress: () => wardrobe(hud, hero, g), eat: () => vit.menu(), sound: () => hud.muted(sound.toggle()), again: () => hud.end(false), reset: () => { leaving = true; localStorage.removeItem(RULE.save); location.reload(); } });
  vit = createVitals({ v, g, hud, where: 'home', height, play, leave: () => { leaving = true; }, hero: () => hero });
  tap = createTapMove(v, height, () => things, (t, p, yaw) => (sleeping ? null : offerAt(g, [t], p, yaw)));
  hud.muted(sound.muted()); ctl = createControls(v, want, { press: () => press(offer), alt: () => press(offer?.alt), wake: () => sound.wake(), save, tap: tap.tap, over: tap.over }); v.resize(); hud.ready();
  if (saved.fresh) hud.say(v.coarse ? 'แตะพื้นเพื่อเดิน แตะของเพื่อลงมือ หรือดันวงกลมซ้ายกับกดปุ่มขวา' : 'คลิกที่พื้นเพื่อเดิน คลิกของเพื่อลงมือ หรือใช้ WASD กับ Space · ลากเมาส์เพื่อหันกล้อง');
  requestAnimationFrame((ms) => { last = ms; frame(ms); });
  window.__home = { ready: true, map: 'home', g, P, hero, cam: v.cam, pace: v.pace, info: v.renderer.info, offer: () => offer, press, things, screen: (t) => v.onScreen(t, 0.3) };
}
