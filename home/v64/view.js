// view.js — ส่วนภาพที่ทุกแผนที่ใช้ร่วม : ฉาก แสงตามเวลา กล้องตามตัว ปุ่มกด ลูกศรเป้าหมาย เศษกระเด็น
import { Color, ConeGeometry, DirectionalLight, DoubleSide, Fog, HemisphereLight, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PCFSoftShadowMap, PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer } from 'three';
import { onLost, primary, released } from './inputGuard.js';
import { quality } from './quality.js';

/* [นาที, สีแดด, แรงแดด, สีฟ้า, แรงฟ้า] */
const DAY = [[240, '#9DB0E6', 0.85, '#263150', 0.8], [300, '#FFB98A', 2, '#BFD0DC', 1.5], [390, '#FFDDB0', 3, '#D2E3E6', 1.75], [600, '#FFEACB', 3.3, '#CDE6E9', 1.75], [960, '#FFE0B0', 3.2, '#D6E6DF', 1.7], [1080, '#FFA566', 2.8, '#F0CBA6', 1.5], [1170, '#9A94D6', 1.2, '#5E6B96', 1], [1250, '#9DB0E6', 0.9, '#2B3757', 0.85], [1320, '#9DB0E6', 0.85, '#263150', 0.8]];
const MOVE = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const _a = new Color(), _b = new Color();

export function sceneParts(v) {
  const { scene, solid } = v;
  return (name, bucket, { cast = true, mat = solid } = {}) => {
    if (v.parts[name]) { scene.remove(v.parts[name]); v.parts[name].geometry.dispose(); }
    const m = new Mesh(bucket.geometry(), mat); m.castShadow = cast; m.receiveShadow = true; scene.add(m); v.parts[name] = m;
    return m;
  };
}

export function gameCamera() {
  return { yaw: 0, pitch: 0.8, dist: 12, min: 5, max: 16, ahead: 0, focus: null, lead: { x: 0, z: 0 }, close: 1, near: 1, at: new Vector3() };   // ahead = เลื่อนภาพไปข้างหน้ากล้องเท่านี้ · focus = {x,z} ให้ภาพอยู่กึ่งกลางระหว่างตัวเรากับจุดนี้แทน (lead = ค่าที่เกลี่ยอยู่) · close = คูณระยะกล้องชั่วคราว เช่นตอนตกปลา (near = ค่าที่เกลี่ยอยู่)
}

export function gameFov(width, height) {
  return width < height ? 46 : 36;
}

/* ค่าเสริมของกล้องเฉพาะแผนที่ (view.cam) : low = ก้มต่ำสุด · clear = สูงจากพื้นอย่างน้อย · gaze = ยิ่งกล้องต่ำยิ่งเงยมองไกล */
/** ระยะที่ภาพเลื่อนจากตัวเรา (เกลี่ยแล้ว) */
function leadOf(cam, dt, at) {
  const k = 1 - Math.exp(-dt * 6), f = cam.focus, L = cam.lead ??= { x: 0, z: 0 }, full = cam.full ??= cam.dist, far = (cam.ahead ?? 0) * Math.min(1, cam.dist / full);   // ซูมเข้า = เลื่อนน้อยลงตามส่วน ตัวเราไม่หลุดขอบจอ
  const x = f ? (f.x - at.x) / 2 : -Math.sin(cam.yaw) * far, z = f ? (f.z - at.z) / 2 : -Math.cos(cam.yaw) * far;
  L.x += (x - L.x) * k; L.z += (z - L.z) * k;
  return new Vector3(L.x, 0, L.z);
}

export function followHero(camera, cam, dt, at, height) {
  cam.near = (cam.near ?? 1) + ((cam.close ?? 1) - (cam.near ?? 1)) * (1 - Math.exp(-dt * 4));
  const k = 1 - Math.exp(-dt * 7), far = cam.dist * cam.near, h = Math.cos(cam.pitch) * far;
  cam.at.lerp(new Vector3(at.x, height(at.x, at.z) + 0.55, at.z), k);
  camera.position.set(cam.at.x + Math.sin(cam.yaw) * h, cam.at.y + Math.sin(cam.pitch) * far, cam.at.z + Math.cos(cam.yaw) * h);
  const look = leadOf(cam, dt, at).add(cam.at);
  camera.position.add(look).sub(cam.at);
  if (cam.clear) camera.position.y = Math.max(camera.position.y, height(camera.position.x, camera.position.z) + cam.clear);   // กล้องต่ำไม่จมเนิน
  if (cam.gaze) look.y += cam.gaze * Math.max(0, 1 - cam.pitch / 0.7);
  camera.lookAt(look);
}

/** opt = { height(x,z), fog:[near,far], shade (คูณแสง ป่าทึบมืดกว่า), sky (สีฟ้าทับ), cam? { pitch, dist, min, max, ahead } } */
export function createView({ height, fog = [19, 44], shade = 1, haze = null, cam: lens }) {
  const Q = quality();
  const canvas = document.getElementById('view'), renderer = new WebGLRenderer({ canvas, antialias: Q.aa, stencil: true }), scene = new Scene(), camera = new PerspectiveCamera(38, 1, 0.3, 90);
  const solid = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.93, side: DoubleSide }), coarse = matchMedia('(pointer: coarse)').matches;
  const cam = Object.assign(gameCamera(), lens), sun = new DirectionalLight('#FFE3B8', 2.8), sky = new HemisphereLight('#CFE6FF', '#7A6648', 1.15);
  const v = { fogDay: [...fog], renderer, scene, camera, solid, coarse, quality: Q, cam, sun, sky, time: { value: 0 }, dark: 0, parts: {} };
  renderer.shadowMap.enabled = Q.shadow > 0; renderer.shadowMap.type = PCFSoftShadowMap;
  scene.background = new Color('#CFE0E4'); scene.fog = new Fog('#CFE0E4', ...fog);
  sun.castShadow = Q.shadow > 0; sun.shadow.mapSize.setScalar(Q.shadow || 512); sun.shadow.bias = -0.001; sun.shadow.normalBias = 0.09;
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 45 });
  scene.add(sun, sun.target, sky);
  let sunAt = new Vector3();
  /** แสงตามนาทีของวัน → ความมืด 0–1 */
  v.light = (min) => {
    let i = DAY.findIndex((d) => d[0] >= min); i = i < 1 ? (i === 0 ? 1 : DAY.length - 1) : i;
    const [m0, s0, p0, k0, h0] = DAY[i - 1], [m1, s1, p1, k1, h1] = DAY[i], t = Math.max(0, Math.min(1, (min - m0) / (m1 - m0)));
    sun.color.copy(_a.set(s0)).lerp(_b.set(s1), t); sun.intensity = (p0 + (p1 - p0) * t) * shade; sky.intensity = (h0 + (h1 - h0) * t) * shade;
    scene.background.copy(_a.set(k0)).lerp(_b.set(k1), t); if (haze) scene.background.lerp(_b.set(haze), 0.35); scene.fog.color.copy(scene.background);
    const last = Math.max(0, Math.min(1, (330 - min) / 90));   // หลังเที่ยงคืนยังเป็นแสงคืนเดิม แล้วค่อยสว่างช่วง 04:00–05:30
    const a = Math.max(last, Math.min(1, Math.max(0, (min - 330) / 800))); sunAt = new Vector3(-9 + 18 * a, 9 + 6 * Math.sin(a * Math.PI), 6.5);
    v.dark = Math.max(last, Math.min(1, (min - 1060) / 120));
    return v.dark;
  };
  /** วาง/แทนที่ก้อนภาพชื่อ name */
  v.put = sceneParts(v);
  v.follow = (dt, at) => {
    followHero(camera, cam, dt, at, height);
    sun.target.position.copy(cam.at); sun.position.copy(cam.at).add(sunAt);
  };
  v.onScreen = (at, up) => { const p = new Vector3(at.x, height(at.x, at.z) + up, at.z).project(camera); return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight]; };
  v.seeThrough = (r, base, low) => seeThrough(v, r, base, low);
  resizing(v); bits(v); arrows(v, height);
  return v;
}

/** วัสดุที่โปร่งเป็นอุโมงค์ระหว่างกล้องกับตัวเรา (ใบไม้ไม่บังตัว) · r = รัศมีอุโมงค์ · base = วัสดุตั้งต้น (ค่าเริ่ม v.solid) · low = โปร่งเฉพาะที่สูงกว่าตัวเราเท่านี้ (ม.) · ใช้กับ InstancedMesh ได้ */
function seeThrough(v, r, base = v.solid, low = 0.25) {
  const mat = base.clone(), u = { uCam: { value: v.camera.position }, uAim: { value: v.cam.at }, uR: { value: r } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wp = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nwp = instanceMatrix * wp;\n#endif\nvW = (modelMatrix * wp).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform vec3 uCam; uniform vec3 uAim; uniform float uR;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      vec3 d = uAim - uCam; float L = length(d); vec3 n = d / L; float t = dot(vW - uCam, n);
      float side = length(vW - uCam - n * clamp(t, 0.0, L)), grow = uR * (0.45 + 0.55 * clamp(t / L, 0.0, 1.0));
      float cut = (1.0 - smoothstep(L - 1.2, L - 0.2, t)) * (1.0 - smoothstep(grow * 0.7, grow, side)) * step(uAim.y + ${low.toFixed(2)}, vW.y);
      if (cut > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;`);
  };
  mat.customProgramCacheKey = () => 'see-through' + low;
  return mat;
}
/** ลดความคมลงเองเมื่อเครื่องวาดไม่ทัน */
function resizing(v) {
  let ratio = Math.min(v.quality.ratio, devicePixelRatio);
  const pace = { n: 0, t: 0 };
  v.pace = pace;
  v.resize = () => { v.renderer.setPixelRatio(ratio); v.renderer.setSize(innerWidth, innerHeight, false); v.camera.aspect = innerWidth / innerHeight; v.camera.fov = gameFov(innerWidth, innerHeight); v.camera.updateProjectionMatrix(); };
  v.adapt = (dt) => { pace.n++; pace.t += dt; if (pace.t < 2) return; const fps = pace.n / pace.t; pace.n = pace.t = 0; pace.fps = fps; if (fps < 38 && ratio > 1) { ratio = Math.max(1, ratio - 0.35); v.resize(); } };
  addEventListener('resize', v.resize);
}
/** เศษที่กระเด็นตอนทำงาน */
function bits(v) {
  const n = 60, mesh = new InstancedMesh(new IcosahedronGeometry(0.05, 0), new MeshStandardMaterial({ flatShading: true }), n);
  const m = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3(), live = Array.from({ length: n }, () => ({ t: 9 }));
  let next = 0;
  mesh.frustumCulled = false; v.scene.add(mesh);
  v.burst = (at, color, count = 9, size = 1) => {
    for (let i = 0; i < count; i++) { const k = next++ % n, a = Math.random() * 6.28, sp = (0.5 + Math.random()) * (0.4 + 0.6 * size); live[k] = { t: 0, size, x: at.x, y: at.y + 0.2, z: at.z, vx: Math.cos(a) * sp, vy: (1.4 + Math.random() * 1.3) * (0.4 + 0.6 * size), vz: Math.sin(a) * sp }; mesh.setColorAt(k, _a.set(color).multiplyScalar(0.8 + Math.random() * 0.4)); }
    mesh.instanceColor.needsUpdate = true;
  };
  v.bits = (dt) => {
    live.forEach((b, i) => { b.t += dt; const on = b.t < 0.7; if (on) { b.vy -= 6 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; } mesh.setMatrixAt(i, m.compose(p.set(b.x ?? 0, b.y ?? -9, b.z ?? 0), q, s.setScalar(on ? (1 - b.t) * b.size : 0.0001))); });
    mesh.instanceMatrix.needsUpdate = true;
  };
}
/** ลูกศรหมุนเหนือเป้าหมาย + ลูกศรเล็กข้างเท้า (เผื่อเป้าอยู่นอกจอ) */
function arrows(v, height) {
  const arrow = new Mesh(new ConeGeometry(0.2, 0.42, 4), new MeshBasicMaterial({ color: '#FFC94A' })), guide = new Mesh(new ConeGeometry(0.13, 0.34, 3), arrow.material);
  arrow.rotation.x = Math.PI; guide.rotation.order = 'YXZ'; v.scene.add(arrow, guide);
  v.point = (p, from, t, lift = 2.3) => {
    arrow.visible = !!p && Math.hypot(p.x - from.x, p.z - from.z) > 2.6; guide.visible = arrow.visible; if (!p) return;
    const a = Math.atan2(p.x - from.x, p.z - from.z), r = 0.85 + Math.sin(t * 4) * 0.05, gx = from.x + Math.sin(a) * r, gz = from.z + Math.cos(a) * r;
    guide.position.set(gx, height(gx, gz) + 0.14, gz); guide.rotation.set(Math.PI / 2, a, 0);
    arrow.position.set(p.x, height(p.x, p.z) + lift + Math.sin(t * 3) * 0.14, p.z); arrow.visible = arrow.position.distanceTo(v.camera.position) > 4; arrow.rotation.y = t * 1.5;
  };
}

const ACT_KEYS = Object.freeze(['Space', 'KeyE', 'KeyF']);   // ทำกับของตรงหน้า
const TAP_MS = 320, TAP_PX = 9, RIGHT = 2, MOUSE_BIT = [1, 4, 2];   // MOUSE_BIT[e.button] = บิตใน e.buttons ของปุ่มนั้น (ซ้าย กลาง ขวา)
/**
 * กล้องหมุนด้วยนิ้ว/เมาส์ ซูมสองนิ้ว/ล้อ คีย์บอร์ด → steer() คืนทิศเดินบนพื้น · on = { press(), release?(ok), alt(), wake(), save(), key?(e) → true = จัดการคีย์นี้แล้ว, patient?() → true = คลิกช้าแค่ไหนก็นับ แต่ลากออกไปแล้วไม่นับ, tap?(sx, sy), over?(sx, sy), aimBegin?(sx, sy) → true = รับ, aimMove?(sx, sy) → false = เลิกเล็งแล้ว, aimEnd?(ok) }
 * เล็งด้วยเมาส์ขวา (aim*) : กดขวาค้างแล้ว aimBegin รับ = ไม่หมุนกล้อง · ปล่อยขวา aimEnd(true) · กดซ้ายเพิ่ม/Esc/ปล่อยหาย/สลับหน้าต่าง aimEnd(false) และไม่สั่งเดิน · aimBegin ไม่รับ = ลากขวาหมุนกล้องเหมือนเดิม
 * grab?(e, click) → { move(e), up(ok) } | null : รับเมาส์ไว้ทั้งช่วงที่กด แทนหมุนกล้อง เล็ง และแตะ (play/inputPlay.js) · click(x, y) = ทางของการแตะสั้น · wheel?(±1) → true = ล้อเมาส์ไม่ซูม
 * (เบราว์เซอร์ส่งปุ่มที่สองตอนอีกปุ่มค้างเป็น pointermove ที่ buttons เปลี่ยน ไม่ใช่ pointerdown)
 */
export function createControls(v, want, on, enabled = () => true, keyboard = enabled) {
  const { canvas, cam } = { canvas: v.renderer.domElement, cam: v.cam }, touch = new Map(), keys = new Set();
  const zoom = (k) => { cam.dist = Math.min(cam.max ?? 16, Math.max(cam.min ?? 5, cam.dist * k)); };
  const off = (p, e) => Math.hypot(e.clientX - p.x0, e.clientY - p.y0), quick = (p, e) => (on.patient?.() ? !p.far : e.timeStamp - p.t < TAP_MS);
  let grabbed = null;   // { id, bit, on } เมาส์ที่ on.grab รับไว้
  const letGo = (ok) => { const g = grabbed; grabbed = null; g?.on.up(ok); };
  /** ปล่อยปุ่มหนึ่งทั้งที่อีกปุ่มยังค้าง (ยิงแล้วยังกดขวาเล็งอยู่) เบราว์เซอร์คืนการจับเมาส์เอง : จับใหม่ ไม่ถือว่าปล่อย */
  const regrab = (t, e) => { if (t !== 'lostpointercapture' || !(e.buttons & grabbed.bit || grabbed.on.keep?.(e.buttons))) return false; try { canvas.setPointerCapture(e.pointerId); return true; } catch { return false; } };
  let aiming = null;   // pointerId ของเมาส์ที่กำลังเล็งอยู่
  const endAim = (ok) => { if (aiming === null) return; aiming = null; canvas.style.cursor = ''; on.aimEnd?.(ok); };
  const aimStep = (e) => { if (e.buttons & 1 || !(e.buttons & RIGHT)) endAim(false); else if (!on.aimMove?.(e.clientX, e.clientY)) endAim(false); };
  canvas.addEventListener('pointerdown', (e) => {
    if (!enabled()) return;
    on.wake?.();
    if (e.pointerType === 'mouse' && e.button === RIGHT && aiming === null && on.aimBegin?.(e.clientX, e.clientY)) { canvas.setPointerCapture(e.pointerId); aiming = e.pointerId; canvas.style.cursor = 'crosshair'; return; }
    const own = grabbed ? null : on.grab?.(e, on.tap); if (own) { canvas.setPointerCapture(e.pointerId); grabbed = { id: e.pointerId, bit: MOUSE_BIT[e.button] ?? 0, on: own }; return; }
    canvas.setPointerCapture(e.pointerId); touch.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp, solo: touch.size === 0 && primary(e), bit: MOUSE_BIT[e.button] ?? 0 }); });
  canvas.addEventListener('pointermove', (e) => {
    if (grabbed?.id === e.pointerId) { if (e.buttons & grabbed.bit || grabbed.on.keep?.(e.buttons)) grabbed.on.move(e); else letGo(true); return; }
    if (aiming === e.pointerId) return aimStep(e);
    const held = touch.get(e.pointerId);
    if (released(e) || (e.pointerType === 'mouse' && held?.bit && !(e.buttons & held.bit))) touch.delete(e.pointerId);   // สัญญาณปล่อยหาย (เช่นเมนูเบราว์เซอร์ขึ้น) หรือปุ่มที่ลากอยู่ถูกปล่อยทั้งที่อีกปุ่มยังค้าง = ไม่ถือว่ายังลากอยู่
    const p = touch.get(e.pointerId); if (!p) { if (on.over && e.pointerType === 'mouse') canvas.style.cursor = on.over(e.clientX, e.clientY) ? 'pointer' : ''; return; }
    if (touch.size === 1) { cam.yaw -= (e.clientX - p.x) * 0.006; cam.pitch = Math.min(1.25, Math.max(cam.low ?? 0.38, cam.pitch + (e.clientY - p.y) * 0.004)); }
    else { const o = [...touch.entries()].find(([id]) => id !== e.pointerId)[1]; zoom(Math.hypot(p.x - o.x, p.y - o.y) / Math.max(20, Math.hypot(e.clientX - o.x, e.clientY - o.y))); }
    p.x = e.clientX; p.y = e.clientY; p.far ||= off(p, e) >= TAP_PX;
  });
  // แตะสั้น ๆ ไม่ลาก = สั่งเดิน (on.tap) · ลาก = หมุนกล้องเหมือนเดิม
  canvas.addEventListener('pointerup', (e) => { if (grabbed?.id === e.pointerId) return letGo(true); if (aiming === e.pointerId) return endAim(e.button === RIGHT); const p = touch.get(e.pointerId); if (p?.solo && touch.size === 1 && quick(p, e) && off(p, e) < TAP_PX) on.tap?.(e.clientX, e.clientY); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, (e) => { if (t !== 'pointerup') { if (aiming === e.pointerId) endAim(false); if (grabbed?.id === e.pointerId && !regrab(t, e)) letGo(false); } touch.delete(e.pointerId); });
  canvas.addEventListener('wheel', (e) => { if (!enabled()) return; e.preventDefault(); if (!on.wheel?.(Math.sign(e.deltaY))) zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });
  for (const type of ['keydown', 'pointerup']) addEventListener(type, (e) => { if (!e.repeat) on.wake?.(); }, true);   // เล่นด้วยคีย์ล้วน ๆ ก็มีเสียง · iOS เริ่มเสียงได้ตอนยกนิ้วเท่านั้น
  addEventListener('keydown', (e) => { if (e.code === 'Escape') { endAim(false); letGo(false); } if (on.key?.(e)) return; if (!keyboard()) return; if (MOVE[e.code]) keys.add(e.code); if (on.press && ACT_KEYS.includes(e.code) && !e.repeat) { e.preventDefault(); keys.add('act'); on.press(); } if (e.code === 'KeyQ' && !e.repeat) on.alt?.(); if (e.key === 'Shift') keys.add('run'); });
  addEventListener('keyup', (e) => { keys.delete(e.code); if (ACT_KEYS.includes(e.code) && keys.delete('act')) on.release?.(true); if (e.key === 'Shift') keys.delete('run'); });
  onLost(() => { if (keys.has('act')) on.release?.(false); endAim(false); letGo(false); keys.clear(); touch.clear(); }); if (on.save) addEventListener('pagehide', on.save);
  const steer = (yaw = cam.yaw) => { let x = want.x, y = want.y; for (const k of keys) if (MOVE[k]) { x += MOVE[k][0]; y += MOVE[k][1]; } const l = Math.max(1, Math.hypot(x, y)), c = Math.cos(yaw), s = Math.sin(yaw); return { x: (x * c + y * s) / l, z: (y * c - x * s) / l }; };
  return { steer, holding: () => keys.has('act'), running: () => keys.has('run') };
}
