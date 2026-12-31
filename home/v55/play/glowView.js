// glowView.js — ของตรงหน้าสว่างขึ้นนิดหน่อยด้วยแสงอุ่น · ตัวชี้หลักคือดาวกระพริบ (promptView.js)
import { PointLight } from 'three';
import { GLOW } from './configPlay.js';

/** → show(at | null, dt, t) ทุกเฟรม */
export function createGlow({ v, foot }) {
  const lamp = new PointLight(GLOW.color, 0, GLOW.reach, 1.2); lamp.userData.hint = true;   // ไม่ใช่ดวงไฟในฉาก : nightView.js ข้ามไป
  v.scene.add(lamp);
  let k = 0;
  return (at, dt, t) => {
    k += ((at ? 1 : 0) - k) * Math.min(1, dt * 10);
    if (at) lamp.position.set(at.x, foot(at.x, at.z) + GLOW.up, at.z);
    const beat = 0.85 + Math.sin(t * 3.2) * 0.15;
    lamp.intensity = k * beat * GLOW.light;
  };
}
