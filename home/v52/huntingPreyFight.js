// huntingPreyFight.js — ผลของการต่อสู้ระหว่างสัตว์ : งับเหยื่อ → ล้มเป็นซาก (v.drops · by wolf|boar · spear:false) · กินซาก (เล็ก 12 วิ หาย · ใหญ่ 25 วิ เหลือ meat 1 + ของเดิม) · หมูป่าขู่-พุ่งขวิดหมาป่า
// ตรรกะล้วน ไม่สุ่ม ไม่รู้จักภาพ · ไม่ import สมอง (w.take = takeAnimal ส่งมาจาก huntingWorld.js) · เหตุการณ์สัตว์กับสัตว์ไม่ทำให้คนเจ็บ ไม่มี hurt ไม่ตั้ง R.hunted
// ในหน่วยความจำ (w.hx) : cool[id] = tick ที่ล่าได้อีก · hp[id] = hp เหยื่อ (ชนิดที่ไม่มี hp จริง) · eat[dropId] = { left } · howled = ตัวที่หอนเรียกคนแล้ว · a.foe = หมาป่าที่หมูป่ากำลังสู้ · a.meal = ซากที่หมาป่ากำลังกิน
// ที่เซฟ : v.hunt = { day, kills, lost } · a.fed (หมาป่า) · a.hp (หมูป่า หมาป่า) · drop.by
import { DROPS_MAX, PRED, PSTATE as PS } from './configPredators.js';
import { HSTATE as HS, HUNT7 as H, PREY } from './configHunt7.js';
import { BSTATE as BS } from './configRoam.js';
import { dropById } from './huntingDrops.js';
import { attack, beginWarn, fleeNow, resumeNow, tk } from './huntingThreat.js';
import { dayOf } from './ch1/mode.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const HUNTING = new Set(Object.values(HS));
export const isNatural = (d) => !!d.by;

export const hxOf = (w) => (w.hx ??= { sess: [], cool: {}, hp: new Map(), eat: new Map(), howled: new Set(), seq: 0, stuck: {}, call: [] });
export const animalOf = (w, id) => w.v.animals[id];
export const wolvesOf = (w) => w.specs.filter((sp) => sp.def.threat === 'wolf').map((sp) => w.v.animals[sp.id]).filter(Boolean);
export const alive = (a) => !!a && a.state !== BS.taken;

/* ---------- ซาก ---------- */
/** วางซากใหม่ได้ไหม : ที่ว่างหรือมีซากจากสัตว์ให้ทับ (ไม่ดันซาก/หอกของผู้เล่นทิ้ง) */
export const canPlace = (v) => v.drops.length < DROPS_MAX || v.drops.some(isNatural);
function placeNatural(hx, v, d) {
  if (v.drops.length >= DROPS_MAX) { const [gone] = v.drops.splice(v.drops.findIndex(isNatural), 1); hx.eat.delete(gone.id); }
  v.drops.push(d);
}
/** เหยื่อ prey ล้มเพราะ by (สัตว์ผู้ล่า) : ซากที่ตัวเหยื่อ · คืนซากหรือ null (ไม่มีที่วางซาก = ไม่ล้ม) */
export function killPrey(w, hx, by, prey, ev) {
  const { v, g } = w;
  if (!canPlace(v)) return null;
  const sp = w.byId.get(prey.id), id = `${dayOf(g)}:${++v.seq}`;
  const d = { id, day: dayOf(g), x: prey.x, z: prey.z, animalId: prey.id, kind: prey.kind, yaw: prey.yaw, items: { ...sp.def.items }, spear: false, by: by.kind };
  placeNatural(hx, v, d);
  w.take(prey, dayOf(g)); w.fresh.add(id); hx.hp.delete(prey.id);
  ev.push({ type: 'kill', by: by.id, id: prey.id, kind: prey.kind, x: prey.x, z: prey.z });
  return d;
}
/** ซากสัตว์ที่ล้มแล้วอยู่ที่ไหน (กำลังกิน) */
export const carcassOf = (w, id) => (id ? dropById(w.v, id) : null);

/* ---------- งับ ---------- */
/** hp เหลือของเหยื่อ (ชนิดที่ไม่มี hp จริงจดในหน่วยความจำ) */
const hpOf = (hx, prey) => prey.hp ?? hx.hp.get(prey.id) ?? PREY[prey.kind].hp;
const setHp = (hx, prey, hp) => { if (prey.hp !== undefined) prey.hp = hp; else hx.hp.set(prey.id, hp); };
/** หมาป่า att งับเหยื่อ prey หนึ่งครั้ง · → true = เหยื่อล้ม (ได้ซาก) · false = ยังอยู่ (หรือไม่มีที่วางซาก) */
export function bite(w, hx, att, prey, ev) {
  const P = PREY[prey.kind], hp = hpOf(hx, prey) - P.dmg;
  ev.push({ type: 'maul', by: att.id, id: prey.id, kind: prey.kind, x: prey.x, z: prey.z });
  att.cd = w.openT + tk(P.gap);
  Object.assign(att, { state: HS.maul, t: 0, speed: 0, path: [] });
  if (hp > 1e-9) { setHp(hx, prey, hp); if (P.slow) prey.slow = P.slow; return false; }
  return !!killPrey(w, hx, att, prey, ev);
}

/* ---------- กินซาก ---------- */
const keepOf = (items) => ({ ...items, meat: Math.min(items.meat ?? 0, H.eat.keep.meat) });
/** กินจนหมด : หมาป่าที่กินอิ่ม · ซากเล็กหายไป (eaten) · ซากใหญ่เหลือ meat เท่า keep + ของอื่นเดิม */
function finishMeal(w, T, hx, d, eaters, ev) {
  for (const a of eaters) { a.fed = true; a.meal = null; }
  hx.eat.delete(d.id);
  if (PREY[d.kind]?.big) d.items = keepOf(d.items);
  else { w.v.drops.splice(w.v.drops.indexOf(d), 1); ev.push({ type: 'eaten', id: d.id }); }
  for (const a of eaters) resumeNow(a, w.byId.get(a.id), T, ev);
}
/** กินทีละ tick : มีหมาป่ากินอยู่ ≥1 ตัว นับถอยหลัง · ซากหาย (คนเก็บ/ถูกทับ) = เลิกกิน */
export function mealTick(w, T, hx, ev) {
  for (const [id, m] of hx.eat) {
    const d = dropById(w.v, id), eaters = wolvesOf(w).filter((a) => a.meal === id && a.state === HS.eat);
    if (!d) { hx.eat.delete(id); continue; }
    if (!eaters.length) continue;
    if (--m.left <= 0) finishMeal(w, T, hx, d, eaters, ev);
  }
}
/** ตั้งซากให้หมาป่ากิน : ครั้งแรกตั้งเวลาตามชนิด (ชนิดใหญ่ 25 วิ) */
export function startMeal(w, hx, a, d) {
  a.meal = d.id;
  if (!hx.eat.has(d.id)) hx.eat.set(d.id, { left: tk(PREY[d.kind]?.big ? H.eat.big : H.eat.small) });
}

/* ---------- หมูป่าสู้กลับ ---------- */
const B = H.boar, PF = { ...PRED.boar, warn: B.warn, recover: B.recover, maxLen: B.maxLen, reach: B.reach, speed: B.speed, warnOut: PRED.boar.warnOut };
const wolfNear = (w, a, r) => wolvesOf(w).filter((o) => alive(o) && HUNTING.has(o.state) && dist(o, a) <= r).sort((p, q) => dist(p, a) - dist(q, a) || (p.id < q.id ? -1 : 1));
/** หมาป่าโดนขวิด : เสีย hp B.loss · หมดแล้วตาย (ได้ซาก by boar) ถ้ายังไม่เกินโควตาต่อวัน ไม่งั้นรอดที่ hp ต่ำสุด · ที่เหลือหนีกลับถิ่น */
function gore(w, hx, T, boar, wolf, ev) {
  const sp = w.byId.get(wolf.id), at = { x: wolf.x, z: wolf.z };
  wolf.hp = (wolf.hp ?? sp.def.hp) - B.loss;
  if (wolf.hp <= 1e-9 && w.v.hunt.lost >= H.wolfDeaths) wolf.hp = H.wolfMin;
  if (wolf.hp > 1e-9) {
    ev.push({ type: 'wound', id: wolf.id, kind: 'wolf', x: at.x, z: at.z, weapon: 'tusk', how: 'boar', by: boar.id });
    wolf.back = tk(B.woundBack);
    for (const s of hx.sess) s.ids = s.ids.filter((id) => id !== wolf.id);   // ตัวที่โดนออกจากเซสชัน ตัวอื่นสู้ต่อ (ไม่ส่งเหตุการณ์ flee ที่ทำให้ทั้งฝูงหนี)
    return fleeNow(wolf, sp, { ...T, hero: { x: boar.x, z: boar.z } }, []);
  }
  w.v.hunt.lost++;
  killPrey(w, hx, boar, wolf, ev);
}
/** เริ่มสู้ : หมาป่า wolf เข้าใกล้ ≤ B.foe */
function startFoe(a, wolf, T) {
  a.foe = wolf.id; a.rounds = 0;
  beginWarn(a, T, []);
}
const foeEnd = {
  abort(a, spec, T) { if (dist(a, T.hero) <= PRED.boar.warnOut) return false; stopFoe(a, spec, T); return true; },
  recovered(a, spec, T) { nextFoe(a, spec, T); },
  stunned(a, spec, T) { nextFoe(a, spec, T); },
};
function stopFoe(a, spec, T) { a.foe = null; resumeNow(a, spec, T); }
function nextFoe(a, spec, T) {
  const next = wolfNear(T.w, a, PRED.boar.warnOut)[0];
  if (!next || dist(T.human, a) <= PRED.boar.see) return stopFoe(a, spec, T);
  a.foe = next.id; beginWarn(a, T, []);
}
/** หมูป่า a สู้หมาป่า 1 tick (เรียกจาก huntingPrey.js ทุก tick ต่อหมูป่า) */
export function foeTick(w, T, hx, a, spec, ev) {
  const calm = a.state === BS.feed || a.state === BS.suspect || a.state === BS.watch || a.state === BS.back || a.state === BS.rest;
  if (!a.foe) {
    const wolf = calm && dist(T.hero, a) > PRED.boar.see ? wolfNear(w, a, B.foe)[0] : null;
    if (wolf && T.sinceOpen >= tk(PRED.grace)) startFoe(a, wolf, T);
    return;
  }
  const wolf = animalOf(w, a.foe);
  if (!alive(wolf) || !HUNTING.has(wolf.state) || dist(T.hero, a) <= PRED.boar.near) { a.foe = null; return; }
  const Tf = { ...T, w, human: T.hero, hero: { x: wolf.x, z: wolf.z }, hurtOk: false, foeAt: true }, sink = [], done = a.hurtDone;
  attack(a, spec, Tf, sink, PF, foeEnd);
  if (!done && a.hurtDone && a.foe) strike(w, hx, T, a, ev);
}
/** ถึงจังหวะขวิด : ตัวที่ใกล้สุดในระยะ reach โดน */
function strike(w, hx, T, boar, ev) {
  const victim = wolfNear(w, boar, B.reach + 0.35)[0];
  if (victim) gore(w, hx, T, boar, victim, ev);
}
/** หมูป่าที่กำลังสู้หมาป่า (ไม่นับว่ากำลังล่าคน : R.hunted / ปุ่มอาวุธไม่ถือเป็นภัย) */
export const fighting = (a) => !!a.foe;
