// animalLab.js — หน้าทดลองดูวัวและม้า : พื้นเรียบ หุ่นคนสูง 0.805 เทียบ · เลือกชนิด/สี/ท่า · หมุนกล้องด้วยการลาก
import { AmbientLight, CapsuleGeometry, Color, DirectionalLight, Fog, Mesh, MeshStandardMaterial, PerspectiveCamera,
  PlaneGeometry, Scene, WebGLRenderer } from 'three';
import { createHerd } from '../animals3d.js';
import { ANIMALS } from '../configAnimals.js';
import { LAB_ANIMALS } from './animalLabConfig.js';

const find = (s) => document.querySelector(s), canvas = find('canvas'), status = find('#status');
const state = { kind: 'cow', coat: 'a', act: 'idle' };
const renderer = new WebGLRenderer({ canvas, antialias: true }), scene = new Scene(), camera = new PerspectiveCamera(36, 1, 0.1, 60);
const view = { yaw: 0.7, pitch: 0.28, dist: 3.4 };
let herd = null;

function stage() {
  renderer.shadowMap.enabled = true;
  scene.background = new Color('#dce5d3'); scene.fog = new Fog('#dce5d3', 14, 30);
  const sun = new DirectionalLight('#fff4dd', 2.4); sun.position.set(-3, 6, 4); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 20 }); sun.shadow.mapSize.setScalar(1024);
  const floor = new Mesh(new PlaneGeometry(40, 40), new MeshStandardMaterial({ color: '#a2ac65', roughness: 1 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  const { h, r } = LAB_ANIMALS.person, person = new Mesh(new CapsuleGeometry(r, h - 2 * r, 4, 10), new MeshStandardMaterial({ color: '#e0803a' }));
  person.position.set(LAB_ANIMALS.person.x, h / 2, 0); person.castShadow = true;
  scene.add(new AmbientLight('#ffffff', 0.9), sun, floor, person);
}

/** ฝูงใหม่ตามตัวเลือก : ท่า 'วน' = เดินตามวงกลมเพื่อดูว่าเท้าไถลไหม */
function rebuild() {
  herd?.dispose();
  const { kind, coat, act } = state, circle = act === 'loop';
  const path = circle ? LAB_ANIMALS.loop.map(([x, z]) => ({ x, z })) : undefined;
  herd = createHerd(scene, [{ kind, coat, x: path ? path[0].x : 0, z: path ? path[0].z : 0, yaw: 0, act: circle ? 'walk' : act, path }]);
  status.textContent = '';
  herd.ready.then((ok) => { if (!ok[kind]) status.textContent = `ยังไม่มีไฟล์ ${ANIMALS.kinds[kind].file}`; });
  find('#current').textContent = `${LAB_ANIMALS.kinds[kind]} · ${LAB_ANIMALS.coats[coat]} · ${LAB_ANIMALS.acts[act]}`;
}

function choices(box, entries, key) {
  const buttons = new Map();
  for (const [value, label] of Object.entries(entries)) {
    const b = document.createElement('button'); b.textContent = label;
    b.addEventListener('click', () => { state[key] = value; sync(); rebuild(); });
    box.append(b); buttons.set(value, b);
  }
  return () => { for (const [v, b] of buttons) b.setAttribute('aria-pressed', v === state[key]); };
}
const syncs = [choices(find('#kinds'), LAB_ANIMALS.kinds, 'kind'), choices(find('#coats'), LAB_ANIMALS.coats, 'coat'), choices(find('#acts'), LAB_ANIMALS.acts, 'act')];
const sync = () => syncs.forEach((f) => f());

function orbit() {
  let last = null;
  canvas.addEventListener('pointerdown', (e) => { last = e; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointerup', () => { last = null; });
  canvas.addEventListener('pointermove', (e) => {
    if (!last) return;
    view.yaw -= (e.clientX - last.clientX) * 0.01; view.pitch = Math.max(0.02, Math.min(1.3, view.pitch + (e.clientY - last.clientY) * 0.008)); last = e;
  });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); view.dist = Math.max(1, Math.min(14, view.dist * Math.exp(e.deltaY * 0.001))); }, { passive: false });
}

function frame(ms) {
  const dt = Math.min(0.05, (ms - frame.last) / 1000 || 0); frame.last = ms;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== w * devicePixelRatio) { renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  herd.update(dt);
  const c = Math.cos(view.pitch) * view.dist, y = LAB_ANIMALS.eye;
  camera.position.set(Math.sin(view.yaw) * c, y + Math.sin(view.pitch) * view.dist, Math.cos(view.yaw) * c); camera.lookAt(0, y, 0);
  renderer.render(scene, camera); requestAnimationFrame(frame);
}

stage(); orbit(); sync(); rebuild();
window.__animalLab = { state, rebuild, get herd() { return herd; }, camera, view };
requestAnimationFrame((ms) => { frame.last = ms; frame(ms); });
