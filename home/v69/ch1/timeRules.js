// timeRules.js — เดินเวลาในเกม ที่เดียวของบทที่ 1 : รายเฟรม (stepTime) งานที่ใช้นาทีกับการเดินทาง (passMinutes) และการหลับ (sleepMinutes) ใช้สูตรเดียวกัน · ตรรกะล้วน
// เวลาถูกแบ่งเป็นช่วงที่อัตราคงที่ (bodyRules.js) จะเดินก้อนเดียวหรือหลายก้อนจึงได้ผลเท่ากัน · ข้ามเที่ยงคืน g.day + 1 · เหตุการณ์เช้าเกิดที่ RULE.dawn วันละครั้ง (g.dawned)
// ผู้เรียก passMinutes (siteMain.js บอท beastsTrip.js) เรียกครั้งเดียวต่องาน หลังท่าจบ ก่อน acts · หลอดหมดกลางก้อน = ค้างที่ 0 แล้ว faintRules.js ตัดสินหลังจบก้อน
import { wearStep } from './mendRules.js';
import { RULE, VITAL } from '../config.js';
import { lateOf } from '../machines.js';
import { dawnEvents, passNight, tick } from '../rules.js';
import { capOf } from '../vitals.js';
import { DAY_MIN, EPS, bodyRates, untilChange } from './bodyRules.js';
import { wornClothes } from './clothesRules.js';
import { BARS, BODY } from './configBody.js';
import { isChapter } from './mode.js';

/** นาทีเกมต่อวินาทีจริง (06:00–22:00 ใน BODY.dayMin นาที) */
export const RATE = (22 - 6) * 60 / (BODY.dayMin * 60);
const clamp = (v) => Math.max(0, Math.min(VITAL.max, v));
/** ปัดค่าที่ห่างจุดเปลี่ยนไม่ถึง EPS ให้ตรงจุด กันเศษทศนิยมตกผิดฝั่ง */
const snap = (value, marks) => marks.find((m) => Math.abs(value - m) < EPS) ?? value;

function applyBody(g, rates, min) {
  for (const id of BARS) g.vit[id] = clamp(g.vit[id] + rates[id] * min);
  g.vit.wake = snap(g.vit.wake, [BODY.wake.low]);
}
function turnClock(g, min) {
  g.min = snap(g.min + min, [RULE.dawn, BODY.coldFrom, DAY_MIN]);
  if (g.min >= DAY_MIN) { g.min -= DAY_MIN; g.day += 1; }
}
function morning(g) {
  if (g.min < RULE.dawn || g.dawned >= g.day) return [];
  g.dawned = g.day;
  return dawnEvents(g);
}
/** → { events, fire: นาทีที่มีไฟ, cold: นาทีที่หลอดอุ่นลด } */
function advance(g, min, at, how) {
  const out = { events: [], fire: 0, cold: 0 };
  const clothes = how?.wake == null && isChapter(g) ? wornClothes(g) : null;
  for (let left = min; left > EPS;) {
    const rates = bodyRates(g, at, how), span = Math.min(left, untilChange(g, rates));
    const step = clothes ? wearStep(g, clothes, span) : span;
    applyBody(g, rates, step); turnClock(g, step); left -= step;
    if (rates.fire) out.fire += step;
    if (rates.warm < 0) out.cold += step;
    out.events.push(...morning(g));
  }
  g.vit.energy = Math.min(g.vit.energy, capOf(g));
  return out;
}

/** ทุกเฟรม แทน tick ของ rules.js : dt = วินาทีจริง · at = จุดยืน → เหตุการณ์เช้า ([] = ไม่มี) · เกมเดิมเดินแบบเดิม */
export function stepTime(g, dt, at) {
  if (isChapter(g)) return advance(g, dt * RATE, at).events;
  tick(g, dt);
  return [];
}
/** เวลาเดินหน้า min นาทีเกมเป็นก้อน ณ จุด at (ไม่ใส่ = กำลังเดินทาง ไม่ได้อยู่ใกล้ไฟ) · how ดู bodyRules.js → เหตุการณ์เช้าที่ผ่านไป */
export function passMinutes(g, min, at = null, how) {
  if (!(min > 0)) return [];
  if (isChapter(g)) return advance(g, min, at, how).events;
  g.vit.food = Math.max(0, g.vit.food - VITAL.hunger * min);
  if (g.min + min < lateOf(g)) { g.min += min; return []; }
  g.vit.lateT = 0;
  return passNight(g);
}
/** หลับ min นาทีเกม ณ จุด at : เหมือน passMinutes แต่ความตื่นเพิ่ม (how.wake ต่อนาที ไม่ใส่ = เต็มใน BODY.hours.sleep ชั่วโมง) → { events, fire, cold } ไว้คิดคุณภาพการหลับ */
export const sleepMinutes = (g, min, at, how) => advance(g, min, at, { wake: VITAL.max / (BODY.hours.sleep * 60), ...how });
