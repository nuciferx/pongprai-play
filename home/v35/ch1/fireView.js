// fireView.js — เปลว แสง และเสียงของกองไฟที่ก่อเอง : ดวงไฟเดียวต่อแผนที่ (สร้างตอนเปิด ย้ายตามกองที่ติด) เปลวเล็กลงก่อนดับ · ไม่แก้สถานะเกม
import { createFires } from '../fire.js';
import { FIRE, FIRE_VIEW as V } from './configFire.js';
import { CH1_WHERE } from './configSave.js';
import { fireLeft, fireLit, firesOn } from './fireRules.js';

export function createFireView({ v, g, S, foot, hero, sound }) {
  if (S.id === CH1_WHERE) return null;   // ในเมืองวางไม่ได้
  const lit = () => firesOn(g, S.id).find((p) => fireLit(g, p));
  let now = lit();
  const spot = { x: now?.x ?? 0, y: now ? foot(now.x, now.z) + V.y : 0, z: now?.z ?? 0, size: V.size, light: V.light, glow: V.glow, smoke: V.smoke, on: () => !!now };
  const fires = createFires(v.scene, [spot]);
  /** 1 = เต็มเปลว · ใกล้ดับลดลงถึง V.least */
  const strength = () => V.least + (1 - V.least) * Math.min(1, fireLeft(g, now) / FIRE.low);
  function crackle(dt) {
    const near = 1 - Math.hypot(hero.at.x - now.x, hero.at.z - now.z) / V.hear;
    if (near > 0 && Math.random() < dt * V.crackle) sound.play(Math.random() < 0.2 ? 'pop' : 'crack', near * near * (0.3 + Math.random() * 0.6) + 0.002);
  }
  return {
    update(dt, t, dark) {
      now = lit();
      if (now) {
        const k = strength(), ease = Math.min(1, dt * 3);
        Object.assign(spot, { x: now.x, y: foot(now.x, now.z) + V.y, z: now.z });
        spot.size += (V.size * k - spot.size) * ease; spot.glow += (V.glow * k - spot.glow) * ease;
        crackle(dt);
      }
      fires.update(dt, t, dark, v.camera);
    },
  };
}
