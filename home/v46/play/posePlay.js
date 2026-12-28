// posePlay.js — ท่าที่สั่งเอง : ย่อซุ่ม กับนั่งพักบนพื้น · เดินหรือลงมือ = ลุก · นั่งแล้วแรงขึ้นเร็วตามกติกาเดิมใน vitals.js
import { HUNT_GRASS } from '../configHunting.js';

export function createPose(m) {
  const { g, hero } = m;
  let low = false, seat = null, posed = false;
  const free = () => !g.ride && !hero.busy && !m.place?.active() && !m.grill?.busy() && !m.live?.holding();
  const rise = () => { seat = null; };
  return {
    low: () => low, seat: () => seat, rise,
    crouch() { rise(); low = !low; },
    sit() {
      if (seat) return rise();
      if (!free()) return;
      hero.prepareSit(); low = false; m.tap.clear(); seat = { x: hero.at.x, z: hero.at.z, yaw: hero.yaw, top: 0 };
    },
    /** ทิศเดินผ่านตัวนี้ : ขยับ = ลุก */
    steer(dir) { if (seat && Math.hypot(dir.x, dir.z) > 0.05) rise(); return dir; },
    /** ในทุ่ง huntingInput.js คิดความช้าให้แล้ว */
    slow: () => (low && !m.live ? HUNT_GRASS.slow : 1),
    /** หลัง m.live และ m.grill ตั้งท่าของตัวเองแล้ว */
    update() {
      if (hero.busy || g.ride) rise();
      if (m.live) return;                    // ทุ่ง : ท่าตั้งใน huntingInput.js จาก low() กับ seat()
      hero.seat = seat;
      if (low || posed) { hero.crouch(low && !hero.busy); posed = low; }
    },
  };
}
