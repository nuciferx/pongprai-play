// main.js — ฉาก แสง กล้อง และการแตะ ของตัวอย่างแผนที่ Irregular Quad
import { AmbientLight, BufferGeometry, Color, ConeGeometry, DirectionalLight, DoubleSide, Float32BufferAttribute, Fog, HemisphereLight, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial, PCFSoftShadowMap, PerspectiveCamera, PointLight, Raycaster, Scene, Vector2, Vector3, WebGLRenderer } from 'three';
import { KIND, makeWorld } from './world.js';
import { buildTerrain, gridLines, makeSurface } from './terrain.js';
import { buildProps } from './props.js';
import { centerOf } from './grid.js';

const CYCLE = [KIND.house, KIND.field, KIND.forest, KIND.grass], SAY = { house: 'บ้าน', field: 'แปลงปลูก', forest: 'ต้นไม้', grass: 'ที่ว่าง' };
const SKY = '#D3E4EA', ART = './art.json';
const $ = (id) => document.getElementById(id);
const canvas = $('view'), renderer = new WebGLRenderer({ canvas, antialias: true }), scene = new Scene(), camera = new PerspectiveCamera(32, 1, 0.5, 220);
const st = { W: null, S: null, road: null, edits: new Map(), seed: 1, meshes: [], lines: null, pick: null, art: null, grid: false };
const cam = { yaw: 0.62, pitch: 0.72, dist: 52, target: new Vector3() };

function stage() {
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  scene.background = new Color(SKY); scene.fog = new Fog(SKY, 120, 260);
  const sun = new DirectionalLight('#FFE3B8', 2.9);
  sun.position.set(-22, 30, 17); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0009; sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 90 });
  scene.add(sun, new HemisphereLight('#CFE6FF', '#6B5B45', 1.1), new AmbientLight('#FFFFFF', 0.14));
}
const solid = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92, side: DoubleSide });
const wet = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.25, metalness: 0.05, transparent: true, opacity: 0.84, side: DoubleSide });
const flame = new Mesh(new ConeGeometry(0.13, 0.36, 6), new MeshBasicMaterial({ color: '#FFB347' })), glow = new PointLight('#FF9A3C', 3, 4);
scene.add(flame, glow);

function put(bucket, material, { cast = true } = {}) {
  const m = new Mesh(bucket.geometry(), material);
  m.castShadow = cast; m.receiveShadow = true;
  scene.add(m); st.meshes.push(m);
  return m;
}
/** สร้างภาพใหม่จากผัง (ตอนเปลี่ยนแผนที่ หรือแตะวางของ) */
function draw() {
  for (const m of st.meshes) { scene.remove(m); m.geometry.dispose(); }
  st.meshes = [];
  const kind = st.W.kind, shown = { ...st.W, kind: kind.map((k, c) => st.edits.get(c) ?? k) }, T = buildTerrain(shown, st.S);
  st.land = put(T.land, solid); st.water = put(T.water, wet, { cast: false });
  const P = buildProps({ ...shown, fields: st.W.fields.map((f) => ({ ...f, cells: f.cells.filter((c) => !st.edits.has(c)) })).filter((f) => f.cells.length > 1), orchard: st.W.orchard.filter((c) => !st.edits.has(c)) }, st.S, T.road, st.art, st.edits);
  put(P.props, solid); put(P.nature, solid);
  renderer.shadowMap.needsUpdate = true;
}
function lineMesh(pos, color, opacity) {
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  return new LineSegments(g, new LineBasicMaterial({ color, transparent: true, opacity }));
}
function load(seed) {
  st.seed = seed; st.edits.clear(); st.W = makeWorld(seed); st.S = makeSurface(st.W);
  draw();
  if (st.lines) scene.remove(st.lines);
  st.lines = lineMesh(gridLines(st.W, st.S), '#FFF8E0', 0.5); st.lines.visible = st.grid; scene.add(st.lines);
  select(null);
  const v = st.W.grid.verts[st.W.plaza]; flame.position.set(v.x, 0.24, v.z); glow.position.set(v.x, 0.6, v.z);
  $('seed').textContent = 'แผนที่ ' + seed;
}

// ---------- กล้อง ----------
function aim() {
  const h = Math.cos(cam.pitch) * cam.dist;
  camera.position.set(cam.target.x + Math.sin(cam.yaw) * h, cam.target.y + Math.sin(cam.pitch) * cam.dist, cam.target.z + Math.cos(cam.yaw) * h);
  camera.lookAt(cam.target);
}
function orbit(dx, dy) { cam.yaw -= dx * 0.006; cam.pitch = Math.min(1.45, Math.max(0.12, cam.pitch + dy * 0.005)); }
function pan(dx, dy) {
  const k = cam.dist / innerHeight * 0.62, s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
  cam.target.x = Math.max(-18, Math.min(18, cam.target.x - (dx * c + dy * s) * k)); cam.target.z = Math.max(-18, Math.min(18, cam.target.z - (dy * c - dx * s) * k));
}
function zoom(k) { cam.dist = Math.min(95, Math.max(5, cam.dist * k)); }
const fit = () => (innerWidth < innerHeight ? 1.75 : 1);
const VIEWS = {
  wide: () => [-0.5, 0, 0.5, 0.5, 0.62, 52 * (fit() > 1 ? 2.15 : 1)],
  village: () => { const v = st.W.grid.verts[st.W.plaza]; return [v.x, 0, v.z, 0.5, 0.56, 17 * fit()]; },
  river: () => { const c = st.W.road.find((k) => !st.W.level[k]), p = st.W.center[c]; return [p.x, 0, p.z, 0.15, 0.42, 14 * fit()]; },
  farm: () => { const p = st.W.center[st.W.fields[0].cells[0]]; return [p.x, 0, p.z, 0.4, 0.75, 13 * fit()]; },
  mountain: () => [-8.5, 2.2, -8, 0.55, 0.36, 25 * fit()],
  ruins: () => { const c = st.W.road[Math.floor(st.W.road.length * 0.8)], p = st.W.center[c]; return [p.x, 0.7, p.z, -0.45, 0.42, 16 * fit()]; },
};
function setView(name) { const [x, y, z, yaw, pitch, dist] = VIEWS[name](); cam.target.set(x, y, z); Object.assign(cam, { yaw, pitch, dist }); }

// ---------- แตะช่อง ----------
const ray = new Raycaster();
function cellAt(x, y) {
  ray.setFromCamera(new Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), camera);
  const hit = ray.intersectObject(st.land)[0];
  if (!hit || hit.point.y < -0.75) return null;
  const p = hit.point, c = st.W.center.reduce((b, q, i) => ((q.x - p.x) ** 2 + (q.z - p.z) ** 2 < (st.W.center[b].x - p.x) ** 2 + (st.W.center[b].z - p.z) ** 2 ? i : b), 0);
  return c;
}
function select(c) {
  if (st.pick) scene.remove(st.pick);
  st.pick = null;
  if (c === null) return;
  const q = st.S.quad(c), pos = q.flatMap((a, i) => { const b = q[(i + 1) % 4]; return [0.06, 0.08, 0.1].flatMap((h) => [a.x, a.y + h, a.z, b.x, b.y + h, b.z]); });
  st.pick = lineMesh(pos, '#FFD34D', 1); scene.add(st.pick);
}
function tap(x, y) {
  const c = cellAt(x, y);
  if (c === null) return;
  const now = st.edits.get(c) ?? st.W.kind[c], fixed = st.W.level[c] !== 1 || [KIND.road, KIND.trail, KIND.plaza].includes(now);
  select(c);
  if (fixed) return say('ช่องนี้เป็น' + ['แม่น้ำ', 'ทางเดิน', 'ลาดเขา'][st.W.level[c]] + ' วางของไม่ได้');
  const next = CYCLE[(CYCLE.indexOf(now) + 1) % CYCLE.length];
  st.edits.set(c, next); draw(); say('วาง' + SAY[next] + (next === KIND.grass ? '' : ' — แตะซ้ำเพื่อเปลี่ยน'));
}
let quiet = 0;
function say(text) { $('say').textContent = text; $('say').hidden = false; clearTimeout(quiet); quiet = setTimeout(() => { $('say').hidden = true; }, 2600); }

// ---------- นิ้วและเมาส์ ----------
const touch = new Map(); let moved = 0;
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); if (!touch.size) moved = 0; touch.set(e.pointerId, { x: e.clientX, y: e.clientY, right: e.button === 2 }); });
canvas.addEventListener('pointermove', (e) => {
  const p = touch.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  moved += Math.abs(dx) + Math.abs(dy);
  if (touch.size === 1) (p.right || e.shiftKey ? pan : orbit)(dx, dy);
  else { const o = [...touch.entries()].find(([id]) => id !== e.pointerId)[1], was = Math.hypot(p.x - o.x, p.y - o.y); zoom(was / Math.max(20, Math.hypot(e.clientX - o.x, e.clientY - o.y))); pan(dx / 2, dy / 2); moved += 20; }
  p.x = e.clientX; p.y = e.clientY;
});
const lift = (e) => { const p = touch.get(e.pointerId); touch.delete(e.pointerId); if (p && e.type === 'pointerup' && moved < 8 && !p.right) tap(e.clientX, e.clientY); };
canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
$('grid').addEventListener('click', () => { st.grid = !st.grid; st.lines.visible = st.grid; $('grid').textContent = st.grid ? 'ซ่อนตาราง' : 'ดูตาราง'; });
$('next').addEventListener('click', () => { load(st.seed + 1); });
document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));

function resize() { renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);
function frame(t) {
  flame.scale.set(1, 0.9 + 0.2 * Math.sin(t * 0.011), 1); flame.rotation.y = t * 0.002; glow.intensity = 2.6 + Math.sin(t * 0.013) * 0.5;
  aim(); renderer.render(scene, camera); requestAnimationFrame(frame);
}
async function start() {
  st.art = await (await fetch(new URL(ART, import.meta.url))).json();
  stage(); resize(); load(Number(new URLSearchParams(location.search).get('seed')) || 3); setView('wide');
  requestAnimationFrame(frame);
  window.__demo = { ready: true, setView, st, info: renderer.info, cam, centerOf };
}
start();
