// bodyRules.js — อุ่นและง่วงของบทที่ 1 : ไฟใกล้ตัว อัตราของแต่ละหลอด ณ ตอนนี้ จุดเวลาที่อัตราเปลี่ยน และเพดานแรง · ตรรกะล้วน
// การเดินเวลาอยู่ใน timeRules.js ที่เดียว ไฟล์นี้บอกแค่ว่าตอนนี้หลอดขยับเร็วแค่ไหน
// how (ไม่ใส่ก็ได้) = { shelter: true อยู่ในที่กำบัง, chill: ตัวคูณความหนาว (ผ้าห่ม < 1), wake: ความตื่นต่อนาทีเกม (ตอนหลับ > 0) }
import { RULE, VITAL } from '../config.js';
import { clothesChill } from './clothesRules.js';
import { BODY, CAMPFIRE } from './configBody.js';
import { STORM } from './configStorm.js';
import { inStorm, stormEdges } from './stormRules.js';
import { woundCap } from './woundRules.js';

export const DAY_MIN = 1440, EPS = 1e-6;
const perMin = (hours) => VITAL.max / (hours * 60);
/** เวลาในเกมนับต่อเนื่องเป็นนาที (หน่วยเดียวกับ until ของ g.placed) */
export const clockOf = (g) => g.day * DAY_MIN + g.min;
export const coldTime = (min) => min >= BODY.coldFrom || min < RULE.dawn;
/** ข้างนอกหนาวอยู่ตอนนี้ : กลางคืน หรือกลางพายุหิมะ */
export const coldNow = (g) => coldTime(g.min) || inStorm(g);

/** ไฟที่ให้ความอุ่น ณ จุด at บนแผนที่ where → นาทีสัมบูรณ์ที่ดวงสุดท้ายจะดับ · 0 = ไม่มีไฟ · at = null (กำลังเดินทาง) = ไม่มีไฟ */
export function warmAt(g, where, at, now = clockOf(g)) {
  if (!at) return 0;
  const near = (p) => p.kind === CAMPFIRE && p.map === where && p.until > now + EPS && Math.hypot(p.x - at.x, p.z - at.z) <= BODY.fireR;
  return g.placed.reduce((last, p) => (near(p) ? Math.max(last, p.until) : last), 0);
}

function warmRate(g, fire, how) {
  if (fire) return perMin(BODY.hours.fire);
  if (how.shelter) return perMin(BODY.hours.shelter);
  return coldNow(g) ? -perMin(inStorm(g) ? Math.min(STORM.hours, BODY.hours.cold) : BODY.hours.cold) * (how.chill ?? 1) * clothesChill(g) : perMin(BODY.hours.day);
}
function wakeRate(g) {
  const { low, awake, last } = BODY.wake;
  return g.vit.wake > low ? -(VITAL.max - low) / (awake * 60) : -low / (last * 60);
}
/** หลอดขยับเท่าไรต่อนาทีเกม ณ ตอนนี้ → { food, warm, wake, fire: ไฟดับเมื่อไร | 0 } */
export function bodyRates(g, at, how = {}) {
  const fire = warmAt(g, g.where, at);
  return { food: -VITAL.hunger, warm: warmRate(g, fire, how), wake: how.wake ?? wakeRate(g), fire };
}
/** อีกกี่นาทีอัตราจะเปลี่ยน : เช้า ค่ำ เที่ยงคืน พายุเข้าและซา ไฟดับ หรือความตื่นตกถึงช่วงฝืน */
export function untilChange(g, rates) {
  const { low } = BODY.wake, left = [RULE.dawn, BODY.coldFrom, DAY_MIN].map((m) => m - g.min).concat(stormEdges(g));
  if (rates.fire) left.push(rates.fire - clockOf(g));
  if (rates.wake < 0) left.push((g.vit.wake - low) / -rates.wake);
  return Math.min(...left.filter((m) => m > EPS));
}

/** เพดานแรงจากหลอดหนึ่ง : ไม่กระโดด */
const capFrom = (value) => BODY.cap.least + (VITAL.max - BODY.cap.least) * Math.min(1, Math.max(0, value) / BODY.cap.from);
/** เพดานแรง = ต่ำสุดจากอิ่ม อุ่น ง่วง การหลับ และแผล ไม่หักซ้อน */
export const bodyCap = (g) => { const v = g.vit; return Math.min(v.restCap, woundCap(g), capFrom(v.food), capFrom(v.warm), capFrom(v.wake)); };
