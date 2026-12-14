// camera3d.js — กล้อง Orthographic ของฉาก 3D : หมุนรอบจุดโฟกัส 360° · สลับมุมก้ม 40°/64° · ซูม · เลื่อน (ลาก/คีย์บอร์ด)
// ไม่ import อะไรจาก sim · รับ element ที่จะฟังเหตุการณ์ · ส่งมุมกล้องให้ฉากผ่าน rig.camera
import { OrthographicCamera } from '../../vendor/three.module.js';

/** viewHalf = ครึ่งความสูงจอ (หน่วยโลก) ที่ zoom 1 · zoomDefault = ซูมเริ่มต้น (ให้ px ต่อหน่วยบนจอใกล้เกม 2D) · dist = ระยะกล้องจากโฟกัส · tilts = มุมก้มที่สลับได้ (องศา) */
export const CAM = Object.freeze({
  viewHalf: 13, zoomDefault: 1.2, dist: 240, near: 1, far: 700, zoomMin: 0.035, zoomMax: 4, wheelStep: 1.1,
  overviewPad: 1.12, flightSpeed: 6, riseSpeed: 9,
  tilts: Object.freeze([40, 64]), tiltSpeed: 7, yawDragDeg: 0.35, yawKeyDeg: 90, panKey: 16, yawDefault: 0,
});
const RES = Object.freeze({ pixelDiv: 2, maxDpr: 2, shadowPixel: 1024, shadowCrisp: 2048 });
const RAD = Math.PI / 180;
const KEYS = Object.freeze({ yawL: 'KeyQ', yawR: 'KeyE', up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', tilt: 'KeyT' });

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** เลื่อนโฟกัสบนพื้นตามทิศกล้อง : right/forward เป็นหน่วยโลก */
function panBy(st, right, forward) {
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
  const f = st.flight;
  if (f) {
    const k = 1 - Math.exp(-CAM.flightSpeed * dt);
    st.fx += (f.x - st.fx) * k;
    st.fz += (f.z - st.fz) * k;
    st.zoom *= (f.zoom / st.zoom) ** k;
    if (Math.hypot(f.x - st.fx, f.z - st.fz, f.zoom - st.zoom) < 0.001) {
      st.fx = f.x; st.fz = f.z; st.zoom = f.zoom; st.flight = null;
    }
  }
  const y = st.heightAt(st.fx, st.fz);
  st.fy += (y - st.fy) * (1 - Math.exp(-CAM.riseSpeed * dt));
}

/** รัศมีโลกที่อาจอยู่ในจอ รวมส่วนที่ยื่นเข้ามาจากด้านบนเมื่อมองเฉียง */
export function viewRadius(st, aspect) {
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
    else st.yaw -= dx * CAM.yawDragDeg;
  });
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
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
    st.zoom = clamp(st.zoom * (cur.d / Math.max(1, g.prev.d)), CAM.zoomMin, CAM.zoomMax);
    st.yaw += (cur.ang - g.prev.ang) / RAD;
    panPixels(el, st, cur.x - g.prev.x, cur.y - g.prev.y);
    g.prev = cur;
  });
}

function bindKeys(st, held) {
  window.addEventListener('keydown', (e) => {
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

/** สร้างกล้อง + ตัวควบคุม : { camera, state, update(dt, aspect), setBounds, focus } */
export function createCameraRig(element, opts = {}) {
  const camera = new OrthographicCamera(-1, 1, 1, -1, CAM.near, CAM.far), held = new Set();
  const tiltIdx = Math.max(0, CAM.tilts.indexOf(opts.tilt ?? CAM.tilts[0]));
  const st = {
    fx: 0, fy: 0, fz: 0, yaw: opts.yaw ?? CAM.yawDefault, tilt: CAM.tilts[tiltIdx], tiltIdx, zoom: opts.zoom ?? CAM.zoomDefault,
    heightAt: opts.heightAt ?? (() => 0), flight: null, overview: false, padding: CAM.overviewPad,
    bounds: { minX: -1e4, maxX: 1e4, minZ: -1e4, maxZ: 1e4 },
  };
  element.style.touchAction = 'none';
  bindMouse(element, st);
  bindTouch(element, st);
  bindKeys(st, held);
  return {
    camera, state: st,
    update(dt, aspect) { stepKeys(st, held, dt); stepFocus(st, dt, aspect); applyCamera(camera, st, aspect); },
    setBounds(b) { st.bounds = b; },
    focus(x, z) {
      st.overview = false; st.flight = null;
      st.fx = x; st.fz = z; st.fy = st.heightAt(x, z);
    },
    setOverview(on, { padding = CAM.overviewPad } = {}) {
      if (on) { st.padding = padding; st.flight = null; }
      else if (st.overview) st.flight = { x: st.fx, z: st.fz, zoom: opts.zoom ?? CAM.zoomDefault };
      st.overview = !!on;
    },
    flyTo(x, z, zoom = st.zoom) {
      st.overview = false;
      st.flight = { x, z, zoom: clamp(zoom, CAM.zoomMin, CAM.zoomMax) };
    },
  };
}
