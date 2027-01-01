// lootRules.js — ของที่ได้จากการเก็บ คุ้ย ตัด ชำแหละ ลงไปกองบนพื้นก่อน แล้วผู้เล่นเลือกเก็บหรือใช้เอง ที่เหลืออยู่ตรงนั้นต่อ · ตรรกะล้วน
// กอง = g.drops ช่องเดียวกับของที่หล่นตอนเป็นลม : { where, x, z, day, bag: { รหัส: n }, keep: true (ไม่หายตามวัน), name? }
// รหัสในกอง : ชื่อของ · match = ไม้ขีด · wear:<เสื้อผ้า> · tool:<ของติดตัว>
import { strapsWorn } from './mendRules.js';
import { add, gain, has, say } from '../bag.js';
import { FOOD, ITEM, VITAL, WEIGHT } from '../config.js';
import { CLOTHES } from '../configClothes.js';
import { COOKED } from '../configCooking.js';
import { LOOT_EVENT, LOOT_TEXT as T, PILE, TOOL_KEY, WEAR_KEY } from '../play/configPack.js';
import { MEND_TEXT } from './configMend.js';
import { isOutside, roomFor } from '../play/packRules.js';
import { eat } from '../vitals.js';
import { findClothes, flipGear } from './clothesRules.js';
import { BUSH_KIND } from './configBush.js';
import { BUTCHER_ACT } from './configButcher.js';
import { SLEEPBAG_TEXT } from './configHang.js';
import { JUNK_KIND } from './configJunk.js';
import { MOW_KIND } from './configMow.js';
import { PLACE_ACT } from './configPlace.js';
import { POLE_KIND } from './configPole.js';
import { MATCH } from './configShop.js';
import { STONE_KIND } from './configStone.js';
import { TINDER_KIND } from './configTinder.js';
import { RESIN_KIND } from './configTorch.js';

/** งานที่ของที่ได้ลงพื้นก่อน · หินที่ปาไปแล้วกับหอกของเราเองหยิบคืนเข้าตัวตามเดิม */
const LAYS = Object.freeze([JUNK_KIND, STONE_KIND, TINDER_KIND, BUSH_KIND, POLE_KIND, RESIN_KIND, MOW_KIND, BUTCHER_ACT.field, PLACE_ACT.take, 'find', 'carcass']);
/** ทำต่อเนื่องหลายครั้ง : กองไว้เฉย ๆ ไม่เปิดตารางทุกครั้ง */
const QUIET = Object.freeze([MOW_KIND]);
export const laysDown = (kind) => LAYS.includes(kind);

const isWear = (key) => key.startsWith(WEAR_KEY), isTool = (key) => key.startsWith(TOOL_KEY), tail = (key) => key.slice(key.indexOf(':') + 1);
export const lootName = (key) => ITEM[key] ?? (key === MATCH ? 'ไม้ขีด' : isWear(key) ? CLOTHES[tail(key)]?.name : SLEEPBAG_TEXT.item) ?? key;
export const lootKg = (key, n) => Math.round((WEIGHT[key] ?? 0) * n * 10) / 10;
/** มีชิ้นนี้กองอยู่ที่ไหนสักแห่ง (เสื้อผ้าและของติดตัวมีชิ้นเดียวในเกม) */
export const isLying = (g, key) => g.drops.some((d) => d.bag[key] > 0);

/** วางของลงพื้นที่ spot = { where, x, z } : รวมกับกองใกล้ ๆ ที่ค้างอยู่ → กอง */
export function layDown(g, spot, bag, { name, near = PILE.join } = {}) {
  let d = g.drops.find((x) => x.keep && x.where === spot.where && Math.hypot(x.x - spot.x, x.z - spot.z) <= near);
  if (!d) { d = { where: spot.where, x: spot.x, z: spot.z, day: g.day, bag: {}, keep: true }; g.drops.push(d); }
  for (const [key, n] of Object.entries(bag)) if (n > 0) d.bag[key] = (d.bag[key] ?? 0) + n;
  if (name) d.name = name;
  return d;
}
/** จุดวาง : ระหว่างตัวเรากับของที่ทำ */
export function spotOf(where, from, at) {
  const far = at ? Math.hypot(at.x - from.x, at.z - from.z) : 0, k = far ? Math.min(PILE.ahead, far) / far : 0;
  return { where, x: from.x + ((at?.x ?? 0) - from.x) * k, z: from.z + ((at?.z ?? 0) - from.z) * k };
}
/** ผลของงาน o : ของที่เพิ่งเข้ากระเป๋าย้ายลงพื้นแทน → เหตุการณ์ชุดใหม่ */
export function spill(g, o, events, spot) {
  const bag = {}, rest = [], got = (e) => e.type === 'gain' && e.n > 0 && e.id in ITEM;
  for (const e of events) { if (got(e)) { add(g, e.id, -e.n); bag[e.id] = (bag[e.id] ?? 0) + e.n; } else rest.push(e); }
  if (!Object.keys(bag).length) return events;
  const quiet = QUIET.includes(o.kind), drop = layDown(g, spot, bag, { name: T.found[o.kind], near: quiet ? PILE.quiet : PILE.join });
  return [...rest, { type: LOOT_EVENT, drop, quiet }];
}

/** ของชิ้นสุดท้ายออกไป = กองหาย */
function lift(g, d, key, n) {
  d.bag[key] -= n; if (!(d.bag[key] > 0)) delete d.bag[key];
  if (!Object.keys(d.bag).length) g.drops = g.drops.filter((x) => x !== d);
}
function takeOnce(g, d, key) {
  const id = tail(key); let text = null;
  if (isWear(key)) text = findClothes(g, id); else { g.tools[id] = 1; text = SLEEPBAG_TEXT.found; }
  lift(g, d, key, d.bag[key]);
  return { n: 1, events: [{ type: 'took', sound: 'gain' }, ...(text ? [say(text)] : [])] };
}
/** เก็บ key จากกอง d ไม่เกิน n ชิ้น → { n: เก็บได้จริง, why?: เหตุที่เก็บไม่ครบ, events } */
export function takeLoot(g, d, key, n = d.bag[key] ?? 0) {
  const want = Math.min(n, d.bag[key] ?? 0); if (!(want > 0)) return { n: 0, events: [] };
  if (isWear(key) || isTool(key)) return takeOnce(g, d, key);
  if (isOutside(key) && strapsWorn(g)) return { n: 0, why: MEND_TEXT.blocked, events: [] };
  const k = roomFor(g, key, want), why = k === want ? null : isOutside(key) ? T.strapsFull : k ? T.some(k) : T.full;
  if (!k) return { n: 0, why, events: [] };
  if (key === MATCH) g.lights += k; else add(g, key, k);
  lift(g, d, key, k);
  return { n: k, why, events: [gain(key, k)] };
}
/** เก็บทุกอย่างที่ใส่ลง */
export function takeAll(g, d) {
  const events = []; let n = 0, why = null;
  for (const key of Object.keys(d.bag)) { const r = takeLoot(g, d, key); n += r.n; why = r.why ?? why; events.push(...r.events); }
  return { n, why: why && n ? T.some(n) : why, events };
}
/** วางของของเราลงกอง d */
export function putBack(g, d, id, n) {
  const have = id === MATCH ? g.lights : has(g, id), k = Math.min(n, have); if (!(k > 0)) return { n: 0, events: [] };
  if (id === MATCH) g.lights -= k; else add(g, id, -k);
  d.bag[id] = (d.bag[id] ?? 0) + k; d.keep = true;
  return { n: k, events: [gain(id, -k)] };
}
/** ใช้ได้ทันทีจากกอง → { label, ok, why? } | null = ใช้ตรง ๆ ไม่ได้ (เป็นวัตถุดิบ) */
export function useOf(g, key) {
  if (isWear(key)) return { label: T.wear, ok: true };
  if (!(key in FOOD)) return null;
  const ok = g.vit.food < VITAL.max || !!COOKED[key]?.meal;
  return { label: T.eat, ok, why: ok ? null : T.filled };
}
export function useLoot(g, d, key) {
  const use = useOf(g, key); if (!use?.ok || !(d.bag[key] > 0)) return { n: 0, why: use?.why, events: [] };
  if (isWear(key)) {
    const id = tail(key), r = takeOnce(g, d, key);
    if (g.gearOff?.[id]) flipGear(g, id);
    return { ...r, events: r.events.slice(0, 1) };
  }
  add(g, key, 1); lift(g, d, key, 1);
  return { n: 1, events: eat(g, key) };
}
