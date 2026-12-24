// beastsGait.js — จังหวะขี่ม้า : เร่ง/ผ่อนความเร็วนุ่ม ท่าเดิน/เหยาะ/ควบตามความเร็วจริง อัตราเลี้ยวตามความเร็ว · ตรรกะล้วน ไม่รู้จัก three
import { BEAST } from './configAnimals.js';

const S = BEAST.speed, G = BEAST.gait;

/** ความเร็วจริง (หน่วย/วินาที) → ท่าของม้า : null ยืน | 'walk' | 'trot' | 'gallop' */
export const gaitOf = (v) => (v < G.still ? null : v < G.trotFrom ? 'walk' : v < G.gallopFrom ? 'trot' : 'gallop');
/** 0 = ความเร็วเดินขี่ → 1 = ควบเต็ม */
export const gallopness = (v) => Math.min(1, Math.max(0, (v - S.ride) / (S.gallop - S.ride)));
/** อัตราเลี้ยวของตัวเราตอนขี่ (เรเดียน/วินาที ของการเกลี่ยทิศ) : ยิ่งเร็วยิ่งเลี้ยวกว้าง */
export const turnRate = (v) => G.turnWalk + (G.turnGallop - G.turnWalk) * gallopness(v);

/** ตัวเร่ง/ผ่อน : step(wantRun, moving, dt) → ความเร็วขี่ตอนนี้ · กดวิ่งไล่ขึ้นสู่ควบ · ปล่อยผ่อนกลับ · หยุดเดินเริ่มใหม่จากความเร็วขี่ */
export function createGait() {
  let v = S.ride;
  return {
    step(wantRun, moving, dt) {
      if (!moving) return v = S.ride;
      const want = wantRun ? S.gallop : S.ride, rate = (want > v ? G.accel : G.brake) * dt;
      return v = Math.abs(want - v) <= rate ? want : v + Math.sign(want - v) * rate;
    },
    get v() { return v; },
  };
}
