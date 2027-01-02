// climbPlay.js — ต่อความเหนื่อยตามทางชันเข้ากับตัวเรา : ความชันที่กำลังเดิน ท่าโน้มตัว และเสียงหอบ · กติกาอยู่ใน climbRules.js
import { createGrade, leanAt, pantAt } from './climbRules.js';
import { CLIMB_POSE } from './configClimb.js';
import { isWeak } from './ch1/woundRules.js';

/** ctx = { g, height(x, z), sound? } → { grade(hero) ขี่ม้า = 0, pose(dt, hero) เรียกหลังท่าเหนื่อย, breathe(dt) } */
export function createClimb({ g, height, sound }) {
  const measure = createGrade(); let grade = 0, lean = 0, wait = 0;
  return {
    grade(hero) {
      const { x, z } = hero.at, now = measure(x, height(x, z), z);
      return grade = g.ride === 'horse' ? 0 : now;
    },
    pose(dt, hero) {
      const on = hero.pace > 0.1 && !hero.busy && !hero.seat && !g.ride && !hero.prone;
      lean += ((on ? leanAt(grade) : 0) - lean) * Math.min(1, dt * CLIMB_POSE.ease);
      if (hero.root) hero.root.rotation.x += lean;
    },
    /** บาดเจ็บหนักมีเสียงหอบของตัวเองแล้ว (ch1/woundView.js) */
    breathe(dt) {
      const p = pantAt(g.vit.energy); wait -= dt;
      if (!p || isWeak(g) || wait > 0) return;
      wait = p.every; sound?.play('gasp', p.loud);
    },
  };
}
