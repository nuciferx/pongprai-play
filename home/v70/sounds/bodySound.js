// bodySound.js — เสียงของตัวเรา : เปิดปิดเป้ ถอดใส่เสื้อผ้า หยิบของขึ้นมือ · ดูจากสถานะที่เปลี่ยน ไม่ต้องให้ทุกทางที่กดมาเรียก
import { wornClothes } from '../ch1/clothesRules.js';
import { CLOSE, HOLD, HOLD_ANY, OPEN } from './configSounds.js';

/** เรียก go(ใหม่, เก่า) เมื่อค่าเปลี่ยน · ค่าแรกไม่นับ */
function watch(read, go) {
  let was;
  return () => { const now = read(); if (was !== undefined && now !== was) go(now, was); was = now; };
}
export function createBodySound(m) {
  const { g, hud, sound } = m;
  const all = [
    watch(() => hud.card() ?? '', (now, was) => { const id = OPEN[now] && !(OPEN[was] && now !== 'bag') ? OPEN[now] : now ? null : CLOSE[was]; if (id) sound.play(id); }),
    watch(() => `${wornClothes(g).join()}|${Object.keys(g.gearOff ?? {}).filter((id) => g.gearOff[id]).sort().join()}`, () => sound.play('wear')),
    watch(() => m.ui?.hand.held() ?? '', (now) => sound.play(HOLD[now] ?? HOLD_ANY, now ? 1 : 0.7)),
  ];
  return () => { for (const look of all) look(); };
}
