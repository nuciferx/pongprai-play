// woundPart.js — ชิ้นส่วนบาดแผล : เลือดออกตามเวลา งานพันแผล และแจ้งว่าตาย · ใช้ทุกแผนที่เมื่อเปิดระบบ (g.fight)
import { WOUND_ACT } from './configWound.js';
import { bind, bleedStep, fights, fixWound, isDead, press } from './woundRules.js';

export function woundPart(g) {
  if (!fights(g)) return null;
  let told = false;
  fixWound(g);
  return {
    id: 'wound',
    acts: { [WOUND_ACT.bind]: bind, [WOUND_ACT.press]: press },
    step(game, S, at, dt) {
      bleedStep(game, dt);
      if (told || !isDead(game)) return [];
      told = true;
      return [{ type: 'died' }];
    },
    view: (m) => import('./woundView.js').then((x) => x.createWoundView(m)),
  };
}
