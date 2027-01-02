// posePlay.js — ท่าที่สั่งเอง : ย่อซุ่ม นั่งพักบนพื้น และหมอบ · นั่งอยู่แล้วเดิน = ลุก · หมอบอยู่แล้วเดิน = คลาน วิ่งหรือลงมือ = ลุก · นั่งแล้วแรงขึ้นเร็วตามกติกาเดิมใน vitals.js
import { HUNT_GRASS } from '../configHunting.js';

const CRAWL = 0.2, MOVING = 0.05;   // CRAWL = ความเร็วคลานเทียบกับเดิน
export function createPose(m) {
  const { g, hero } = m;
  let low = false, flat = false, dash = false, seat = null, posed = false;
  const free = () => !g.ride && !hero.busy && !hero.locked && !m.place?.active() && !m.grill?.busy() && !m.live?.holding() && !m.fight?.hot();
  const rise = () => { seat = null; flat = false; };
  const running = () => m.ctl.running() || m.hud.running() || !!m.ui?.running();
  const sneak = () => low || flat;
  hero.prepareSit();
  /** หมอบ / ลุก */
  const prone = () => {
    if (flat) return rise();
    if (!free()) return;
    rise(); low = dash = false; if (m.rules) m.rules.sitting = false; m.tap.clear(); flat = true;
  };
  prone.on = () => flat;
  return {
    /** ตัวต่ำ (ย่อหรือหมอบ) · squat = ย่ออย่างเดียว */
    low: sneak, squat: () => low, seat: () => seat, rise, prone,
    crouch() { rise(); low = !low; if (low) dash = false; },
    /** มือถือ : ยืนขึ้นแล้ววิ่งค้างทุกครั้งที่เดิน (on) หรือกลับมาเดินธรรมดา */
    go(on) { rise(); low = false; dash = on; if (m.rules) m.rules.sitting = false; }, dash: () => dash,
    sit() {
      if (seat) return rise();
      if (m.rules?.sitting) { m.rules.sitting = false; return; }
      if (!free()) return;
      rise(); low = dash = false; m.tap.clear(); seat = { x: hero.at.x, z: hero.at.z, yaw: hero.yaw, top: 0, floor: true };
    },
    /** ทิศเดินผ่านตัวนี้ : ขยับ = ลุกจากที่นั่ง · วิ่ง = ลุกจากหมอบ */
    steer(dir) { if (Math.hypot(dir.x, dir.z) > MOVING && (seat || (flat && running()))) rise(); return dir; },
    /** ในทุ่ง huntingInput.js คิดความช้าของการย่อให้แล้ว */
    slow: () => (flat ? CRAWL / (m.live ? HUNT_GRASS.slow : 1) : low && !m.live ? HUNT_GRASS.slow : 1),
    /** หลัง m.live และ m.grill ตั้งท่าของตัวเองแล้ว */
    update() {
      if (hero.busy || g.ride) rise(); else if (flat && !free()) flat = false;
      hero.prone = flat;
      if (m.live) return;                    // ทุ่ง : ท่าตั้งใน huntingInput.js จาก low() กับ seat()
      hero.seat = seat;
      if (sneak() || posed) { hero.crouch(sneak() && !hero.busy); posed = sneak(); }
    },
  };
}
