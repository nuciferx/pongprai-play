// lodgePart.js — ชิ้นส่วนป้ายที่พักหน้าเรือนของ Martha : กลางวันบอกราคาและที่ยังขาด · ตั้งแต่พลบค่ำเปิดการ์ดเข้าพัก (sleepCard.js)
import { say } from '../bag.js';
import { MARKET } from '../marketPlan.js';
import { LODGE_SPOT, LODGE_TEXT } from './configLodge.js';
import { SLEEP } from './configSleep.js';
import { timeOf } from './fireRules.js';
import { LODGE_STAY, lodgeText } from './lodgeRules.js';
import { openOffer } from './sleepCard.js';
import { isNight } from './sleepRules.js';
import { repel } from '../townGround.js';

const KIND = 'lodgeSign', SPOT = Object.freeze({ kind: KIND, i: 0, x: LODGE_STAY.x, z: LODGE_STAY.z, r: LODGE_SPOT.r });
const BOX = Object.freeze({ x: SPOT.x, z: SPOT.z, w: LODGE_SPOT.w, d: LODGE_SPOT.d });
export const lodgePart = (g, S) => (S.id !== MARKET.id ? null : {
  id: 'lodge',
  things: () => [SPOT],
  offers: { [KIND]: () => (isNight(g) ? openOffer(LODGE_STAY, LODGE_TEXT.stay) : { label: LODGE_TEXT.label, anim: null, ms: 0 }) },
  acts: { [KIND]: () => [say(`${lodgeText(g)} · ${LODGE_TEXT.from(timeOf(SLEEP.from))}`)] },
  block: (p, from, radius) => repel(p, BOX, radius),
  view: (m) => import('./lodgeView.js').then((x) => x.createLodgeView(m, SPOT)),
});
