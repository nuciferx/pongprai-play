import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { LAB } from '../config.js';

export function labCamera(canvas, onDrag, enabled, onTap, zoomRange = LAB.zoom) {
  const camera = new PerspectiveCamera(30, 1, 0.02, 250);
  const focus = new Vector3();
  let yaw, tilt, radius, framing;
  function update() {
    const distance = radius * Math.max(1, framing / camera.aspect);
    camera.position.setFromSphericalCoords(distance, Math.PI / 2 - tilt, yaw).add(focus);
    camera.lookAt(focus);
  }
  function preset([angle, elevation, distance, y, z, x = 0, aspect = 0.68]) {
    framing = aspect;
    yaw = angle;
    tilt = elevation;
    radius = distance;
    focus.set(x, y, z);
    update();
  }
  function resize(width, height) {
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    update();
  }
  function zoom(scale) {
    radius = MathUtils.clamp(radius * scale, ...zoomRange);
    update();
  }
  bindGestures(canvas, enabled, zoom, (dx, dy) => {
    yaw -= dx * LAB.drag;
    tilt = MathUtils.clamp(tilt + dy * LAB.drag, ...LAB.tilt);
    onDrag();
    update();
  }, onTap);
  preset(LAB.initial);
  return { camera, resize, preset, get yaw() { return yaw; } };
}

function bindGestures(canvas, enabled, zoom, orbit, onTap) {
  let start;
  const touches = new Map();
  const gap = ([a, b]) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  canvas.addEventListener('pointerdown', e => {
    if (!enabled()) return;
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, e);
    start = touches.size === 1 ? e : null;
  });
  canvas.addEventListener('pointerup', e => {
    if (!start || gap([start, e]) > LAB.tapSlop || start.pointerId !== e.pointerId || !enabled()) return;
    const rect = canvas.getBoundingClientRect();
    onTap?.({ x: 2 * (e.clientX - rect.left) / rect.width - 1, y: 1 - 2 * (e.clientY - rect.top) / rect.height });
  });
  canvas.addEventListener('lostpointercapture', e => touches.delete(e.pointerId));
  canvas.addEventListener('pointermove', e => {
    const last = touches.get(e.pointerId);
    if (!last) return;
    if (start && gap([start, e]) <= LAB.tapSlop) return;
    start = null;
    const before = touches.size === 2 && gap(touches.values());
    touches.set(e.pointerId, e);
    if (touches.size === 1) orbit(e.clientX - last.clientX, e.clientY - last.clientY);
    if (before) zoom(before / Math.max(1, gap(touches.values())));
  });
  canvas.addEventListener('wheel', e => {
    if (!enabled()) return;
    e.preventDefault();
    zoom(Math.exp(e.deltaY * LAB.wheel));
  }, { passive: false });
}
