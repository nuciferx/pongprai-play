// lodgePart.js — ชิ้นส่วนป้ายที่พักหน้าเรือนของ Martha : กลางวันบอกราคาและที่ยังขาด · ตั้งแต่พลบค่ำเปิดการ์ดเข้าพัก (sleepCard.js)
import { say } from '../bag.js';
import { LODGE_SPOT, LODGE_TEXT } from './configLodge.js';
import { SLEEP } from './configSleep.js';
import { timeOf } from './fireRules.js';
import { LODGE_STAY, lodgeText } from './lodgeRules.js';
import { openOffer } from './sleepCard.js';
import { isNight } from './sleepRules.js';
import { townOf } from './townSpot.js';
import { repel } from '../townGround.js';

const KIND = 'lodgeSign';
export function lodgePart(g, S) {
  const town = townOf(S);
  if (!town) return null;
  const stay = town.place(LODGE_STAY), spot = Object.freeze({ kind: KIND, i: 0, x: stay.x, z: stay.z, r: LODGE_SPOT.r }), box = { x: stay.x, z: stay.z, w: LODGE_SPOT.w, d: LODGE_SPOT.d };
  return {
    id: 'lodge',
    things: () => [spot],
    offers: { [KIND]: () => (isNight(g) ? openOffer(stay, LODGE_TEXT.stay) : { label: LODGE_TEXT.label, anim: null, ms: 0 }) },
    acts: { [KIND]: () => [say(`${lodgeText(g)} · ${LODGE_TEXT.from(timeOf(SLEEP.from))}`)] },
    block: (p, from, radius) => repel(p, box, radius),
    view: (m) => import('./lodgeView.js').then((x) => x.createLodgeView(m, spot)),
  };
}
