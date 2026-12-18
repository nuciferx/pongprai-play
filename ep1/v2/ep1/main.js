// main.js — ที่ 1 สถานีริมห้วย : ต่อผัง น้ำ ภาพ กติกา ตัวเรา และฉากจบเข้าด้วยกัน
import { Mesh, MeshStandardMaterial, PlaneGeometry } from 'three';
import { SPOT } from '../home-plot/config.js';
import * as wood from '../home-plot/forestArt.js';
import { RADIUS, createHero } from '../home-plot/hero.js';
import { offerAt } from '../home-plot/rules.js';
import { createSound } from '../home-plot/sound.js';
import { createControls, createView } from '../home-plot/view.js';
import { createAudio } from './audio.js';
import { CLOCK, EP, ITEM, SAVE, TEXT } from './config.js';
import { createFlood, wade } from './flood.js';
import { createHud } from './hud.js';
import { createPov } from './pov.js';
import * as look from './look.js';
import { blocksOf, footOf, height, makePlace, stationWall } from './plan.js';
import { OFFERS, drop, droppable, goalOf, newStory, quake, reached, storyAct, storyThings, weight } from './story.js';
import { GRID, createWater } from './water.js';
import { createWaterLook } from './waterLook.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ramp = (a, b, v) => Math.max(0, Math.min(1, (v - a) / (b - a)));
const F = makePlace(), want = { x: 0, y: 0 }, sound = createSound(), audio = createAudio(() => sound.muted());
let g = newStory();
const foot = footOf({ get bridge() { return g.bridge; } });
const water = createWater({ ground: height, wall: stationWall, level: EP.waterY, inflow: (x, z) => z < -19.6, outflow: (x, z) => z > 19 });
const flood = createFlood(water);
/** จุดที่ตัวเรายืน : พื้น/สะพาน หรือลอยเมื่อน้ำลึกเกินตัว */
const floor = (x, z) => Math.max(foot(x, z), water.surface(x, z) - 0.95);
const v = createView({ height: floor, fog: [13, 36], shade: 0.88, haze: '#9FBF9A' });
const fx = { tip: 0, shake: 0, roar: 0, quake: 0, clock: 0, lock: false, endT: -1, fog: [13, 36] };
let hero, hud, ctl, wlook, blocks, pov, offer = null, checkpoint = null, last = 0;

/* ---------- ภาพ ---------- */
function skirt() {
  const m = new Mesh(new PlaneGeometry(140, 140), new MeshStandardMaterial({ color: '#33452A', roughness: 1 }));
  m.rotation.x = -Math.PI / 2; m.position.y = -0.45; m.receiveShadow = true; v.scene.add(m);
}
function unput(name) { const m = v.parts[name]; if (m) { v.scene.remove(m); m.geometry.dispose(); delete v.parts[name]; } }
/** วาดของที่เปลี่ยนตามสถานะ : ของบนพื้น สะพาน ประตูสถานี */
function dress() {
  v.put('items', look.items(g.items));
  if (g.bridge === 'ok') v.put('bridge', wood.bridge()); else if (g.bridge === 'fixed') v.put('bridge', look.fixedBridge()); else unput('bridge');
  v.put('station', wood.station(g.door));
}
function scenes() {
  skirt();
  v.put('ground', wood.ground(F), { cast: false }); v.put('trees', wood.trees(F), { mat: v.seeThrough(4.2) });
  v.put('blockade', wood.blockade()); v.put('log', look.southLog()); v.put('cairn', look.cairn());
  wlook = createWaterLook(v.scene, water); dress();
}

/* ---------- เหตุการณ์ ---------- */
function play(events, at) {
  const spot = { x: at.x, y: foot(at.x, at.z), z: at.z };
  for (const e of events) {
    if (e.type === 'say') { hud.say(e.text); if (events.length === 1) sound.play('no'); }
    if (e.type === 'pick') { v.burst(spot, '#A09A8E', 6); sound.play('gain'); dress(); }
    if (e.type === 'drop') { sound.play('log'); dress(); }
    if (e.type === 'door') { sound.play('log'); dress(); }
    if (e.type === 'fixed') { v.burst(spot, '#A87743', 12); sound.play('build'); audio.creak(); dress(); }
    if (e.type === 'glass') quakeLater();
  }
}
/** แก้วสั่น → 2.5 วิ → แผ่นดินไหว : สะพานหัก ของร่วง น้ำเริ่มนับเวลา */
async function quakeLater() {
  await wait(2500);
  quake(g); flood.start(); fx.shake = 5; fx.quake = 1; dress();
  const B = EP.bridge; wlook.log(B.x, B.z + 0.3, Math.PI / 2);
  v.burst({ x: B.x, y: EP.waterY + 0.3, z: B.z }, '#A87743', 14); v.burst({ x: SPOT.deep.x, y: 0.5, z: SPOT.deep.z }, '#7A5334', 16);
  hud.say(TEXT.quake); checkpoint = snap();
  await wait(5000); hud.say(TEXT.after);
  await wait(5500); hud.say(TEXT.spill);
}
function onFlood(e) {
  if (e.type === 'roar') { fx.roar = 12; hud.say(TEXT.roar); }
  if (e.type === 'leaves') wlook.leaves(upstream());
  if (e.type === 'surge') { wlook.logs(true); audio.creak(); }
}
/** ช่องน้ำเหนือน้ำของตัวเรา สำหรับโรยใบไม้นำหน้าน้ำ */
function upstream() {
  const p = hero.at, spots = [];
  water.cellsWhere((x, z, b, d) => d > 0.2 && z > p.z - 11 && z < p.z - 1 && Math.abs(x - p.x) < 9).forEach((i, k) => { if (k % 3 === 0) spots.push({ x: water.xOf(i), z: water.zOf(i) }); });
  return spots;
}

/* ---------- จุดตั้งหลัก : หลังแผ่นดินไหว ---------- */
function snap() { return { g: structuredClone(g), water: water.save(), flood: structuredClone(flood.save()), look: structuredClone(wlook.save()), at: { ...hero.at }, yaw: hero.yaw, clock: fx.clock }; }
async function fail() {
  fx.lock = true; hero.busy = null;
  await hud.curtain(() => {
    const c = checkpoint; g = structuredClone(c.g); water.load(c.water); flood.load(structuredClone(c.flood)); wlook.load(c.look);
    Object.assign(hero.at, c.at); hero.yaw = c.yaw; fx.clock = c.clock; dress();
  }, TEXT.lostAt);
  fx.lock = false;
}
function finish() {
  g.phase = 'end'; flood.end(); hud.playing(false); hero.busy = null; fx.endT = 0; fx.lock = true;
  try { localStorage.setItem(SAVE, JSON.stringify({ v: 1, done: true, bag: g.bag, bridge: g.bridge })); } catch { /* เล่นต่อได้ แค่ไม่จำ */ }
}
function ending(dt) {
  const t0 = fx.endT; fx.endT += dt; const at = fx.endT;
  if (t0 < 3 && at >= 3) hud.say(TEXT.end1);
  if (t0 < 10 && at >= 10) hud.say(TEXT.end2);
  if (t0 < 16 && at >= 16) hud.end(g.bag);
  const S = SPOT.station, k = Math.min(1, dt * 0.8);
  if (pov.on) { v.cam.pitch += (0.88 - v.cam.pitch) * k; return hero.at; }
  const yaw = Math.atan2(hero.at.x - S.x, hero.at.z - S.z);
  v.cam.yaw += Math.atan2(Math.sin(yaw - v.cam.yaw), Math.cos(yaw - v.cam.yaw)) * k; v.cam.dist += (15 - v.cam.dist) * k; v.cam.pitch += (0.72 - v.cam.pitch) * k;
  return { x: hero.at.x + (S.x - hero.at.x) * 0.8, z: hero.at.z + (S.z - hero.at.z) * 0.8 };
}

/* ---------- ต่อเฟรม ---------- */
function press(o) {
  if (!o || hero.busy || fx.lock) return;
  sound.wake(); audio.wake();
  if (o.stop || !o.anim) return play(storyAct(g, o), o.at ?? hero.at);
  hero.start(o, () => play(storyAct(g, o), o.at));
}
function alt() { if (!hero.busy && !fx.lock) { sound.wake(); audio.wake(); play(drop(g, hero.at), hero.at); } }
/** เดิน + น้ำดัน · หลุดปลายน้ำ = ตั้งหลักใหม่ */
function walk(dt) {
  const w = wade(water, foot, hero.at.x, hero.at.z);
  hero.move(fx.lock ? { x: 0, z: 0 } : ctl.steer(), dt, w.slow);
  if (w.px || w.pz) { if (w.state === 'swept') hero.busy = null; const from = { ...hero.at }; hero.at.x += w.px * dt; hero.at.z += w.pz * dt; blocks(hero.at, from); }
  if (w.state === 'swept' && hero.at.z > EP.lost && !fx.lock) fail();
  return w;
}
/** ภาพและเสียงตามน้ำตรงตัว : เซ ขอบจอมืด อู้อี้ กล้องต่ำ ฝนหมอกขั้นท้าย */
function feel(dt, t, w) {
  const tip = w.state === 'swept' ? 0.22 : w.state === 'stagger' ? 0.1 : 0;
  hero.root.rotation.z = Math.sin(t * 7) * tip; fx.tip = tip / 0.22;
  const deep = ramp(0.4, 1.05, w.d), rumble = fx.roar > 0 ? Math.min(1, (12 - fx.roar) / 4) * Math.min(1, fx.roar / 3) : 0;
  fx.roar = Math.max(0, fx.roar - dt); fx.quake = Math.max(0, fx.quake - dt * 0.2);
  hud.dim(deep * 0.85);
  audio.update({ river: Math.min(1, near() / 3), roar: rumble, quake: fx.quake, muffle: deep });
  const late = fx.endT >= 0 ? [16, 70] : flood.stage >= 2 ? [8, 27] : [13, 36], k = Math.min(1, dt * 0.3);
  fx.fog = fx.fog.map((f, i) => f + (late[i] - f) * k); v.scene.fog.near = fx.fog[0]; v.scene.fog.far = fx.fog[1];
  return deep;
}
/** เสียงห้วยรอบตัว : ความเร็ว × ความลึก ใน 8 จุดรอบ */
function near() {
  let s = 0;
  for (let i = 0; i < 8; i++) { const x = hero.at.x + Math.cos(i * 0.785) * 2.5, z = hero.at.z + Math.sin(i * 0.785) * 2.5, [a, b] = water.vel(x, z); s += Math.hypot(a, b) * Math.min(1, water.depth(x, z)); }
  return s + (water.depth(hero.at.x, hero.at.z) > 0.15 ? 0.6 : 0);
}
function camera(dt, t, deep) {
  const focus = fx.endT >= 0 ? ending(dt) : hero.at;
  v.follow(dt, focus);
  fx.shake = Math.max(0, fx.shake - dt); const s = Math.min(1, fx.shake / 2) * 0.22;
  if (pov.on) return pov.update(dt, t, { tip: fx.tip, shake: s * 0.6, deep }, fx.endT >= 0 ? SPOT.station : null);
  v.camera.position.x += (Math.random() - 0.5) * s; v.camera.position.y += (Math.random() - 0.5) * s - deep * 1.2;
}
function ui(t) {
  const q = goalOf(g, F, hero.at), id = droppable(g);
  v.point(fx.lock ? null : q.at, hero.at, t);
  hud.offer(offer); hud.drop(fx.lock || !id ? null : ITEM[id].name); hud.bag(g.bag, weight(g)); hud.goal(q.text); hud.clock(CLOCK.start + fx.clock * CLOCK.perSec);
}
function frame(ms) {
  const real = Math.min(0.5, (ms - last) / 1000), dt = Math.min(0.05, real), t = ms / 1000; last = ms; v.time.value = t; v.adapt(real);
  fx.clock += dt;
  for (const e of flood.update(dt)) onFlood(e);
  water.run(dt);
  const w = walk(dt); hero.update(dt, t); const deep = feel(dt, t, w);
  wlook.update(dt, t, flood.mud);
  offer = fx.lock ? null : offerAt(g, storyThings(g, F), hero.at, hero.yaw, OFFERS);
  if ((hud.held() || ctl.holding()) && !hero.busy && offer?.anim && !offer.stop) press(offer);
  v.light(CLOCK.start + fx.clock * CLOCK.perSec); camera(dt, t, deep); v.bits(dt); ui(t);
  if (reached(g, hero.at)) finish();
  v.renderer.render(v.scene, v.camera); requestAnimationFrame(frame);
}

async function start() {
  const art = await fetch(new URL('../home-plot/art.json', import.meta.url)).then((r) => r.json());
  for (let i = 0; i < 600; i++) { flood.update(GRID.dt); water.step(); }   // ปล่อยห้วยไหลจนนิ่งก่อนเริ่ม
  scenes(); blocks = blocksOf(F, RADIUS);
  hero = createHero(v.scene, art, v.solid, EP.start, { collide: blocks, height: floor });
  v.cam.at.set(hero.at.x, 0.5, hero.at.z); v.cam.yaw = 0; pov = createPov(v, hero, floor);
  hud = createHud({ move: (x, y) => { want.x = x; want.y = y; }, act: () => press(offer), alt, sound: () => hud.muted(sound.toggle()), look: () => hud.look(pov.toggle()), reset: () => location.reload() });
  hud.muted(sound.muted()); hud.look(pov.on); ctl = createControls(v, want, { press: () => press(offer), alt, wake: () => { sound.wake(); audio.wake(); }, save: () => {} });
  v.resize(); hud.ready(); hud.say(TEXT.open);
  requestAnimationFrame((ms) => { last = ms; frame(ms); });
  window.__ep1 = { g: () => g, quake: quakeLater, hero, water, flood, fx, press, offer: () => offer, finish, info: v.renderer.info, pace: v.pace };
}
start();
