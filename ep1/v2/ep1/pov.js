// pov.js — กล้องสายตาดิน (บุคคลที่หนึ่ง) : หัวโยกตามก้าว เซตามน้ำ สั่นตอนแผ่นดินไหว · สลับกับกล้องมุมสูงได้
import { Vector3 } from 'three';

const KEY = 'pongprai-ep1-view', EYE = 1.05, FOV = 68, NEAR = 0.05;
const _look = new Vector3(), _ahead = new Vector3();

/** ใช้ yaw/pitch เดิมของ view.js : ลากจอ = หันหัว · steer() เดินตามทิศที่มองอยู่แล้ว */
export function createPov(v, hero, floor) {
  let on = localStorage.getItem(KEY) !== 'top';
  const lens = () => {
    if (!on) return;
    v.camera.fov = FOV; v.camera.near = NEAR; v.camera.updateProjectionMatrix();
  };
  addEventListener('resize', lens);
  const pov = {
    get on() { return on; },
    toggle() {
      on = !on; try { localStorage.setItem(KEY, on ? 'pov' : 'top'); } catch { /* ไม่จำก็ได้ */ }
      v.camera.near = 0.3; v.resize(); lens(); hero.root.visible = !on; return on;
    },
    /** fx = { tip (เซ 0–1), shake, deep } · aim = จุดที่ต้องหันไปมอง (ฉากจบ) หรือ null */
    update(dt, t, fx, aim) {
      if (!on) return;
      hero.root.visible = false;
      const p = hero.at, bob = Math.sin(hero.phase) * 0.03 * hero.pace, y = floor(p.x, p.z) + EYE + bob - fx.deep * 0.15;
      if (aim) v.cam.yaw = turn(v.cam.yaw, Math.atan2(p.x - aim.x, p.z - aim.z), dt);
      const down = v.cam.pitch - 0.8, c = Math.cos(down);
      _look.set(-Math.sin(v.cam.yaw) * c, -Math.sin(down), -Math.cos(v.cam.yaw) * c);
      v.camera.position.set(p.x + (Math.random() - 0.5) * fx.shake, y + (Math.random() - 0.5) * fx.shake, p.z);
      v.camera.lookAt(_ahead.copy(v.camera.position).add(_look));
      v.camera.rotateZ(Math.sin(t * 6.5) * fx.tip * 0.18);
      hero.yaw = v.cam.yaw + Math.PI;                                  // ของตรงหน้า = ของที่มองอยู่
      v.cam.at.copy(aim ? { x: aim.x, y: floor(aim.x, aim.z), z: aim.z } : v.camera.position).y -= aim ? 0 : 1; // อุโมงค์โปร่งของต้นไม้ : ปกติไม่ตัด ฉากจบตัดถึงสถานี
    },
  };
  lens(); hero.root.visible = !on;
  return pov;
}
const turn = (a, b, dt) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.min(1, dt * 1.2);
