// placeInput.js — เมาส์และนิ้วระหว่างเลือกจุดวาง : จุดบนพื้นที่ชี้ คลิกขวาไม่ลาก และชนิดของตัวชี้ล่าสุด · ไม่รู้จักกติกาและสถานะเกม
import { Vector3 } from 'three';
import { PLACE_VIEW as VIEW } from './configPlace.js';

const RIGHT = 2;
/** จุดบนพื้นใต้ตำแหน่งจอ (ไล่หาความสูงพื้น 4 รอบ) · ชี้ฟ้า = null */
export function groundAt(v, foot, sx, sy) {
  const rect = v.renderer.domElement.getBoundingClientRect(), from = v.camera.position;
  const dir = new Vector3((sx - rect.left) / rect.width * 2 - 1, 1 - (sy - rect.top) / rect.height * 2, 0.5).unproject(v.camera).sub(from).normalize();
  if (dir.y > -0.05) return null;
  let y = foot(v.cam.at.x, v.cam.at.z), p = null;
  for (let k = 0; k < 4; k++) { const t = (y - from.y) / dir.y; p = { x: from.x + dir.x * t, z: from.z + dir.z * t }; y = foot(p.x, p.z); }
  return p;
}
/** on = { active(), cancel() } → { mouse: { x, y } | null เมาส์ชี้อยู่, touch: ตัวชี้ล่าสุดเป็นนิ้ว } */
export function createPlaceInput(v, on) {
  const canvas = v.renderer.domElement, state = { mouse: null, touch: v.coarse };
  let right = null;
  canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { state.mouse = { x: e.clientX, y: e.clientY }; state.touch = false; } });
  canvas.addEventListener('pointerdown', (e) => {
    state.touch = e.pointerType !== 'mouse'; if (state.touch) state.mouse = null;
    right = !state.touch && e.button === RIGHT ? { x: e.clientX, y: e.clientY } : null;
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!right || e.button !== RIGHT) return;
    const still = Math.hypot(e.clientX - right.x, e.clientY - right.y) < VIEW.tapPx; right = null;
    if (still && on.active()) on.cancel();
  });
  return state;
}
