// beasts.js — ม้าขี่ วัวจูง เกวียน : สถานะในเซฟ ข้อเสนอปุ่มเมื่ออยู่ใกล้ การกระทำ · ตรรกะล้วน ไม่รู้จัก three และ DOM
// g.beasts = { ox: { where, x, z, yaw, cart: { bag, x, z, yaw } }, horse: { where, x, z, yaw } } · g.ride = null | 'horse' (ขี่) | 'ox' (จูง)
// สัตว์หนึ่งตัวอยู่ได้แผนที่เดียว (where = คีย์แผนที่ 'home' | 'forest' | 'mill' | 'garage' | 'gate') · fresh = เพิ่งข้ามแผนที่มา รอวางข้างจุดเกิด
import { BEAST } from './configAnimals.js';
import { say } from './bag.js';
import { hasHome } from './ch1/mode.js';

const ride = BEAST.ride, F = BEAST.follow;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const fwd = (yaw) => ({ x: Math.sin(yaw), z: Math.cos(yaw) });

export const newBeasts = () => ({ ox: { ...BEAST.start.ox, cart: { bag: {}, ...BEAST.start.cart } }, horse: { ...BEAST.start.horse } });
/**
 * เซฟเก่า (ไม่มีสัตว์) เติมค่าเริ่ม · เซฟที่ข้อมูลเพี้ยนแก้ให้ใช้ได้
 * ม้าประจำทุ่งรอยเท้า : เซฟเก่าที่ยังไม่มีธง hunt ย้ายม้ามาครั้งเดียว (ถ้าไม่ได้กำลังขี่) แล้วตั้งธง · คืน true เมื่อเพิ่งย้าย
 * และติดธง horse.note (รอบอกผู้เล่น · beastsPlay บอกครั้งเดียวแล้วลบธง · อยู่ในเซฟจนกว่าจะได้บอก เพราะ unpack เรียก fillBeasts ก่อนมีแผนที่)
 */
export function fillBeasts(g) {
  const fresh = newBeasts(), b = g.beasts && typeof g.beasts === 'object' ? g.beasts : fresh;
  const legacy = b.horse && typeof b.horse === 'object' && !b.horse.hunt;
  if (g.ride !== 'horse' && g.ride !== 'ox') g.ride = null;
  b.ox = { ...fresh.ox, ...b.ox }; b.ox.cart = { ...fresh.ox.cart, ...b.ox.cart }; b.ox.cart.bag ??= {};
  b.horse = { ...fresh.horse, ...b.horse };
  g.beasts = b;
  if (!legacy) return false;
  b.horse.hunt = true;
  if (g.ride === 'horse') return false;
  Object.assign(b.horse, BEAST.start.horse); delete b.horse.fresh; b.horse.note = true;
  return true;
}

/** วางสัตว์ที่เพิ่งข้ามแผนที่มาให้อยู่ข้างตัวเรา ณ จุดเกิด : ม้า = ใต้ตัวเรา · วัว = ตามหลัง ห่าง follow.gap · เกวียนต่อท้ายวัว */
export function arrive(g, where, hero) {
  const { ox, horse } = g.beasts, f = fwd(hero.yaw);
  let placed = false;
  if (horse.where === where && horse.fresh) { delete horse.fresh; placed = true; if (g.ride === 'horse') Object.assign(horse, { x: hero.at.x, z: hero.at.z, yaw: hero.yaw }); else Object.assign(horse, { x: hero.at.x - f.x * 1.2, z: hero.at.z - f.z * 1.2, yaw: hero.yaw }); }
  if (ox.where === where && ox.fresh) {
    delete ox.fresh; placed = true;
    Object.assign(ox, { x: hero.at.x - f.x * F.gap, z: hero.at.z - f.z * F.gap, yaw: hero.yaw });
    Object.assign(ox.cart, { x: ox.x + f.x * F.tow - f.x * F.beam, z: ox.z + f.z * F.tow - f.z * F.beam, yaw: hero.yaw });
  }
  return placed;
}
/** เซฟที่ g.ride ไม่ตรงกับแผนที่ (เช่นเปิดแผนที่ตรง ๆ ด้วย ?map=) → ดึงสัตว์มาที่แผนที่นี้ */
export function gather(g, where) {
  const key = g.ride === 'horse' ? 'horse' : g.ride === 'ox' ? 'ox' : null;
  if (key && g.beasts[key].where !== where) { g.beasts[key].where = where; g.beasts[key].fresh = true; }
}

/* ---------- จุดขึ้น/ลงม้า ---------- */
const leftOf = (horse, d) => { const s = fwd(horse.yaw + Math.PI / 2); return { x: horse.x + s.x * d, z: horse.z + s.z * d }; };
/** จุดยืนขึ้นม้า : ข้างซ้ายของม้า หันหน้าเข้าหาลำตัวม้า */
export const mountStart = (horse) => ({ ...leftOf(horse, BEAST.mount.side), yaw: horse.yaw - Math.PI / 2 });
/**
 * จุดยืนตอนลงม้า : ซ้ายก่อน ถ้าติดสิ่งกีดขวางลงขวา · collide(p, from) ดันจุดออกจากสิ่งกีดขวาง (ตัวเดียวกับที่ตัวเราใช้เดิน)
 * ทั้งสองข้างติด = ข้างที่ถูกดันน้อยกว่า (จุดที่ดันออกแล้ว) · คืน { x, z, side: 1 ซ้าย | −1 ขวา, clear }
 */
export function dismountPoint(horse, collide, d = BEAST.ride.dismountSide) {
  const M = BEAST.mount, tries = [1, -1].map((side) => {
    const p = leftOf(horse, side * d), q = { ...p };
    collide(q, { x: horse.x, z: horse.z });
    return { x: q.x, z: q.z, side, moved: dist(p, q) };
  });
  const ok = tries.find((t) => t.moved <= M.clearTol);
  const pick = ok ?? tries.reduce((a, b) => (b.moved < a.moved ? b : a));
  return { x: pick.x, z: pick.z, side: pick.side, clear: !!ok };
}

/* ---------- ข้อเสนอปุ่ม ---------- */
const pick = (act, label, d) => ({ kind: 'beast', act, label, anim: null, ms: 0, d });
/** ปุ่มของสัตว์ที่อยู่ใกล้ตัวเรา (เรียงใกล้ → ไกล) · p = ตำแหน่งตัวเรา · ยังไม่มีบ้าน = สัตว์ยังไม่ใช่ของเรา */
export function beastOffers(g, where, p) {
  if (!hasHome(g)) return [];
  const { ox, horse } = g.beasts, L = BEAST.label, R = BEAST.reach, out = [];
  if (g.ride === 'horse') return [pick('dismount', L.dismount, 0)];
  if (horse.where === where && dist(horse, p) <= R.horse) out.push(pick('mount', L.mount, dist(horse, p)));
  if (ox.where === where) {
    const dc = dist(ox.cart, p), dx = dist(ox, p);
    if (dc <= R.cart) out.push(pick('cart', L.cart, dc));
    if (g.ride === 'ox') out.push(pick('release', L.release, dx));
    else if (dx <= R.ox) out.push(pick('lead', L.lead, dx));
  }
  return out.sort((a, b) => a.d - b.d);
}
/** รวมข้อเสนอของสัตว์เข้ากับข้อเสนอเดิม base (offerAt ฯลฯ) · ขี่ม้า = ทำอะไรก็ได้แค่ทางออก ที่เหลือขึ้นข้อความ "ลงม้าก่อน" */
export function chooseOffer(g, where, p, base) {
  const list = beastOffers(g, where, p);
  if (g.ride === 'horse') {
    if (!base) return list[0];
    if (BEAST.rideOk.includes(base.kind) && !base.stop) return { ...base, alt: list[0] };
    return { ...base, anim: null, stop: BEAST.say.dismountFirst, alt: list[0] };
  }
  if (!list.length) return base;
  if (!base) return { ...list[0], alt: list[1] };
  return base.alt ? base : { ...base, alt: list[0] };
}

/* ---------- การกระทำ ---------- */
/** hero = { at: {x,z}, yaw } · คืนเหตุการณ์ให้ main เล่น */
export function beastAct(g, where, hero, act) {
  const { ox, horse } = g.beasts, S = BEAST.say;
  if (act === 'mount') {
    g.ride = 'horse'; hero.at.x = horse.x; hero.at.z = horse.z; hero.yaw = horse.yaw;
    return [{ type: 'mount' }, say(S.mounted)];
  }
  if (act === 'dismount') {
    const side = fwd(horse.yaw + Math.PI / 2);
    g.ride = null; hero.at.x = horse.x + side.x * ride.dismountSide; hero.at.z = horse.z + side.z * ride.dismountSide;
    return [{ type: 'dismount' }, say(S.dismounted)];
  }
  if (act === 'lead') { g.ride = 'ox'; return [{ type: 'lead' }, say(S.led)]; }
  if (act === 'release') { g.ride = null; return [{ type: 'release' }, say(S.released)]; }
  if (act === 'cart') return [{ type: 'cart' }];
  return [];
}
/** ขี่ม้า : ม้าอยู่ใต้ตัวเรา */
export function syncRide(g, where, hero) {
  const h = g.beasts.horse;
  if (g.ride !== 'horse' || h.where !== where) return;
  h.x = hero.at.x; h.z = hero.at.z; h.yaw = hero.yaw;
}
