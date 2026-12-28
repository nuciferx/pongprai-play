// fireRules.js — กติกากองไฟที่ก่อเอง : จุดด้วยไม้ขีด เติมไม้ ดับตามเวลาสัมบูรณ์ · ตรรกะล้วน
// p = ชิ้นใน g.placed ที่ kind เป็น CAMPFIRE · p.until = นาทีสัมบูรณ์ (clockOf) ที่ไฟดับ : ไม่มีช่องนี้ = ยังไม่เคยจุด · ผ่านมาแล้ว = ดับ กองยังอยู่
import { add, gain, has, say } from '../bag.js';
import { ITEM, RULE } from '../config.js';
import { DAY_MIN, EPS, clockOf } from './bodyRules.js';
import { CAMPFIRE } from './configBody.js';
import { FIRE, FIRE_ACT, FIRE_EVENT, FIRE_TEXT as T, FUEL } from './configFire.js';
import { MATCH } from './configShop.js';
import { placedById } from './placeRules.js';

export const isFire = (p) => p?.kind === CAMPFIRE;
export const fireLit = (g, p) => isFire(p) && p.until > clockOf(g) + EPS;
/** เหลือกี่นาที · ดับ = 0 */
export const fireLeft = (g, p) => (fireLit(g, p) ? p.until - clockOf(g) : 0);
export const firesOn = (g, map) => g.placed.filter((p) => isFire(p) && p.map === map);
/** กองที่ติดอยู่ใกล้ at ที่สุดบนแผนที่ map ในระยะ near · ไม่มี = null (ย่างอาหาร นอนข้างไฟ) */
export function fireAt(g, map, at, near = FIRE.near) {
  const far = (p) => Math.hypot(p.x - at.x, p.z - at.z);
  return firesOn(g, map).filter((p) => fireLit(g, p) && far(p) <= near).sort((a, b) => far(a) - far(b))[0] ?? null;
}
const HOURS = 'เที่ยงคืน ตีหนึ่ง ตีสอง ตีสาม ตีสี่ ตีห้า หกโมงเช้า เจ็ดโมงเช้า แปดโมงเช้า เก้าโมงเช้า สิบโมง สิบเอ็ดโมง เที่ยง บ่ายโมง บ่ายสองโมง บ่ายสามโมง สี่โมงเย็น ห้าโมงเย็น หกโมงเย็น หนึ่งทุ่ม สองทุ่ม สามทุ่ม สี่ทุ่ม ห้าทุ่ม'.split(' ');
/** นาทีสัมบูรณ์ → คำพูด เช่น "ตีสี่ครึ่ง" (ปัดทีละครึ่งชั่วโมง) : บนจอไม่มีนาฬิกา จึงไม่บอกเป็นตัวเลข */
export function timeOf(abs) { const half = Math.round((abs + EPS) / 30) % (DAY_MIN / 30); return HOURS[Math.floor(half / 2)] + (half % 2 ? 'ครึ่ง' : ''); }
/** เช้าถัดไปเป็นนาทีสัมบูรณ์ */
export const nextDawn = (g) => (g.day + (g.min < RULE.dawn ? 0 : 1)) * DAY_MIN + RULE.dawn;

/* ---------- จุดไฟ ---------- */
/** ไม้ที่ต้องใส่ก่อนจุด : กองใหม่มีเชื้อมาแล้ว */
export const relightWood = (p) => (p.until === undefined ? 0 : 1);
export const canLight = (g, p) => g.lights >= 1 && has(g, FUEL) >= relightWood(p);
export const litUntil = (g, p) => clockOf(g) + (relightWood(p) ? FIRE.log : FIRE.start);
export const lightOffer = (p) => ({ kind: FIRE_ACT.light, i: p.id, at: { x: p.x, z: p.z }, label: T.light, anim: 'gather', tool: null, ms: FIRE.lightMs, once: true });
export function lightNow(g, id) {
  const p = placedById(g, id);
  if (!isFire(p) || fireLit(g, p)) return [];
  if (g.lights < 1) return [say(T.noMatch)];
  const wood = relightWood(p);
  if (has(g, FUEL) < wood) return [say(T.needWood)];
  const until = litUntil(g, p);
  g.lights -= 1; if (wood) add(g, FUEL, -wood);
  p.until = until;
  return [...(wood ? [gain(FUEL, -wood)] : []), { type: FIRE_EVENT.lit, id, sound: 'find' }, say(T.lit(timeOf(until), g.lights))];
}

/* ---------- เติมไม้ ---------- */
/** เติม n ท่อนแล้วไฟอยู่ถึงเมื่อไร */
export const fedUntil = (g, p, n) => Math.min(clockOf(g) + FIRE.max, p.until + n * FIRE.log);
const roomFor = (g, p) => Math.max(0, Math.floor((clockOf(g) + FIRE.max - p.until + EPS) / FIRE.log));
/** ท่อนที่ต้องเติมให้ถึงเช้า · 0 = ถึงแล้ว · null = ไกลเกินเพดาน */
export function logsToDawn(g, p) {
  const dawn = nextDawn(g);
  if (p.until >= dawn - EPS) return 0;
  return dawn > clockOf(g) + FIRE.max + EPS ? null : Math.ceil((dawn - p.until - EPS) / FIRE.log);
}
const feedOffer = (p, n) => ({ kind: FIRE_ACT.feed, i: p.id, n, at: { x: p.x, z: p.z }, label: T.feed, anim: 'gather', tool: null, ms: FIRE.feedMs, once: true });
function feedRow(g, p, id, label, n, why) {
  if (why) return { id, icon: FUEL, label, sub: why, ok: false };
  const have = has(g, FUEL), sub = [{ text: `${ITEM[FUEL]} ${have}/${n}`, miss: have < n }, { text: T.will(timeOf(fedUntil(g, p, n))), note: true }];
  return { id, icon: FUEL, label, sub, ok: have >= n, offer: feedOffer(p, n) };
}
/** แถวเติมไฟ : หนึ่งท่อน ถึงเช้า เต็มที่ */
export function feedRows(g, p) {
  const room = roomFor(g, p), dawn = logsToDawn(g, p), most = Math.max(1, Math.min(room, has(g, FUEL)));
  const whyDawn = dawn === 0 ? T.reaches : dawn === null ? T.early(FIRE.max / 60) : null, full = room ? null : T.topped;
  return [feedRow(g, p, 'one', T.one, 1, full), feedRow(g, p, 'dawn', T.dawn, dawn, whyDawn), feedRow(g, p, 'full', T.full, most, full)];
}
export function lightRow(g, p) {
  const wood = relightWood(p);
  const sub = [{ text: `${T.match} ${g.lights}/1${g.lights ? '' : ` · ${T.where}`}`, miss: !g.lights }, ...(wood ? [{ text: `${ITEM[FUEL]} ${has(g, FUEL)}/${wood}`, miss: has(g, FUEL) < wood }] : []), { text: T.will(timeOf(litUntil(g, p))), note: true }];
  return { id: 'light', icon: MATCH, label: T.light, sub, ok: canLight(g, p), offer: lightOffer(p) };
}
/** ท่าเติมจบ : ไฟดับไปก่อนหรือไม้ไม่พอ = ไม่หักอะไร */
export function feedNow(g, { i, n }) {
  const p = placedById(g, i);
  if (!isFire(p)) return [];
  if (!fireLit(g, p)) return [say(T.out)];
  if (!(n >= 1) || has(g, FUEL) < n) return [];
  p.until = fedUntil(g, p, n); add(g, FUEL, -n);
  return [gain(FUEL, -n), { type: FIRE_EVENT.fed, id: i }, say(T.fed(timeOf(p.until)))];
}

/** ปุ่มที่กองไฟ */
export function fireOffer(g, id) {
  const p = placedById(g, id);
  if (!isFire(p)) return null;
  const open = { kind: FIRE_ACT.open, i: id, at: { x: p.x, z: p.z }, anim: null, ms: 0 };
  if (fireLit(g, p)) return { ...open, label: T.feed, hint: T.until(timeOf(p.until)) };
  if (!canLight(g, p)) return { ...open, label: T.open, hint: g.lights ? T.needWood : T.noMatch };
  return { ...lightOffer(p), hint: `${T.left(g.lights)} · ${T.will(timeOf(litUntil(g, p)))}`, alt: { ...open, label: T.open } };
}
