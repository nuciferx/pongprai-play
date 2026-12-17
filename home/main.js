// main.js — ต่อทุกชิ้นเข้าด้วยกัน : ฉาก แสงตามเวลา กล้องตามตัว การกดปุ่ม และเหตุการณ์จากกติกา
import { Color, ConeGeometry, DirectionalLight, DoubleSide, Fog, HemisphereLight, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PCFSoftShadowMap, PerspectiveCamera, PointLight, Quaternion, Scene, Vector3, WebGLRenderer } from 'three';
import { Bucket } from 'quad/mesh.js';
import { PLACE, RULE } from './config.js';
import { height, makePlot } from './plot.js';
import { GOAL_AT, SOIL, act, listThings, newGame, nextGoal, offerAt, pack, revived, tick, unpack } from './rules.js';
import { createGround, createWater } from './ground.js';
import { createGarden } from './garden.js';
import { createBlocks, createHero } from './hero.js';
import { createHud } from './hud.js';
import { createFires } from './fire.js';
import { createSound } from './sound.js';
import * as scenery from './scenery.js';

const canvas = document.getElementById('view'), renderer = new WebGLRenderer({ canvas, antialias: true }), scene = new Scene(), camera = new PerspectiveCamera(38, 1, 0.3, 90);
const solid = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.93, side: DoubleSide }), time = { value: 0 }, coarse = matchMedia('(pointer: coarse)').matches;
const cam = { yaw: 0, pitch: 0.8, dist: 12, at: new Vector3() }, want = { x: 0, y: 0 }, keys = new Set();
const sun = new DirectionalLight('#FFE3B8', 2.8), sky = new HemisphereLight('#CFE6FF', '#7A6648', 1.15), lamp = new PointLight('#FFC46B', 0, 5);
let P, g, art, hero, hud, garden, ground, water, things, offer = null, sleeping = false, saveIn = 0;
const sound = createSound(), parts = {}, fx = {};

/* ---------- แสงตามเวลา ---------- [นาที, สีแดด, แรงแดด, สีฟ้า, แรงฟ้า] */
const DAY = [[300, '#FFB98A', 2, '#BFD0DC', 1.5], [390, '#FFDDB0', 3, '#D2E3E6', 1.75], [600, '#FFEACB', 3.3, '#CDE6E9', 1.75], [960, '#FFE0B0', 3.2, '#D6E6DF', 1.7], [1080, '#FFA566', 2.8, '#F0CBA6', 1.5], [1170, '#9A94D6', 1.2, '#5E6B96', 1], [1250, '#9DB0E6', 0.9, '#2B3757', 0.85], [1320, '#9DB0E6', 0.85, '#263150', 0.8]];
const _a = new Color(), _b = new Color();
function lightAt(min) {
  let i = DAY.findIndex((d) => d[0] >= min); i = i < 1 ? (i === 0 ? 1 : DAY.length - 1) : i;
  const [m0, s0, p0, k0, h0] = DAY[i - 1], [m1, s1, p1, k1, h1] = DAY[i], t = Math.max(0, Math.min(1, (min - m0) / (m1 - m0))), dark = Math.max(0, Math.min(1, (min - 1060) / 120));
  sun.color.copy(_a.set(s0)).lerp(_b.set(s1), t); sun.intensity = p0 + (p1 - p0) * t; sky.intensity = h0 + (h1 - h0) * t;
  scene.background.copy(_a.set(k0)).lerp(_b.set(k1), t); scene.fog.color.copy(scene.background);
  const a = Math.min(1, Math.max(0, (min - 330) / 800)); fx.sun = new Vector3(-9 + 18 * a, 9 + 6 * Math.sin(a * Math.PI), 6.5);
  fx.dark = dark;
  lamp.intensity = g.house ? dark * 6 : 0;
}
function stage() {
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFSoftShadowMap;
  scene.background = new Color('#CFE0E4'); scene.fog = new Fog('#CFE0E4', 19, 44);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(coarse ? 1024 : 2048); sun.shadow.bias = -0.001; sun.shadow.normalBias = 0.09;
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 45 });
  lamp.position.set(PLACE.house.x, 1.1, PLACE.house.z + PLACE.house.d / 2 + 0.5);
  fx.arrow = new Mesh(new ConeGeometry(0.2, 0.42, 4), new MeshBasicMaterial({ color: '#FFC94A' })); fx.arrow.rotation.x = Math.PI;
  fx.guide = new Mesh(new ConeGeometry(0.13, 0.34, 3), fx.arrow.material); fx.guide.rotation.order = 'YXZ';
  scene.add(fx.guide, sun, sun.target, sky, lamp, fx.arrow);
}

/* ---------- ของในฉาก ---------- */
function put(name, bucket, { cast = true } = {}) {
  if (parts[name]) { scene.remove(parts[name]); parts[name].geometry.dispose(); }
  const m = new Mesh(bucket.geometry(), solid); m.castShadow = cast; m.receiveShadow = true; scene.add(m); parts[name] = m;
}
const modelAt = (m, p, scale, yaw = 0) => { const b = new Bucket(); b.model(m, { x: p.x, y: height(p.x, p.z), z: p.z }, scale, yaw, ['fire_glow']); return b; };
const drawHouse = () => put('house', modelAt(art.buildings[g.house ? 'bldg_61_ruin_home_a' : 'bldg_59_ruin_house_a'], PLACE.house, 1.22, PLACE.house.yaw));
const drawShed = () => put('shed', scenery.shed(g.shed)), drawGate = () => put('gate', scenery.gate(g.gate <= 0));
function scenes() {
  put('forest', scenery.borderForest(P)); put('fence', scenery.fence(P)); put('village', scenery.villageView(P)); put('yard', scenery.yard(P, art)); put('ditch', scenery.ditch(P, g.pump > 1));
  put('pump', modelAt(art.buildings.bldg_69_item_pump, PLACE.pump, 0.72, 0)); put('car', modelAt(art.buildings.bldg_76_sub_car, PLACE.car, 1.5, 0.6));
  put('sign', modelAt(art.buildings.bldg_78_sub_sign, { x: 10.7, z: 3 }, 0.75, 0)); drawHouse(); drawShed(); drawGate();
}
/** กองไฟกลางลาน เตาหน้าบ้าน (ติดเมื่อซ่อมบ้านแล้ว) และปล่องควันหมู่บ้าน */
function hearths() {
  const H = PLACE.house, F = PLACE.fire, own = (x, z, y, size, more) => ({ x, z, y: height(x, z) + y, size, ...more });
  return [own(F.x, F.z, 0.08, 0.5, { light: 7, smoke: 1 }), own(H.x + 0.82, H.z + 1.23, 0.1, 0.24, { light: 3, smoke: 0.35, on: () => g.house }), ...scenery.SMOKE.map((o) => ({ ...o, size: 0.66, flame: false, smoke: 0.75 }))];
}
/** เศษที่กระเด็นตอนทำงาน */
function effects() {
  const fires = createFires(scene, hearths()), bits = new InstancedMesh(new IcosahedronGeometry(0.05, 0), new MeshStandardMaterial({ flatShading: true }), 60);
  const m = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3(), live = Array.from({ length: 60 }, () => ({ t: 9 })); let next = 0;
  bits.frustumCulled = false; scene.add(bits);
  fx.burst = (at, color, n = 9) => { for (let i = 0; i < n; i++) { const k = next++ % 60, a = Math.random() * 6.28, v = 0.5 + Math.random(); live[k] = { t: 0, x: at.x, y: at.y + 0.2, z: at.z, vx: Math.cos(a) * v, vy: 1.4 + Math.random() * 1.3, vz: Math.sin(a) * v }; bits.setColorAt(k, _a.set(color).multiplyScalar(0.8 + Math.random() * 0.4)); } bits.instanceColor.needsUpdate = true; };
  fx.update = (dt, t) => {
    fires.update(dt, t, fx.dark ?? 0, camera);
    live.forEach((b, i) => { b.t += dt; const on = b.t < 0.7; if (on) { b.vy -= 6 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; } bits.setMatrixAt(i, m.compose(p.set(b.x ?? 0, b.y ?? -9, b.z ?? 0), q, s.setScalar(on ? 1 - b.t : 0.0001))); });
    bits.instanceMatrix.needsUpdate = true;
  };
}

/* ---------- เหตุการณ์จากกติกา ---------- */
const onScreen = (at, up) => { const v = new Vector3(at.x, height(at.x, at.z) + up, at.z).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
const BITS = { cut: '#8FB04A', rock: '#A09A8E', log: '#A87743', soil: '#7A5334', gate: '#A87743', water: '#7FC9E0', house: '#C9A46B' };
function play(events, at) {
  const cut = events.filter((e) => e.type === 'cut'); let lane = 0;
  if (cut.length) { cut.forEach(garden.cut); ground.paint(cut.map((e) => (e.bed === undefined ? P.weeds[e.weed].cell : P.bed[e.bed]))); sound.play('cut'); }
  const spot = { x: at.x, y: height(at.x, at.z), z: at.z };
  for (const e of events) {
    if (BITS[e.type]) fx.burst(spot, BITS[e.type], e.type === 'house' ? 30 : 8);
    if (e.type === 'gain') { const [x, y] = onScreen(at, 0.8); hud.float(e.id, e.n, x - 20, y - lane++ * 30); sound.play('gain'); }
    if (e.type === 'say') { hud.say(e.text); if (events.length === 1) sound.play('no'); }
    if (e.type === 'soil') { garden.soil(); sound.play('soil'); }
    if (e.type === 'water') sound.play('water');
    if (['rock', 'log', 'fruit'].includes(e.type)) { garden.sync(); garden.shake(e.type, e.i); sound.play(e.type); }
    if (e.type === 'gate') { drawGate(); sound.play('log'); }
    if (e.type === 'shed') { drawShed(); sound.play('find'); }
    if (e.type === 'car' || e.type === 'pump') sound.play('find');
    if (e.type === 'house') { drawHouse(); sound.play('build'); }
    if (e.type === 'leave') hud.end(true, `ใช้เวลา ${g.day} วัน · ที่ดินฟื้นแล้ว ${revived(g)}%`);
  }
  save();
}
function save() { try { localStorage.setItem(RULE.save, pack(g, { x: hero.at.x, z: hero.at.z, yaw: hero.yaw })); } catch { /* เครื่องปิดที่เก็บ : เล่นต่อได้ แค่ไม่จำ */ } }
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

/* ---------- กล้องและปุ่ม ---------- */
function controls() {
  const touch = new Map(), MOVE = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
  const zoom = (k) => { cam.dist = Math.min(16, Math.max(5, cam.dist * k)); };
  canvas.addEventListener('pointerdown', (e) => { sound.wake(); canvas.setPointerCapture(e.pointerId); touch.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
  canvas.addEventListener('pointermove', (e) => {
    const p = touch.get(e.pointerId); if (!p) return;
    if (touch.size === 1) { cam.yaw -= (e.clientX - p.x) * 0.006; cam.pitch = Math.min(1.25, Math.max(0.38, cam.pitch + (e.clientY - p.y) * 0.004)); }
    else { const o = [...touch.entries()].find(([id]) => id !== e.pointerId)[1]; zoom(Math.hypot(p.x - o.x, p.y - o.y) / Math.max(20, Math.hypot(e.clientX - o.x, e.clientY - o.y))); }
    p.x = e.clientX; p.y = e.clientY;
  });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, (e) => touch.delete(e.pointerId));
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });
  addEventListener('keydown', (e) => { if (MOVE[e.code]) keys.add(e.code); if ((e.code === 'Space' || e.code === 'KeyE') && !e.repeat) { e.preventDefault(); keys.add('act'); press(offer); } if (e.code === 'KeyQ' && !e.repeat) press(offer?.alt); });
  addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'Space' || e.code === 'KeyE') keys.delete('act'); });
  addEventListener('blur', () => keys.clear()); addEventListener('pagehide', save); addEventListener('resize', resize);
  return () => { let x = want.x, y = want.y; for (const k of keys) if (MOVE[k]) { x += MOVE[k][0]; y += MOVE[k][1]; } const l = Math.max(1, Math.hypot(x, y)), c = Math.cos(cam.yaw), s = Math.sin(cam.yaw); return { x: (x * c + y * s) / l, z: (y * c - x * s) / l }; };
}
let ratio = Math.min(2, devicePixelRatio);
function resize() { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 46 : 36; camera.updateProjectionMatrix(); }
function follow(dt) {
  const k = 1 - Math.exp(-dt * 7), h = Math.cos(cam.pitch) * cam.dist;
  cam.at.lerp(new Vector3(hero.at.x, height(hero.at.x, hero.at.z) + 0.55, hero.at.z), k);
  camera.position.set(cam.at.x + Math.sin(cam.yaw) * h, cam.at.y + Math.sin(cam.pitch) * cam.dist, cam.at.z + Math.cos(cam.yaw) * h); camera.lookAt(cam.at);
  sun.target.position.copy(cam.at); sun.position.copy(cam.at).add(fx.sun);
}
/** เสียงฟืนปะทุ ดังขึ้นเมื่อเข้าใกล้กองไฟ */
function crackle(dt) {
  const near = 1 - Math.hypot(hero.at.x - PLACE.fire.x, hero.at.z - PLACE.fire.z) / 5.5;
  if (near > 0 && Math.random() < dt * 7) sound.play(Math.random() < 0.2 ? 'pop' : 'crack', near * near * (0.3 + Math.random() * 0.7) + 0.002);
}
/** ลดความคมลงเองเมื่อเครื่องวาดไม่ทัน */
const pace = { n: 0, t: 0 };
function adapt(dt) { pace.n++; pace.t += dt; if (pace.t < 2) return; const fps = pace.n / pace.t; pace.n = pace.t = 0; pace.fps = fps; if (fps < 38 && ratio > 1) { ratio = Math.max(1, ratio - 0.35); resize(); } }
function pointGoal(q, t) {
  const p = q && GOAL_AT[q.id]; fx.arrow.visible = !!p && Math.hypot(p.x - hero.at.x, p.z - hero.at.z) > 2.6; fx.guide.visible = fx.arrow.visible; if (!p) return;
  const a = Math.atan2(p.x - hero.at.x, p.z - hero.at.z), r = 0.85 + Math.sin(t * 4) * 0.05, gx = hero.at.x + Math.sin(a) * r, gz = hero.at.z + Math.cos(a) * r;   // ลูกศรเล็กข้างเท้าชี้ไปเป้าหมาย (เผื่ออยู่นอกจอ)
  fx.guide.position.set(gx, height(gx, gz) + 0.14, gz); fx.guide.rotation.set(Math.PI / 2, a, 0);
  fx.arrow.position.set(p.x, height(p.x, p.z) + (q.id === 'house' ? 3.5 : 2.3) + Math.sin(t * 3) * 0.14, p.z); fx.arrow.rotation.y = t * 1.5;
}

let last = 0, steer;
function frame(ms) {
  const real = Math.min(0.5, (ms - last) / 1000), dt = Math.min(0.05, real), t = ms / 1000; last = ms; time.value = t; adapt(real);
  const dir = steer(), deep = P.weeds.some((w, i) => g.weeds[i] && Math.hypot(w.x - hero.at.x, w.z - hero.at.z) < 0.5);
  if (!sleeping) { hero.move(dir, dt, deep ? RULE.weedSlow : 1); tick(g, dt); }
  offer = sleeping ? null : offerAt(g, things, hero.at, hero.yaw);
  if ((hud.held() || keys.has('act')) && !hero.busy && offer?.anim && !offer.stop) press(offer);
  hero.update(dt, t); garden.update(dt); water.update(t); lightAt(g.min); follow(dt); fx.update(dt, t); crackle(dt);
  const q = nextGoal(g); pointGoal(q, t); hud.offer(offer); hud.bag(g.bag, g.can); hud.goal(q, revived(g)); hud.clock(g.day, g.min);
  if ((saveIn += dt) > 5) { saveIn = 0; save(); }
  renderer.render(scene, camera); requestAnimationFrame(frame);
}
async function start() {
  art = await (await fetch(new URL('art.json', import.meta.url))).json(); P = makePlot();
  let saved = null; try { saved = unpack(localStorage.getItem(RULE.save), P); } catch { /* ที่เก็บถูกปิด */ }
  g = saved?.g ?? newGame(P); things = listThings(P); stage();
  const wild = new Map([...P.weeds.map((w, i) => [w.cell, () => g.weeds[i]]), ...P.bed.map((c, i) => [c, () => g.bed[i].s === SOIL.wild])]);
  ground = createGround(scene, P, solid, (c) => (wild.get(c)?.() ? 0 : 1)); water = createWater(scene); garden = createGarden(scene, P, g, art, solid, time); scenes(); effects();
  hero = createHero(scene, art, solid, saved?.hero ?? PLACE.start, createBlocks(P, g, scenery.YARD_BLOCKS)); cam.at.set(hero.at.x, 0.5, hero.at.z);
  hud = createHud({ move: (x, y) => { want.x = x; want.y = y; }, act: () => press(offer), alt: () => press(offer?.alt), sound: () => hud.muted(sound.toggle()), again: () => hud.end(false), reset: () => { removeEventListener('pagehide', save); localStorage.removeItem(RULE.save); location.reload(); } });
  hud.muted(sound.muted()); steer = controls(); resize(); hud.ready();
  if (!saved) hud.say(coarse ? 'ดันวงกลมซ้ายเพื่อเดิน กดปุ่มขวาค้างเพื่อถางหญ้า' : 'เดินด้วย WASD กด Space ค้างเพื่อถางหญ้า ลากเมาส์เพื่อหันกล้อง');
  requestAnimationFrame((ms) => { last = ms; frame(ms); });
  window.__home = { ready: true, g, P, hero, cam, pace, info: renderer.info, offer: () => offer, press, things };
}
start();
