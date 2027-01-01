// sleepCard.js — การ์ดก่อนนอน งานที่เลือกจากการ์ด และข้อความหลังตื่น · ตรรกะล้วน · ตัวเลขทุกตัวมาจาก forecast ของ sleepRules.js
// แถว = { id, icon?, label, sub, ok, offer } (รูปเดียวกับการ์ดกองไฟ) · offer.spot = ที่ที่จะนอน
import { RULE, VITAL } from '../config.js';
import { has, say } from '../bag.js';
import { EPS, clockOf } from './bodyRules.js';
import { BARS, BODY } from './configBody.js';
import { FUEL } from './configFire.js';
import { CH1_LODGE, LODGE_TEXT } from './configLodge.js';
import { inTime, isFresh } from './freshRules.js';
import { BED, DAY_ONE, SLEEP, SLEEP_ACT, SLEEP_EVENT, SLEEP_PANEL, SLEEP_TEXT as T, WAKE_TEXT as W } from './configSleep.js';
import { canLight, feedNow, feedRows, fireLit, firesOn, lightNow, lightRow, nextDawn, timeOf } from './fireRules.js';
import { lodgeShort, payRoom } from './lodgeRules.js';
import { placedById, takeRow } from './placeRules.js';
import { STREET_SPOT, bedOn, bedSpot, canNap, floorSpot, forecast, isNight, sleepNow, sleepy, spanOf } from './sleepRules.js';

const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), note = (text) => ({ text, note: true }), miss = (text) => ({ text, miss: true });
const roofed = (kind) => kind === BED.lodge || kind === BED.street;

/* ---------- ทำได้ไหม ---------- */
/** เหตุที่นอนตอนนี้ไม่ได้ · ได้ = null · f = ผลคาดการณ์ (ไม่ใส่ = คิดให้) */
export function sleepBlocked(g, spot, nap, f) {
  if (nap) return canNap(g) ? null : T.awake;
  if (!isNight(g)) return T.early(timeOf(SLEEP.from));
  if (spot.kind === BED.lodge && lodgeShort(g)) return LODGE_TEXT.lack(lodgeShort(g));
  if (spanOf(g, spot.kind) < SLEEP.least) return T.nearDawn;
  const { startled, slept } = f ?? forecast(g, spot);
  return startled && slept < SLEEP.least ? T.cold : null;
}

/* ---------- บรรทัดบอกผล ---------- */
function fireLine(g, spot, f) {
  if (spot.kind === BED.lodge) return note(T.room);
  if (spot.kind === BED.street) return note(T.wall);
  if (!f.until) return miss(T.fireNone);
  return f.until < Math.min(f.end, nextDawn(g)) - EPS || f.startled ? miss(T.fireOut(timeOf(f.until))) : note(T.fireOk(timeOf(f.until)));
}
function resultLines(g, spot, f, nap) {
  const time = timeOf(f.end), cap = Math.round(f.cap), food = Math.round(f.food), because = f.limit ? ` ${T.because[f.limit]}` : '';
  const wake = f.startled ? miss(T.startle(time)) : note(spot.kind === BED.street && !nap ? T.called(time) : T.wake(time));
  const light = nap || f.startled ? [] : [note(inTime(g) ? T.fresh : T.late)];
  return [wake, note((nap ? T.capNow : T.cap)(cap) + because), ...light, ...(nap ? [] : [fireLine(g, spot, f)]), f.food < VITAL.hungry ? miss(T.hungry(food)) : note(T.food(food))];
}
const costLine = (g) => (lodgeShort(g) ? miss : note)(LODGE_TEXT.cost(g.coins));

/* ---------- แถว ---------- */
const goOffer = (spot, nap) => ({ kind: SLEEP_ACT.go, i: spot.kind, spot, nap, label: T.night[spot.kind], anim: 'gather', tool: null, ms: SLEEP.goMs, once: true, ...(spot.kind === BED.grass ? { at: { x: spot.x, z: spot.z } } : {}) });
export const openOffer = (spot, label) => ({ kind: SLEEP_ACT.open, i: spot.kind, spot, label, anim: null, ms: 0 });
function nightRow(g, spot, f) {
  const why = sleepBlocked(g, spot, false, f), cost = spot.kind === BED.lodge ? [costLine(g)] : [];
  const sub = why ? [...cost, miss(why)] : [...cost, ...resultLines(g, spot, f, false)];
  return { id: 'night', label: T.night[spot.kind], sub, ok: !why, offer: goOffer(spot, false) };
}
const napRow = (g, spot) => ({ id: 'nap', label: T.nap(SLEEP.nap / 60), sub: resultLines(g, spot, forecast(g, spot, true), true), ok: true, offer: goOffer(spot, true) });
/** ไฟข้างตัวอยู่ไม่ถึงเช้า : เติมหรือจุดก่อน แล้วกลับมาที่การ์ดนี้ */
function tendRow(g, map, spot, f) {
  const piles = firesOn(g, map).filter((p) => gap(p, spot) <= BODY.fireR), lit = piles.find((p) => fireLit(g, p));
  const back = (row, how) => ({ ...row, offer: { ...row.offer, kind: SLEEP_ACT.tend, how, spot } });
  if (!lit) return piles.length && canLight(g, piles[0]) ? [back(lightRow(g, piles[0]), 'light')] : [];
  if (f.until >= nextDawn(g) - EPS) return [];
  const rows = feedRows(g, lit), best = ['dawn', 'full'].map((id) => rows.find((r) => r.id === id)).find((r) => r.ok);
  return best ? [back(best, 'feed')] : has(g, FUEL) ? [] : [{ ...rows[0], offer: undefined }];
}
const streetRow = (street) => ({ id: 'street', label: T.instead, sub: T.insteadSub, ok: true, offer: openOffer(street, T.instead) });

/** แถวทั้งหมดของการ์ดก่อนนอนที่ spot บนแผนที่ map · street = ม้านั่งข้างร้านเจฟบนแผนที่นั้น */
export function sleepRows(g, map, spot, street = STREET_SPOT) {
  const night = isNight(g), f = night ? forecast(g, spot) : null, bed = spot.kind === BED.grass && placedById(g, spot.id);
  return [
    nightRow(g, spot, f),
    ...(canNap(g) && spot.kind !== BED.lodge ? [napRow(g, spot)] : []),
    ...(night && !roofed(spot.kind) ? tendRow(g, map, spot, f) : []),
    ...(spot.kind === BED.lodge && lodgeShort(g) ? [streetRow(street)] : []),
    ...(bed ? [takeRow(bed)] : []),
  ];
}
/** แถวนอนในการ์ดกองไฟ : มีที่นอนหญ้าในวงไออุ่นก็นอนบนนั้น ไม่มีก็นอนพื้นข้างไฟ */
export function fireSleepRows(g, map, p) {
  if (!sleepy(g)) return [];
  const bed = bedOn(g, map), near = bed && gap(bed, p) <= BODY.fireR;
  const spot = near ? bedSpot(bed) : floorSpot(g, p), label = { [BED.grass]: T.byFireBed, [BED.bag]: T.byFireBag }[spot.kind] ?? T.byFire;
  return [{ id: 'sleep', label, sub: T.byFireSub, ok: true, offer: openOffer(spot) }];
}

/* ---------- ผลของงาน ---------- */
/** บอกหลังตื่น */
function wakeText(g, spot, r, nap) {
  const v = g.vit, low = BARS.find((id) => v[id] <= BODY.warn[id]);
  if (r.startled) return W.startled(r.fire > 0);
  const part = r.fire > 0.98 ? 'full' : r.fire > 0 ? 'part' : 'none', how = nap ? W.nap : W[spot.kind][part] ?? W[spot.kind];
  return [how, ...(nap ? [] : [W.cap(Math.round(capNow(g)))]), ...(!nap && !low && isFresh(g) ? [W.fresh] : []), ...(low ? [W.low[low]] : [])].join(' · ');
}
const capNow = (g) => g.vit.energy;   // เพิ่งตื่น : แรงเต็มเพดานพอดี
/** ท่าลงนอนจบ : ตรวจซ้ำ แล้วจ่ายกับหลับในก้อนเดียว */
export function sleepAct(g, { spot, nap }) {
  if (spot.kind === BED.grass && !placedById(g, spot.id)) return [];
  const why = sleepBlocked(g, spot, nap);
  if (why) return [say(why)];
  if (spot.kind === BED.lodge) payRoom(g);
  const r = sleepNow(g, spot, nap);
  return [...r.events, { type: SLEEP_EVENT.slept, kind: spot.kind, nap: !!nap, startled: r.startled, spot: { x: spot.x, z: spot.z }, text: wakeText(g, spot, r, nap) }];
}
export const tendAct = (g, o) => [...(o.how === 'feed' ? feedNow(g, o) : lightNow(g, o.i)), { type: 'panel', panel: SLEEP_PANEL }];

/* ---------- จบวันแรก ---------- */
const JUST = 5, HALF = 0.5;   // JUST = ตื่นมาไม่เกินกี่นาที ถึงนับว่าหลับถึงเช้า
function firstNight(g) {
  const { slept, woke } = g.vit;
  if (woke) return 'faint';
  if (!slept) return 'awake';
  if (slept.startled || clockOf(g) - slept.end > JUST) return 'broken';
  return slept.fire >= HALF && !roofed(slept.kind) ? `${slept.kind}Fire` : slept.kind;
}
/** เช้าวันที่ 2 ครั้งแรก (หลับ อดนอน หรือสลบมาก็ได้) → เหตุการณ์สรุปคืนแรก ครั้งเดียว */
export function dayOne(g) {
  if (g.vit.dayOne || g.dawned < 2 || g.min < RULE.dawn) return [];
  g.vit.dayOne = 1;
  const next = g.vit.lodged ? DAY_ONE.room : DAY_ONE.next(CH1_LODGE.price);
  return g.dawned === 2 ? [{ type: SLEEP_EVENT.dayOne, text: DAY_ONE.text[firstNight(g)], next }] : [];
}
