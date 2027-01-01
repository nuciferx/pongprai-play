// sleepRules.js — กติกาการนอน : นอนได้เมื่อไร หลับนานเท่าไร สะดุ้งตื่นเพราะหนาว และผลของคืนนั้น · ตรรกะล้วน
// spot = ที่ที่จะนอน { kind: แบบใน BED, x, z, id? (ที่นอนหญ้าใน g.placed) } · nap = งีบกลางวัน
// g.vit.slept = { kind, end: นาทีสัมบูรณ์ที่ตื่น, fire: 0..1 ส่วนของคืนที่มีไฟ, startled } การนอนยาวครั้งล่าสุด · g.vit.lodged = เคยพักที่เรือนแล้ว
// ผลที่บอกก่อนกด (forecast) มาจาก sleepNow ตัวเดียวกันบนสำเนาของ g
import { RULE, VITAL } from '../config.js';
import { at as town } from '../marketPlan.js';
import { capOf } from '../vitals.js';
import { EPS, bodyRates, clockOf, untilChange, warmAt } from './bodyRules.js';
import { BARS, BODY } from './configBody.js';
import { SLEEPBAG } from './configHang.js';
import { BED, GRASS_BED, SLEEP, STREET } from './configSleep.js';
import { inTime, wakeFresh } from './freshRules.js';
import { hasTool } from './mode.js';
import { nextDawn } from './fireRules.js';
import { sleepMinutes } from './timeRules.js';
import { healNight, woundCap } from './woundRules.js';

const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const STREET_SPOT = Object.freeze({ kind: BED.street, ...town(STREET.X, STREET.Z) });
export const bedOn = (g, map) => g.placed.find((p) => p.kind === GRASS_BED && p.map === map) ?? null;
export const bedSpot = (p) => ({ kind: BED.grass, id: p.id, x: p.x, z: p.z });
/** นอนบนพื้นที่จุด p : มีถุงนอนก็กางนอนในถุง */
export const floorSpot = (g, { x, z }) => ({ kind: hasTool(g, SLEEPBAG) ? BED.bag : BED.ground, x, z });
/** ที่นอนนอกเมืองใกล้จุด at : ที่นอนหญ้าในระยะ r ก่อน ไม่มี = พื้นตรงนั้น */
export function spotNear(g, map, at, r = SLEEP.near) {
  const bed = bedOn(g, map);
  return bed && gap(bed, at) <= r ? bedSpot(bed) : floorSpot(g, at);
}

/* ---------- เมื่อไร นานเท่าไร ---------- */
export const isNight = (g) => g.min >= SLEEP.from || g.min < RULE.dawn;
export const canNap = (g) => !isNight(g) && g.vit.wake <= SLEEP.napBelow;
/** นอนหรืองีบได้ตอนนี้ไหม (ไม่คิดเรื่องหนาวและเงิน) */
export const sleepy = (g) => isNight(g) || canNap(g);
/** ถึงเช้า หรือจนเต็มอิ่มเมื่อเข้านอนดึก · ข้างถนนถูกปลุกตอนเช้าเสมอ */
export function spanOf(g, kind, nap) {
  if (nap) return SLEEP.nap;
  const dawn = nextDawn(g) - clockOf(g), need = (VITAL.max - g.vit.wake) / VITAL.max * BODY.hours.sleep * 60;
  return kind === BED.street ? dawn : Math.max(dawn, need);
}

/* ---------- หลับ ---------- */
/** เพดานแรงของวันถัดไป : แบบที่นอน + ส่วนของคืนที่มีไฟ + extra (ที่กำบังและผ้าห่ม · ยังไม่มีในรอบนี้) */
export const qualityOf = (kind, fire, extra = 0) => Math.min(VITAL.max, SLEEP.cap[kind] + SLEEP.fire[kind] * fire + extra);
const howOf = (kind) => (kind === BED.lodge ? { shelter: true } : { chill: SLEEP.chill[kind] });
/** เดินเวลาจนครบ min หรือหนาวจนสะดุ้งตื่น → { events, slept, night: นาทีก่อนเช้า, fire: นาทีก่อนเช้าที่มีไฟ, startled } */
function doze(g, spot, min) {
  const how = howOf(spot.kind), dawn = nextDawn(g), out = { events: [], slept: 0, night: 0, fire: 0, startled: false };
  for (let left = min; left > EPS && !out.startled;) {
    const rates = bodyRates(g, spot, how), dark = clockOf(g) < dawn - EPS;
    const chilled = rates.warm < 0 ? Math.max(0, (g.vit.warm - SLEEP.startle) / -rates.warm) : Infinity, whole = Math.min(left, untilChange(g, rates));
    out.startled = chilled < whole;
    const step = Math.min(whole, chilled), r = sleepMinutes(g, step, spot, how);
    out.events.push(...r.events); out.slept += step; left -= step;
    if (dark) { out.night += step; out.fire += r.fire; }
  }
  return out;
}
/** ตื่นแล้ว : หลอดที่ต่ำอยู่เริ่มนับเวลาเตือนใหม่ จึงไม่ล้มทันทีที่ลืมตา */
function rouse(g, startled) {
  const v = g.vit, warned = v.warned ??= {}, now = clockOf(g);
  for (const id of BARS) if (v[id] <= BODY.warn[id]) warned[id] = now;
  if (startled) warned.warm = now;
}
/** หลับที่ spot แล้วเกิดผลทั้งหมดในก้อนเดียว · งีบไม่เปลี่ยนเพดานแรงจากเมื่อคืน */
export function sleepNow(g, spot, nap = false) {
  const v = g.vit, early = inTime(g), r = doze(g, spot, spanOf(g, spot.kind, nap)), fire = r.night > 0 ? r.fire / r.night : 0;
  if (!nap) { v.restCap = qualityOf(spot.kind, fire); v.slept = { kind: spot.kind, end: clockOf(g), fire, startled: r.startled }; wakeFresh(g, { kind: spot.kind, fire, early, startled: r.startled }); }
  if (spot.kind === BED.lodge) { v.warm = VITAL.max; v.lodged = 1; }
  if (!nap) healNight(g);
  v.energy = capOf(g);
  rouse(g, r.startled);
  return { ...r, fire };
}

/** หลอดที่กดเพดานแรงให้ต่ำกว่าคุณภาพการหลับ · ไม่มี = null */
function limitOf(g) {
  const v = g.vit;
  return capOf(g) < Math.min(v.restCap, woundCap(g)) - 0.5 ? BARS.reduce((a, b) => (v[b] < v[a] ? b : a)) : null;
}
/** ผลถ้านอนตอนนี้ (ไม่แตะ g) → { end, cap, limit, food, warm, wake, slept, startled, fire, until: ไฟข้างตัวดับเมื่อไร | 0 } */
export function forecast(g, spot, nap = false) {
  const c = structuredClone(g), r = sleepNow(c, spot, nap), { food, warm, wake } = c.vit;
  return { end: clockOf(c), cap: capOf(c), limit: limitOf(c), food, warm, wake, slept: r.slept, startled: r.startled, fire: r.fire, until: warmAt(g, g.where, spot) };
}
