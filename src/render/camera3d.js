// camera3d.js — กล้อง Orthographic ของฉาก 3D : หมุนรอบจุดโฟกัส 360° · สลับมุมก้ม 40°/64° · ซูม · เลื่อน (ลาก/คีย์บอร์ด)
// + แสงตามเวลา ต้นไม้บังสายตา และหมอกเช้า · จาก sim ใช้แค่ขนาดช่อง S3 · รับ element ที่จะฟังเหตุการณ์ · ส่งมุมกล้องให้ฉากผ่าน rig.camera
import {
  AmbientLight, BackSide, CircleGeometry, Color, DataTexture, DirectionalLight, Float32BufferAttribute, Fog, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, OrthographicCamera, PerspectiveCamera, Quaternion, RGBAFormat, SphereGeometry, Vector3,
} from '../../vendor/three.module.js';
import { S3 } from '../sim/map.js';

/** viewHalf = ครึ่งความสูงจอ (หน่วยโลก) ที่ zoom 1 · zoomDefault = ซูมเริ่มต้น (ให้ px ต่อหน่วยบนจอใกล้เกม 2D) · dist = ระยะกล้องจากโฟกัส · tilts = มุมก้มที่สลับได้ (องศา) */
export const CAM = Object.freeze({
  viewHalf: 13, zoomDefault: 1.2, dist: 240, near: 1, far: 700, zoomMin: 0.035, zoomMax: 4, wheelStep: 1.1,
  overviewPad: 1.12, flightSpeed: 6, riseSpeed: 9,
  tilts: Object.freeze([40, 64]), tiltSpeed: 7, yawDragDeg: 0.35, yawKeyDeg: 90, panKey: 16, yawDefault: 0,
});
const RES = Object.freeze({ pixelDiv: 2, maxDpr: 2, shadowPixel: 1024, shadowCrisp: 2048 });
const RAD = Math.PI / 180;
const KEYS = Object.freeze({ yawL: 'KeyQ', yawR: 'KeyE', up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', tilt: 'KeyT' });
const PAN_KEYS = Object.freeze([KEYS.up, KEYS.down, KEYS.left, KEYS.right]);

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function stopFollow(st) {
  setPov(st, false);
  if (!st.follow && st.personId == null) return;
  st.follow = st.personId = null;
  st.followCb?.(null);
}

/** คงซูมขณะตามคน ยกเว้นตอนออกจากภาพรวมทั้งแผนที่ */
function startFollow(st) {
  if (st.overview) st.zoom = st.normalZoom;
  st.overview = false;
  st.flight = null;
}

/** เลื่อนโฟกัสบนพื้นตามทิศกล้อง : right/forward เป็นหน่วยโลก */
function panBy(st, right, forward) {
  if (st.pov) return;
  stopFollow(st);
  st.overview = false;
  st.flight = null;
  const s = Math.sin(st.yaw * RAD), c = Math.cos(st.yaw * RAD);
  st.fx = clamp(st.fx + right * c - forward * s, st.bounds.minX, st.bounds.maxX);
  st.fz = clamp(st.fz - right * s - forward * c, st.bounds.minZ, st.bounds.maxZ);
}

function applyCamera(cam, st, aspect) {
  const half = CAM.viewHalf / st.zoom, t = st.tilt * RAD, y = st.yaw * RAD;
  cam.left = -half * aspect; cam.right = half * aspect; cam.top = half; cam.bottom = -half;
  cam.position.set(st.fx + Math.sin(y) * Math.cos(t) * CAM.dist, st.fy + Math.sin(t) * CAM.dist, st.fz + Math.cos(y) * Math.cos(t) * CAM.dist);
  cam.lookAt(st.fx, st.fy, st.fz);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}

/** ขนาดฉายของกล่องโลกตามมุมกล้องจริง รวมยอดเขาและขอบช่องรอบนอก */
function fitValley(st, aspect) {
  const { minX, minZ, maxX, maxZ, minY = 0, maxY = 0 } = st.bounds;
  const w = maxX - minX + 2, d = maxZ - minZ + 2;
  const s = Math.abs(Math.sin(st.yaw * RAD)), c = Math.abs(Math.cos(st.yaw * RAD)), tilt = st.tilt * RAD;
  const width = w * c + d * s, height = (w * s + d * c) * Math.sin(tilt) + (maxY - minY) * Math.cos(tilt);
  st.fx = (minX + maxX) / 2;
  st.fz = (minZ + maxZ) / 2;
  st.fy = (minY + maxY) / 2;
  st.zoom = Math.min(CAM.zoomMax, 2 * CAM.viewHalf / (st.padding * Math.max(width / aspect, height)));
}

function stepFocus(st, dt, aspect) {
  if (st.overview) return fitValley(st, aspect);
  const f = st.follow || st.flight;
  if (f) {
    const k = st.pov ? povStep(st, f, dt) : 1 - Math.exp(-CAM.flightSpeed * dt);
    st.fx += (f.x - st.fx) * k;
    st.fz += (f.z - st.fz) * k;
    if (st.flight) st.zoom *= (f.zoom / st.zoom) ** k;
    if (st.flight && Math.hypot(f.x - st.fx, f.z - st.fz, f.zoom - st.zoom) < 0.001) {
      st.fx = f.x; st.fz = f.z; st.zoom = f.zoom; st.flight = null;
    }
  }
  const y = st.heightAt(st.fx, st.fz);
  st.fy += (y - st.fy) * (1 - Math.exp(-CAM.riseSpeed * dt));
}

/** รัศมีโลกที่อาจอยู่ในจอ รวมส่วนที่ยื่นเข้ามาจากด้านบนเมื่อมองเฉียง */
export function viewRadius(st, aspect) {
  if (st.pov) return POV.shadow;
  const half = CAM.viewHalf / st.zoom, tilt = st.tilt * RAD, b = st.bounds;
  const rise = Math.max(Math.abs((b.maxY ?? 0) - st.fy), Math.abs((b.minY ?? 0) - st.fy));
  const width = Math.max(st.fx - b.minX, b.maxX - st.fx) + 2, depth = Math.max(st.fz - b.minZ, b.maxZ - st.fz) + 2;
  const screen = Math.hypot(half * aspect, half / Math.sin(tilt) + rise / Math.tan(tilt), rise);
  return Math.min(screen, Math.hypot(width, depth, rise));
}

/** ปรับบัฟเฟอร์และเงาตามโหมดภาพ แล้วคืนสัดส่วนจอให้กล้อง */
export function resizeViewport(canvas, renderer, shadow, crisp) {
  const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1, div = crisp ? 1 : RES.pixelDiv;
  renderer.setPixelRatio(crisp ? Math.min(window.devicePixelRatio || 1, RES.maxDpr) : 1);
  renderer.setSize(Math.max(1, Math.floor(w / div)), Math.max(1, Math.floor(h / div)), false);
  canvas.style.imageRendering = crisp ? 'auto' : 'pixelated';
  const size = crisp ? RES.shadowCrisp : RES.shadowPixel;
  if (shadow.mapSize.x !== size) {
    shadow.mapSize.set(size, size);
    shadow.map?.dispose();
    shadow.map = null;
  }
  return w / h;
}

/** เลื่อนตามการลากบนจอ dx,dy พิกเซล */
function panPixels(el, st, dx, dy) {
  if (!dx && !dy) return;
  if (st.pov) return lookAround(st, dx, dy);
  const upp = (2 * CAM.viewHalf) / st.zoom / el.clientHeight;
  panBy(st, -dx * upp, (dy * upp) / Math.sin(st.tilt * RAD));
}

/** เมาส์ : ลากซ้าย = หมุน · ลากขวา/กลาง = เลื่อน · ล้อ = ซูม */
function bindMouse(el, st) {
  let drag = null;
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') { drag = { x: e.clientX, y: e.clientY, pan: e.button !== 0 }; el.setPointerCapture(e.pointerId); } });
  el.addEventListener('pointerup', (e) => { if (e.pointerType !== 'touch') drag = null; });
  el.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerType === 'touch') return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    if (drag.pan) panPixels(el, st, dx, dy);
    else if (st.pov) lookAround(st, dx, dy);
    else st.yaw -= dx * CAM.yawDragDeg;
  });
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (st.pov) return povReach(st, e.deltaY < 0 ? CAM.wheelStep : 1 / CAM.wheelStep);
    st.flight = null;
    st.overview = false;
    st.zoom = clamp(st.zoom * (e.deltaY < 0 ? CAM.wheelStep : 1 / CAM.wheelStep), CAM.zoomMin, CAM.zoomMax);
  }, { passive: false });
}

/** สองนิ้ว : จุดกลาง ระยะห่าง และมุมของเส้นที่ลากระหว่างนิ้ว */
function twoFinger(pts) {
  const [a, b] = [...pts.values()];
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(b.x - a.x, b.y - a.y), ang: Math.atan2(b.y - a.y, b.x - a.x) };
}

/** สัมผัส : นิ้วเดียวลาก = เลื่อน · สองนิ้ว = บีบซูม + บิดหมุน + ลากเลื่อน */
function bindTouch(el, st) {
  const pts = new Map(), g = { prev: null };
  const regrip = () => { g.prev = pts.size === 2 ? twoFinger(pts) : null; };
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    el.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    regrip();
  });
  const lift = (e) => { if (pts.delete(e.pointerId)) regrip(); };
  el.addEventListener('pointerup', lift);
  el.addEventListener('pointercancel', lift);
  el.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (pts.size === 1) return panPixels(el, st, dx, dy);
    if (pts.size !== 2 || !g.prev) return;
    const cur = twoFinger(pts);
    if (st.pov) { povReach(st, cur.d / Math.max(1, g.prev.d)); g.prev = cur; return; }
    st.zoom = clamp(st.zoom * (cur.d / Math.max(1, g.prev.d)), CAM.zoomMin, CAM.zoomMax);
    st.yaw += (cur.ang - g.prev.ang) / RAD;
    panPixels(el, st, cur.x - g.prev.x, cur.y - g.prev.y);
    g.prev = cur;
  });
}

function bindKeys(st, held) {
  window.addEventListener('keydown', (e) => {
    if (e.target?.matches?.('input, textarea, select')) return;
    if (PAN_KEYS.includes(e.code) && !st.pov) stopFollow(st);
    if (e.code === KEYS.tilt && !e.repeat) st.tiltIdx = (st.tiltIdx + 1) % CAM.tilts.length;
    held.add(e.code);
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());
}

/** ขยับตามปุ่มที่กดค้าง + เลื่อนมุมก้มเข้าหาเป้า */
function stepKeys(st, held, dt) {
  const turn = (held.has(KEYS.yawL) ? 1 : 0) - (held.has(KEYS.yawR) ? 1 : 0);
  st.yaw += turn * CAM.yawKeyDeg * dt;
  const right = (held.has(KEYS.right) ? 1 : 0) - (held.has(KEYS.left) ? 1 : 0);
  const fwd = (held.has(KEYS.up) ? 1 : 0) - (held.has(KEYS.down) ? 1 : 0);
  const speed = (CAM.panKey * dt) / st.zoom;
  if (right || fwd) panBy(st, right * speed, fwd * speed);
  const goal = CAM.tilts[st.tiltIdx];
  st.tilt += (goal - st.tilt) * Math.min(1, CAM.tiltSpeed * dt);
  if (Math.abs(goal - st.tilt) < 0.05) st.tilt = goal;
}

// ====================== มุมมองตัวละคร (ทดลอง) ======================
/** กล้องตามหลังคนที่ตามอยู่ · back/up/aim = ระยะหลัง สูงเหนือเท้า และจุดที่มอง (หน่วยโลก) · body = กลางลำตัว ใช้เช็กว่าอาคารบังไหม · inside = ระยะตอนอยู่ในบ้าน · tight/dodge = กล้องถูกบังจนเหลือเท่านี้ให้ลองอ้อมมุมเหล่านี้ · hold = วินาทีที่ค้างมุมหลังผู้เล่นหันเอง
 *  fog = เริ่มจาง/จางสุด · sky = สีฟ้าด้านบนเทียบสีแสงฟ้า · shadow = รัศมีเงา · เปิดแล้ว st.yaw คือทิศจากคนไปกล้องเหมือนเดิม */
const POV = Object.freeze({
  fov: 60, near: 0.05, far: 130, back: 1.9, backMin: 0.9, backMax: 5, aim: 0.62, body: 0.38, pitch: 14, pitchMin: 2, pitchMax: 55, tight: 1.1, dodge: Object.freeze([40, -40, 80, -80, 130, -130, 180]), inside: 4.2, insidePitch: 28,
  turn: 2.4, hold: 3, still: 0.0015, chase: 14, clear: 0.28, wall: 0.2, ease: 6, dragDeg: 0.3, shadow: 18,
  fog: Object.freeze([9, 46]), sky: Object.freeze([0.36, 0.6, 0.86]), haze: 0.3, under: 0.6, skyR: 90,
});
const secs = () => performance.now() / 1000;

/** เข้า = จำมุมเดิมไว้ · ออก = คืนซูมและทิศเดิม */
function setPov(st, on) {
  if (!!on === st.pov) return;
  if (on) {
    st.before = { zoom: st.overview ? st.normalZoom : st.zoom, yaw: st.yaw };
    Object.assign(st, { pov: true, overview: false, flight: null, zoom: st.normalZoom, snapTo: true, lookedAt: -1e9, pitch: POV.pitch, reach: st.back });
  } else Object.assign(st, { pov: false, ...st.before });
  st.povCb?.(st.pov);
}

function lookAround(st, dx, dy) {
  st.yaw -= dx * POV.dragDeg;
  st.pitch = clamp(st.pitch + dy * POV.dragDeg, POV.pitchMin, POV.pitchMax);
  st.lookedAt = secs();
}
function povReach(st, k) { st.back = clamp(st.back / k, POV.backMin, POV.backMax); }

/** W / ดันจอยขึ้น = ทิศที่กล้องหัน */
function walkVector(st, held) {
  const key = (k) => (held.has(k) ? 1 : 0), right = key(KEYS.right) - key(KEYS.left) || st.stick.x, fwd = key(KEYS.up) - key(KEYS.down) || st.stick.y, len = Math.hypot(right, fwd);
  if (len < 0.01) return null;
  const s = Math.sin(st.yaw * RAD), c = Math.cos(st.yaw * RAD), k = 1 / Math.max(1, len);
  return { x: (right * c - fwd * s) * k, z: (-right * s - fwd * c) * k };
}

/** หันกล้องไปอยู่หลังคนตามทิศที่เดินจริง แล้วคืนสัดส่วนที่จุดมองขยับเฟรมนี้ */
function povStep(st, f, dt) {
  if (st.snapTo) { st.snapTo = false; st.fy = st.heightAt(f.x, f.z); st.from = { ...f }; return 1; }
  const dx = f.x - st.from.x, dz = f.z - st.from.z;
  st.from = { x: f.x, z: f.z };
  if (!st.steering && Math.hypot(dx, dz) > POV.still && secs() - st.lookedAt > POV.hold) {
    const turn = (((Math.atan2(-dx, -dz) / RAD - st.yaw) % 360) + 540) % 360 - 180;
    st.yaw += turn * (1 - Math.exp(-POV.turn * dt));
    st.pitch += (POV.pitch - st.pitch) * (1 - Math.exp(-POV.turn * dt));
  }
  return 1 - Math.exp(-POV.chase * dt);
}

const povAim = new Vector3(), povEye = new Vector3(), povBody = new Vector3();
/** วางกล้องหลังคน : มีอาคารขวาง = ขยับเข้าใกล้ทันที (ถอยกลับช้า ๆ) · ไม่มุดดิน */
function applyPov(cam, st, aspect, dt) {
  const t = (st.inside ? Math.max(st.pitch, POV.insidePitch) : st.pitch) * RAD, y = st.yaw * RAD, back = st.inside ? Math.max(st.back, POV.inside) : st.back;
  povAim.set(st.fx, st.fy + POV.aim, st.fz);
  povBody.set(st.fx, st.fy + POV.body, st.fz);
  const eyeAt = (d) => povEye.set(Math.sin(y) * Math.cos(t), Math.sin(t), Math.cos(y) * Math.cos(t)).multiplyScalar(d).add(povAim);
  const room = (turn) => { const a = y + turn * RAD, c = Math.cos(t); return Math.min(back, st.blocked(povBody, povEye.set(Math.sin(a) * c, Math.sin(t), Math.cos(a) * c).multiplyScalar(back).add(povAim)) - POV.wall); };
  const open = st.inside || !st.blocked ? back : room(0), free = Math.max(POV.wall * 2, open);
  if (!st.steering && open < POV.tight && secs() - st.lookedAt > POV.hold) st.yaw += (POV.dodge.find((a) => room(a) >= POV.tight) ?? 0) * (1 - Math.exp(-POV.ease * dt));   // ชิดกำแพง : อ้อมไปด้านที่โล่ง
  st.reach = free < st.reach ? free : st.reach + (free - st.reach) * (1 - Math.exp(-POV.ease * dt));
  cam.position.copy(eyeAt(st.reach));
  cam.position.y = Math.max(cam.position.y, st.heightAt(cam.position.x, cam.position.z) + POV.clear);
  cam.aspect = aspect;
  cam.lookAt(povAim);
  st.shift += (st.shiftTo - st.shift) * (1 - Math.exp(-POV.ease * dt));
  cam.setViewOffset(aspect, 1, 0, st.shift, aspect, 1);   // คำนวณ aspect ใหม่จากสองค่าแรก
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}

/** ท้องฟ้าไล่สีและหมอกไกล ใช้เฉพาะมุมมองตัวละคร · สีมาจากแสงของเฟรมนั้น (หลังอากาศปรับแล้ว) */
export function createPovSky(scene, rig) {
  const geo = new SphereGeometry(POV.skyR, 16, 12), ys = geo.attributes.position, fog = new Fog('#FFFFFF', ...POV.fog), low = new Color(), high = new Color(), c = new Color();
  const colors = new Float32BufferAttribute(new Float32Array(ys.count * 3), 3);
  geo.setAttribute('color', colors);
  const dome = new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthWrite: false }));
  dome.renderOrder = -10;
  dome.frustumCulled = dome.visible = false;
  scene.add(dome);
  return (lights) => {
    const on = rig.state.pov;
    dome.visible = on;
    scene.fog = on ? fog : null;
    if (!on) return;
    const lit = Math.min(1, lights.hemi.intensity);
    low.copy(lights.hemi.color).lerp(lights.sun.color, POV.haze).multiplyScalar(lit);
    high.copy(lights.hemi.color).multiplyScalar(lit);
    high.setRGB(high.r * POV.sky[0], high.g * POV.sky[1], high.b * POV.sky[2]);
    for (let i = 0; i < ys.count; i++) { if (ys.getY(i) < -1) { colors.setXYZ(i, low.r * POV.under, low.g * POV.under, low.b * POV.under); continue; } c.copy(low).lerp(high, clamp(ys.getY(i) / POV.skyR * 1.6, 0, 1)); colors.setXYZ(i, c.r, c.g, c.b); }
    colors.needsUpdate = true;
    fog.color.copy(low);
    scene.background.copy(low);
    dome.position.copy(rig.camera.position);
  };
}

/** followPerson เลือกคนให้ฉากป้อน follow(x,z) ทุกเฟรม · หยุดด้วย null หรือเลื่อนกล้องเอง */
export function createCameraRig(element, opts = {}) {
  const camera = new OrthographicCamera(-1, 1, 1, -1, CAM.near, CAM.far), held = new Set();
  const tiltIdx = Math.max(0, CAM.tilts.indexOf(opts.tilt ?? CAM.tilts[0]));
  const normalZoom = opts.zoom ?? CAM.zoomDefault;
  const pov = new PerspectiveCamera(POV.fov, 1, POV.near, POV.far);
  const st = {
    pov: false, back: POV.back, pitch: POV.pitch, lookedAt: -1e9, snapTo: false, inside: false, before: null, shift: 0, shiftTo: 0, steering: false, stick: { x: 0, y: 0 }, reach: POV.back, blocked: null,
    fx: 0, fy: 0, fz: 0, yaw: opts.yaw ?? CAM.yawDefault, tilt: CAM.tilts[tiltIdx], tiltIdx, zoom: normalZoom, normalZoom,
    heightAt: opts.heightAt ?? (() => 0), flight: null, overview: false, padding: CAM.overviewPad,
    follow: null, personId: null, followCb: null,
    bounds: { minX: -1e4, maxX: 1e4, minZ: -1e4, maxZ: 1e4 },
  };
  element.style.touchAction = 'none';
  bindMouse(element, st);
  bindTouch(element, st);
  bindKeys(st, held);
  return {
    get camera() { return st.pov ? pov : camera; },
    state: st,
    update(dt, aspect) { stepKeys(st, held, dt); stepFocus(st, dt, aspect); if (st.pov) applyPov(pov, st, aspect, dt); else applyCamera(camera, st, aspect); },
    /** มุมมองตัวละคร : ต้องกำลังตามคนอยู่ · หยุดตามเมื่อไรก็กลับมุมสูงเอง */
    setPov(on) { if (!on || st.personId != null) setPov(st, on); },
    /** เลื่อนภาพขึ้น k ส่วนของจอ ให้เห็นตัวละครตอนมีหน้าต่างอยู่ครึ่งล่าง */
    setPovShift(k) { st.shiftTo = k; },
    /** จอยบนจอ : x ขวา · y ไปข้างหน้า (−1..1) */
    setStick(x, y) { st.stick.x = x; st.stick.y = y; },
    /** ทิศเดินบนพื้นโลกจาก WASD หรือจอย (ยาวไม่เกิน 1) · ไม่ได้กด หรือไม่ได้อยู่มุมมองตัวละคร = null */
    walkInput: () => (st.pov ? walkVector(st, held) : null),
    /** blocked(from, to) → ระยะถึงอาคารแรกที่ขวาง (Infinity = โล่ง) */
    setBlocked(fn) { st.blocked = fn; },
    setBounds(b) { st.bounds = b; },
    onFollowChange(cb) { st.followCb = cb; },
    onPovChange(cb) { st.povCb = cb; },
    followPerson(id) {
      if (id == null) return stopFollow(st);
      startFollow(st);
      st.personId = id;
      st.follow = null;
    },
    follow(x, z, inside = false) {
      if (x == null) return stopFollow(st);
      startFollow(st);
      st.inside = inside;
      st.follow = { x, z };
    },
    focus(x, z) {
      stopFollow(st);
      st.overview = false; st.flight = null;
      st.fx = x; st.fz = z; st.fy = st.heightAt(x, z);
    },
    setOverview(on, { padding = CAM.overviewPad } = {}) {
      if (on) { stopFollow(st); st.padding = padding; st.flight = null; }
      else if (st.overview) st.flight = { x: st.fx, z: st.fz, zoom: normalZoom };
      st.overview = !!on;
    },
    flyTo(x, z, zoom = st.zoom) {
      stopFollow(st);
      st.overview = false;
      st.flight = { x, z, zoom: clamp(zoom, CAM.zoomMin, CAM.zoomMax) };
    },
  };
}

// ====================== แสงและเงาของฉาก ======================
const LIGHT = Object.freeze({
  sun: '#FFE9C4', sunPower: 2.6, sunDir: [-0.55, 0.85, 0.5], sunDist: 120, hemiSky: '#CFE6FF', hemiGround: '#6B5B45', hemiPower: 1.15,
  shadowBias: -0.0004, shadowNormal: 0.03, shadowPad: 1.1,
});
export const DAY_START = 12;   // เวลาเริ่มต้นถ้าไม่ตั้ง (เที่ยง)
/** ตารางเวลา→แสง (ชั่วโมงในวัน 0–24 · ไล่ต่อเนื่องแบบ smoothstep ระหว่างแถว · ท้ายตารางวนกลับแถว 0)
 *  dir = ทิศไปหาดวงอาทิตย์/จันทร์ · sunI/hemiI/amb = ความแรง · bg = สีพื้นหลัง · fire = ความแรง PointLight กองไฟ (ตัวคูณ) · glow = แสงเรืองของเปลว
 *  smoke = สีแวดล้อมที่ย้อมควัน (rgb) · กลางวัน (09–15) = ค่าเดิมของฉากกลางวัน */
/** แสงกลางคืน 2 แบบ (เจ้าของเกมให้ทำทั้งคู่) : dark = เดือนมืด มองลำบาก นอกรัศมีไฟแทบมองไม่เห็น · moon = แสงจันทร์น้ำเงิน แผนที่ยังอ่านออก */
const MOON = Object.freeze({ sun: '#6F86C8', sunI: 1.15, dir: [0.6, 0.85, -0.4], sky: '#34477E', gnd: '#1C2238', hemiI: 0.9, amb: 0.14, bg: '#0B1224', fire: 1, glow: 1, smoke: [0.30, 0.36, 0.55] });
const DARK = Object.freeze({ sun: '#26304A', sunI: 0.05, dir: [0.6, 0.85, -0.4], sky: '#141A2A', gnd: '#050608', hemiI: 0.1, amb: 0.02, bg: '#030407', fire: 1, glow: 1, smoke: [0.22, 0.2, 0.22] });
export const NIGHT_KINDS = Object.freeze({ dark: DARK, moon: MOON });
export const NIGHT_DEFAULT = 'dark';
const DAY_KEYS = Object.freeze([
  { h: 0,    night: true },
  { h: 4.5,  night: true },
  { h: 6,    sun: '#FFB080', sunI: 2.2,  dir: [-0.95, 0.3, 0.3],  sky: '#9CA8D0', gnd: '#5B4A45', hemiI: 0.75, amb: 0.12, bg: '#5E6288', fire: 0.7,  glow: 0.8,  smoke: [0.8, 0.75, 0.85] },
  { h: 8,    sun: '#FFE2B4', sunI: 2.3,  dir: [-0.85, 0.65, 0.5], sky: '#CFE6FF', gnd: '#6B5B45', hemiI: 1.1,  amb: 0.12, bg: '#2D4452', fire: 0.12, glow: 0.4,  smoke: [1.4, 1.4, 1.5] },
  { h: 10.5, sun: '#FFE9C4', sunI: 2.6,  dir: [-0.55, 0.85, 0.5], sky: '#CFE6FF', gnd: '#6B5B45', hemiI: 1.15, amb: 0.12, bg: '#2D4452', fire: 0.1,  glow: 0.35, smoke: [1.5, 1.5, 1.6] },
  { h: 14.5, sun: '#FFE9C4', sunI: 2.6,  dir: [-0.3, 0.85, 0.55], sky: '#CFE6FF', gnd: '#6B5B45', hemiI: 1.15, amb: 0.12, bg: '#2D4452', fire: 0.1,  glow: 0.35, smoke: [1.5, 1.5, 1.6] },
  { h: 16.5, sun: '#FFD2A0', sunI: 2.3,  dir: [0.5, 0.65, 0.5],   sky: '#E6E0E8', gnd: '#6B5545', hemiI: 1.0,  amb: 0.12, bg: '#4A4A5A', fire: 0.25, glow: 0.5,  smoke: [1.3, 1.2, 1.2] },
  { h: 18,   sun: '#FF8A3C', sunI: 3.2,  dir: [0.9, 0.36, 0.4],   sky: '#F0A070', gnd: '#6A4535', hemiI: 1.0,  amb: 0.12, bg: '#7A4F52', fire: 0.7,  glow: 0.85, smoke: [1.0, 0.7, 0.55] },
  { h: 19.5, sun: '#D8683C', sunI: 1.6,  dir: [0.95, 0.2, 0.3],   sky: '#7E5A86', gnd: '#3A2A3C', hemiI: 0.85, amb: 0.10, bg: '#3A2A4A', fire: 0.95, glow: 1,    smoke: [0.6, 0.45, 0.55] },
  { h: 21,   night: true },
]);
/** ตาราง DAY ของแสงกลางคืนแต่ละแบบ (แถว night: true ใช้ค่าของแบบนั้น) */
const DAY_BY_NIGHT = Object.freeze(Object.fromEntries(Object.entries(NIGHT_KINDS).map(([k, n]) => [k, Object.freeze(DAY_KEYS.map((r) => (r.night ? { ...n, h: r.h } : r)))])));

export function makeLights(scene) {
  const sun = new DirectionalLight(LIGHT.sun, LIGHT.sunPower);
  sun.castShadow = true;
  sun.shadow.bias = LIGHT.shadowBias;
  sun.shadow.normalBias = LIGHT.shadowNormal;
  const hemi = new HemisphereLight(LIGHT.hemiSky, LIGHT.hemiGround, LIGHT.hemiPower), amb = new AmbientLight('#FFFFFF', 0.12);
  scene.add(sun, sun.target, hemi, amb);
  return { sun, hemi, amb, dir: LIGHT.sunDir };
}

// ====================== กลางวัน–กลางคืน ======================
const mixN = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const colorOf = (hex) => new Color(hex);
/** ผสมสองแถวของ DAY ที่สัดส่วน t : สีผสมใน Color, เวกเตอร์ทิศ normalize */
function mixKeys(a, b, t) {
  const col = (k) => colorOf(a[k]).lerp(colorOf(b[k]), t);
  const dir = a.dir.map((v, i) => mixN(v, b.dir[i], t)), len = Math.hypot(...dir);
  return {
    sun: col('sun'), sky: col('sky'), gnd: col('gnd'), bg: col('bg'), dir: dir.map((v) => v / len),
    sunI: mixN(a.sunI, b.sunI, t), hemiI: mixN(a.hemiI, b.hemiI, t), amb: mixN(a.amb, b.amb, t),
    fire: mixN(a.fire, b.fire, t), glow: mixN(a.glow, b.glow, t), smoke: a.smoke.map((v, i) => mixN(v, b.smoke[i], t)),
  };
}
/** แสงของเวลา (นาทีของวัน 0–1440) : คืนค่าที่ผสมแล้ว · night = แบบกลางคืนใน NIGHT_KINDS */
export function daylightAt(minute, night = NIGHT_DEFAULT) {
  const DAY = DAY_BY_NIGHT[night] || DAY_BY_NIGHT[NIGHT_DEFAULT];
  const h = (((minute / 60) % 24) + 24) % 24, last = DAY.length - 1;
  if (h >= DAY[last].h) return mixKeys(DAY[last], { ...DAY[0], h: 24 }, smooth((h - DAY[last].h) / (24 - DAY[last].h)));
  let i = 0;
  while (DAY[i + 1].h <= h) i += 1;
  return mixKeys(DAY[i], DAY[i + 1], smooth((h - DAY[i].h) / (DAY[i + 1].h - DAY[i].h)));
}
/** ตั้งแสง/สีพื้นหลังตามเวลา : คืน look (fire/glow/smoke ให้ระบบกองไฟใช้) */
export function applyDaylight(ctx, minute) {
  const L = daylightAt(minute, ctx.st.night), l = ctx.lights;
  l.sun.color.copy(L.sun); l.sun.intensity = L.sunI; l.dir = L.dir;
  l.hemi.color.copy(L.sky); l.hemi.groundColor.copy(L.gnd); l.hemi.intensity = L.hemiI; l.amb.intensity = L.amb;
  ctx.scene.background.copy(L.bg);
  ctx.st.look = { fire: L.fire, glow: L.glow, smoke: L.smoke, minute };
  return ctx.st.look;
}
/** วางแสงอาทิตย์ตามโฟกัสกล้อง และคลุมเงาเฉพาะส่วนที่เห็น */
export function aimSun(lights, rig, aspect) {
  const st = rig.state, d = lights.dir, len = Math.hypot(...d), sun = lights.sun;
  const half = viewRadius(st, aspect) * LIGHT.shadowPad, dist = Math.max(LIGHT.sunDist, half + 2);
  sun.target.position.set(st.fx, st.fy, st.fz);
  sun.position.set(...d).multiplyScalar(dist / len).add(sun.target.position);
  const sc = sun.shadow.camera;
  sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.near = dist - half; sc.far = dist + half;
  sc.updateProjectionMatrix();
  sun.target.updateMatrixWorld();
}

// ====================== ต้นไม้บังสายตา ======================
/** ส่วนของต้นไม้ที่อยู่ในทรงกระบอกรัศมี radius รอบแนว จุดที่มอง → กล้อง จางแบบตาข่าย (dither · ไม่ต้องเรียงความลึก) · soft = ช่วงขอบที่ค่อย ๆ จาง
 *  near = ระยะจากจุดที่มองที่เริ่มจาง (ต้นที่จุดมองเองไม่จาง) · keep = สัดส่วนพิกเซลที่ยังเหลือตอนจางสุด */
const SIGHT = Object.freeze({ radius: 1.5, soft: 0.6, near: 0.6, keep: 0.18 });
/** แปะ shader ใส่ material (ใช้กับ InstancedMesh ได้) · คืน uniforms { uEye, uFocus } ให้ตั้งทุกเฟรม */
export function addSightFade(material) {
  const u = { uEye: { value: new Vector3() }, uFocus: { value: new Vector3() }, uSight: { value: [SIGHT.radius, SIGHT.soft, SIGHT.near, 1 - SIGHT.keep] } };
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vSightW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  vec4 sightW = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  sightW = instanceMatrix * sightW;
  #endif
  vSightW = (modelMatrix * sightW).xyz;`);
    sh.fragmentShader = 'uniform vec3 uEye; uniform vec3 uFocus; uniform float uSight[4]; varying vec3 vSightW;\n' + sh.fragmentShader.replace('void main() {', `void main() {
  vec3 sightD = uEye - uFocus;
  float sightL = length(sightD), sightA = dot(vSightW - uFocus, sightD) / max(sightL, 1e-4);
  float sightR = length(vSightW - uFocus - sightD * clamp(sightA / max(sightL, 1e-4), 0.0, 1.0));
  float sightK = (1.0 - smoothstep(uSight[0] - uSight[1], uSight[0], sightR)) * step(uSight[2], sightA) * uSight[3];
  if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < sightK) discard;`);
  };
  material.customProgramCacheKey = () => 'sight-fade';
  return u;
}

// ====================== หมอกเช้าในหุบ ======================
/** แผ่นกลมจางวางราบลอยเหนือน้ำ ริมน้ำ หนอง (InstancedMesh เดียว) · ความทึบและสีตามเวลา (เช้ามืดหนาสุด สายจางหาย) ค่อย ๆ เปลี่ยน · ลอยเลื่อนช้า ๆ
 *  keys = [ชั่วโมง, ความทึบ, สี] ไล่ต่อเนื่องระหว่างแถว (วนรอบวัน) · types = ชนิดช่องที่หมอกเกาะ · ease = ความเร็วไล่ตามค่าเป้า (ต่อวินาที) · drift = [ความถี่, ระยะ] */
const MIST = Object.freeze({
  types: ['stream', 'lowland', 'marsh'], count: 140, size: [1.6, 3.2], above: [0.12, 0.55], squash: [0.6, 1.1], seed: 7, jitter: 1.6,
  ease: 0.6, drift: [0.05, 0.35], driftZ: 0.7, renderOrder: 2, alphaRes: 32, segs: 14, minOpacity: 0.01, minutesPerHour: 60, hoursPerDay: 24,
  keys: [
    [0, 0.04, '#1A2130'], [4.5, 0.12, '#3A4258'], [6, 0.22, '#E9D8CC'], [7.5, 0.18, '#EEF2F0'],
    [9.5, 0, '#EEF2F0'], [17.5, 0, '#EEE0D0'], [19.5, 0.06, '#6A5A6A'], [21, 0.04, '#1A2130'],
  ],
});

function lcg(seed) {
  let x = (seed >>> 0) || 1;
  return () => (x = (x * 1664525 + 1013904223) >>> 0) / 4294967296;
}

/** ขอบจางแบบรัศมี (ใช้เป็น alphaMap) */
function radialAlpha(n) {
  const d = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const r = Math.hypot(i - n / 2 + 0.5, j - n / 2 + 0.5) / (n / 2), a = Math.max(0, 1 - r * r) * 255;
      d.set([a, a, a, 255], (j * n + i) * 4);
    }
  }
  const tex = new DataTexture(d, n, n, RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

/** ความทึบ/สีของเวลา (นาทีของวัน) จากตาราง keys */
function mistAt(minute) {
  const H = MIST.hoursPerDay, h = (((minute / MIST.minutesPerHour) % H) + H) % H, K = MIST.keys;
  let i = K.length - 1;
  while (i > 0 && K[i][0] > h) i -= 1;
  const a = K[i], b = K[(i + 1) % K.length], span = ((b[0] - a[0] + H) % H) || H, t = ((h - a[0] + H) % H) / span;
  return { op: a[1] + (b[1] - a[1]) * t, color: new Color(a[2]).lerp(new Color(b[2]), t) };
}

/** จุดวางแผ่นหมอก : ช่องที่เห็นเต็มและเป็นชนิด MIST.types · ground(x, z) → y */
function mistSpots(snap, ground) {
  const cells = snap.map.tiles.filter((t) => MIST.types.includes(t.type) && snap.vis[t.idx] === 1), rnd = lcg(MIST.seed + snap.seed * 7), out = [];
  const n = Math.min(MIST.count, cells.length * 2), mix = (r) => r[0] + rnd() * (r[1] - r[0]);
  for (let k = 0; k < n && cells.length; k++) {
    const t = cells[Math.floor(rnd() * cells.length)], x = t.px * S3 + (rnd() - 0.5) * MIST.jitter, z = t.py * S3 + (rnd() - 0.5) * MIST.jitter;
    out.push({ x, y: ground(x, z) + mix(MIST.above), z, size: mix(MIST.size), sq: mix(MIST.squash) });
  }
  return out;
}

/** createMist(scene, snap, ground) → { update(dt, t, minute), dispose() } · สร้างใหม่เมื่อหมอกสงครามเปลี่ยน (ไม่ใช่ทุกเฟรม) */
export function createMist(scene, snap, ground) {
  const spots = mistSpots(snap, ground), geo = new CircleGeometry(1, MIST.segs).rotateX(-Math.PI / 2), alpha = radialAlpha(MIST.alphaRes);
  const mat = new MeshBasicMaterial({ color: '#EEF2F0', transparent: true, opacity: 0, depthWrite: false, alphaMap: alpha, fog: false });
  const mesh = new InstancedMesh(geo, mat, Math.max(1, spots.length)), m = new Matrix4(), q = new Quaternion(), p = new Vector3(), sc = new Vector3();
  spots.forEach((o, i) => mesh.setMatrixAt(i, m.compose(p.set(o.x, o.y, o.z), q, sc.set(o.size, 1, o.size * o.sq))));
  mesh.count = spots.length;
  mesh.frustumCulled = false;
  mesh.renderOrder = MIST.renderOrder;
  scene.add(mesh);
  const st = { op: 0, init: false };
  return {
    update(dt, t, minute) {
      const L = mistAt(minute), k = st.init ? Math.min(1, dt * MIST.ease) : 1;
      st.init = true;
      st.op += (L.op - st.op) * k;
      mat.color.lerp(L.color, k);
      mat.opacity = st.op;
      mesh.visible = st.op > MIST.minOpacity;
      mesh.position.set(Math.sin(t * MIST.drift[0]) * MIST.drift[1], 0, Math.cos(t * MIST.drift[0] * MIST.driftZ) * MIST.drift[1]);
    },
    dispose() { scene.remove(mesh); mesh.dispose(); geo.dispose(); alpha.dispose(); mat.dispose(); },
  };
}
