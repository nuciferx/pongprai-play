// huntingSave.js — เซฟทุ่งรอยเท้ารุ่น 2 : s.huntV2 (JSON ล้วน) · อ่านแล้วแก้ค่าเพี้ยน · ย้ายเซฟบ่วงเดิม (snares) · ไม่เขียน mesh callback หรือ pointer
// s.huntV2 = { version:2, day, taught, firstThrow, seq, animals:{ [id]: สัตว์ }, flocks:{ [ฝูง]: { t, back?, wounds? } } ตัวนับเวรยาม + ความกล้าฝูงหมาป่า, spear:{ state, ... }, drops:[{ id, day, x, z, animalId, kind, yaw, items, spear? }] สูงสุด DROPS_MAX, told:{ boar?, wolf? } บทสอนที่บอกแล้ว, weapon:'spear'|'axe'|'sickle'|'stone' (เซฟเก่า = หอก) }
// drop ที่มี animalId = ซากสัตว์ (เซฟเก่าที่เป็นห่อ อ่านเป็นซากของสัตว์ตัวนั้น) · drop.spear === false = ซากจากขวาน/เคียว ไม่มีหอกปัก (ไม่มีธง = หอกปักที่ชิ้นนี้ · มีได้ชิ้นเดียว) · เซฟเก่าที่มี `drop` ชิ้นเดียว → drops:[drop]
// สัตว์ภัย (หมูป่า หมาป่า) เก็บเพิ่ม hp wounded · โหลดกลางขู่/พุ่ง = หมาป่ากลับ stalk หมูป่ากลับกินปกติ (ไม่พุ่งใส่ทันที)
// สถานะสัตว์ที่ใช้เล่น = ตัวที่เซฟ (แก้ในที่) จึงไม่มีขั้นแปลงตอนเซฟ · อ่านไม่ได้ = null ให้ผู้เรียกสร้างตัวใหม่
import { ANIMALS, SAVE, SPEAR } from './configHuntPlay.js';
import { HSTATE } from './configHunt7.js';
import { DROPS_MAX, PSTATE, THREAT_TEXT } from './configPredators.js';
import { liftOf } from './huntingFlight.js';
import { SUB, STATE, spotsOf, placeOk } from './huntingBrain.js';
import { hauntCount, nearestHaunt } from './huntingRoam.js';
import { HAND_IDS } from './ch1/huntRules.js';
import { WEAPON_DEFAULT } from './configWeapons.js';
import { newSpear } from './huntingSpear.js';
import { dayOf } from './ch1/mode.js';

const LEGACY = Object.freeze({ caught: 'caught', spent: 'spent' });   // สถานะบ่วงเดิมที่มีผลต่อการย้าย
const num = (v, d) => (Number.isFinite(v) ? v : d), nat = (v) => Math.max(0, Math.round(num(v, 0))), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);
const point = (p) => isObj(p) && Number.isFinite(p.x) && Number.isFinite(p.z);

/** โควตาล่าของวัน (หมาป่าล้มเหยื่อกี่ตัว · หมาป่าตายจากหมูป่ากี่ตัว) */
export const freshHunt = (day) => ({ day, kills: 0, lost: 0 });
export const freshV2 = (g) => ({ version: SAVE.version, day: dayOf(g), taught: false, firstThrow: false, seq: 0, animals: {}, flocks: {}, spear: newSpear(), drops: [], told: {}, weapon: WEAPON_DEFAULT, hunt: freshHunt(dayOf(g)) });

const ATTACKING = [PSTATE.warn, PSTATE.charge, PSTATE.recover, PSTATE.hit, PSTATE.stalk, PSTATE.chase, ...Object.values(HSTATE)];   // รวมท่าล่าสัตว์ (prowl dash maul howl join wait eat)
/** สถานะที่โหลดได้ : ท่าขู่/พุ่ง/ล้อมของภัย → หมาป่ากลับ stalk (ตั้งตัวใหม่) หมูป่ากลับกินปกติ */
const loadState = (state, def) => (!ATTACKING.includes(state) ? state : def.threat === 'wolf' ? PSTATE.stalk : STATE.feed);

/** ตัวพิมพ์ล้วนของสัตว์ที่ตรวจแล้ว (ฟิลด์ที่ไม่รู้จักหายไป) */
function shell(o, spec, S) {
  const home0 = spotsOf(spec).home, h = Number.isInteger(o.h) && o.h >= 0 && o.h < hauntCount(spec) ? o.h : nearestHaunt(spec, { x: num(o.x, home0.x), z: num(o.z, home0.z) });   // เซฟเก่าไม่มี h = จุดที่ใกล้ตำแหน่งในเซฟ
  const { home, hides } = spotsOf(spec, { h }), hide = Number.isInteger(o.hideIndex) ? clamp(o.hideIndex, -1, hides.length - 1) : -1, def = spec.def;
  const path = Array.isArray(o.path) ? o.path.filter(point).slice(0, SAVE.pathMax).map((p) => ({ x: p.x, z: p.z })) : [];
  const a = {
    id: spec.id, kind: spec.kind, x: num(o.x, home.x), z: num(o.z, home.z), yaw: num(o.yaw, Math.PI / 2), state: loadState(o.state, def),
    sub: Object.values(SUB).includes(o.sub) ? o.sub : SUB.graze, subT: Math.max(0, Math.round(num(o.subT, 0))), phase: o.phase === 1 ? 1 : 0, h, rt: nat(o.rt), mv: nat(o.mv), cyc: 0,
    A: clamp(num(o.A, 0), 0, 100), t: Math.max(0, Math.round(num(o.t, 0))), path, hideIndex: hide, closeLatch: o.closeLatch === true,
    takenDay: Number.isFinite(o.takenDay) ? o.takenDay : null, sx: num(o.sx, home.x), sz: num(o.sz, home.z), retry: Math.max(0, Math.round(num(o.retry, 0))), best: 1e9, stall: 0, speed: 0, lift: 0, guard: false,
  };
  if (def.hp) Object.assign(a, { hp: Number.isFinite(o.hp) && o.hp > 0 ? Math.min(o.hp, def.hp) : def.hp, wounded: o.wounded === true });
  if (def.threat === 'wolf') Object.assign(a, { back: nat(o.back), wnd: nat(o.wnd), fed: o.fed === true });
  if (a.state === STATE.flee) a.lift = liftOf(a, spec.def);   // บินค้างตอนเซฟ : ความสูงคำนวณใหม่จากเวลาและทางที่เหลือ
  return a;
}
/** สัตว์หนึ่งตัวจากเซฟ : ถูกล่าในวันนั้นยังถูกล่า · สถานะเพี้ยนหรือจุดเสีย (ติดลำต้น น้ำ นอกเขต) = null → เกิดที่ช่องประจำ */
export function fixAnimal(o, spec, S, day) {
  if (!isObj(o)) return null;
  if (Number.isFinite(o.takenDay) && o.takenDay === day) return { ...shell({ ...o, state: STATE.taken }, spec, S), state: STATE.taken, path: [] };
  if (!Object.values(STATE).includes(o.state) || o.state === STATE.taken || (ATTACKING.includes(o.state) && !spec.def.threat) || !placeOk(S, spec.def, o)) return null;
  return shell(o, spec, S);
}

/** ที่ของเก็บ : ลานจอดข้างจุดเกิดเมื่อจุดเดิมเสีย */
const parking = (S) => S.standAt({ x: S.start.x + SAVE.parkX, z: S.start.z });
function fixDrop(o, S, specs) {
  if (!isObj(o) || typeof o.id !== 'string') return null;
  const items = {};
  if (isObj(o.items)) for (const [k, n] of Object.entries(o.items)) if (Number.isInteger(n) && n > 0) items[k] = n;
  const spot = point(o) && placeOk(S, { radius: 0 }, o) ? { x: o.x, z: o.z } : parking(S);
  const animalId = typeof o.animalId === 'string' ? o.animalId : null, kind = kindOf(o.kind, animalId, specs);
  const by = animalId && (o.by === 'wolf' || o.by === 'boar') ? { by: o.by } : {};   // ซากที่สัตว์ล้ม
  return { id: o.id, day: num(o.day, 0), x: spot.x, z: spot.z, animalId, kind, yaw: num(o.yaw, 0), items, spear: !(animalId && o.spear === false), ...by };
}
/** ชนิดของซาก : ที่เซฟไว้ (ถ้ารู้จัก) · เซฟเก่าไม่มี = ดูจาก id สัตว์ที่ถูกล่า · ไม่ใช่ซาก = null */
function kindOf(kind, animalId, specs) {
  if (!animalId) return null;
  if (typeof kind === 'string' && ANIMALS[kind]) return kind;
  return specs.find((sp) => sp.id === animalId)?.kind ?? 'rabbit';
}
/** ซากหลายชิ้น : ชิ้นเสียทิ้ง · id ซ้ำทิ้ง · หอกปักได้ชิ้นเดียว (ตามที่เซฟบอก ไม่งั้นชิ้นล่าสุด) ที่เหลือเป็น spear:false · หอกอย่างเดียวที่ไม่ได้ถือหอกทิ้ง · เกินขีดจำกัดทิ้งชิ้นเก่าสุด → { drops, keep } */
function fixDrops(raw, S, specs) {
  const seen = new Set(), uniq = (Array.isArray(raw.drops) ? raw.drops : [raw.drop]).map((d) => fixDrop(d, S, specs)).filter((d) => d && !seen.has(d.id) && seen.add(d.id));
  const holders = uniq.filter((d) => d.spear), keep = holders.find((d) => d.id === raw.spear?.dropId) ?? holders[holders.length - 1] ?? null;
  const drops = uniq.map((d) => (d.spear && d !== keep ? { ...d, spear: false } : d)).filter((d) => d.animalId || d.spear).slice(-DROPS_MAX);
  return { drops, keep: drops.includes(keep) ? keep : null };
}
/** หอก : มีชิ้นที่ถือหอก = ground ที่ชิ้นนั้น · บินค้างต้องมีจุดครบ · อื่น ๆ = ready (การง้างไม่เก็บ) */
function fixSpear(o, keep, g) {
  if (keep) return { ...newSpear(), state: 'ground', dropId: keep.id };
  const fly = isObj(o) && o.state === 'flight' && point(o.L) && isObj(o.start) && Number.isFinite(o.start.x) && Number.isFinite(o.start.y) && Number.isFinite(o.start.z) && (o.id === null || typeof o.id === 'string');   // id null = พุ่งเล็งเอง
  if (!fly) return newSpear();
  return { ...newSpear(), state: 'flight', id: o.id, day: num(o.day, dayOf(g)), ticks: clamp(Math.round(num(o.ticks, 0)), 0, SPEAR.flight - 1), L: { x: o.L.x, z: o.L.z }, start: { x: o.start.x, y: o.start.y, z: o.start.z } };
}

/** อ่าน s.huntV2 → ตัวที่ตรวจแล้ว | null (ไม่มี / คนละรุ่น) · animals เฉพาะตัวที่อ่านได้ · id ที่ไม่รู้จัก (ขั้นหน้า) ผ่านไปตามเดิม */
export function readV2(raw, g, S, specs) {
  if (!isObj(raw) || raw.version !== SAVE.version) return null;
  const v = freshV2(g);
  v.day = num(raw.day, dayOf(g)); v.taught = raw.taught === true; v.firstThrow = raw.firstThrow === true || v.taught; v.seq = Math.max(0, Math.round(num(raw.seq, 0)));
  if (isObj(raw.flocks)) for (const [k, f] of Object.entries(raw.flocks)) if (isObj(f) && Number.isFinite(f.t) && f.t >= 0) v.flocks[k] = { t: Math.round(f.t), back: Math.max(0, Math.round(num(f.back, 0))), wounds: Math.max(0, Math.round(num(f.wounds, 0))) };
  if (isObj(raw.told)) for (const k of Object.keys(THREAT_TEXT)) if (raw.told[k] === true) v.told[k] = true;
  const known = new Map(specs.map((sp) => [sp.id, sp]));
  for (const [id, o] of Object.entries(isObj(raw.animals) ? raw.animals : {})) {
    if (!known.has(id)) { v.animals[id] = o; continue; }
    const a = fixAnimal(o, known.get(id), S, v.day);
    if (a) v.animals[id] = a;
  }
  v.weapon = HAND_IDS.includes(raw.weapon) ? raw.weapon : WEAPON_DEFAULT;
  v.hunt = isObj(raw.hunt) && raw.hunt.day === v.day ? { day: v.day, kills: nat(raw.hunt.kills), lost: nat(raw.hunt.lost) } : freshHunt(v.day);   // คนละวัน = โควตาใหม่
  const { drops, keep } = fixDrops(raw, S, specs);
  v.drops = drops; v.spear = fixSpear(raw.spear, keep, g);
  return v;
}

/**
 * เซฟบ่วงเดิม (s.snares[0..2] คู่ R1..R3) : caught (แม้ข้ามคืน) = ได้เนื้อ 1 และตัวนั้นถูกใช้ในวันนี้ · spent วันเดียวกัน = ตัวนั้นถูกใช้ · อื่น ๆ ไม่มีรางวัล
 * → { meat, taken: Set(id) } · ผู้เรียกเป็นคนเพิ่มเนื้อและลบ s.snares ในครั้งเดียวกับการเขียน s.huntV2
 */
export function migrateSnares(g, s, specs) {
  const out = { meat: 0, taken: new Set() }, rabbits = specs.filter((sp) => sp.kind === 'rabbit').sort((a, b) => (a.id < b.id ? -1 : 1));
  (Array.isArray(s.snares) ? s.snares : []).slice(0, rabbits.length).forEach((n, i) => {
    if (!isObj(n)) return;
    if (n.state === LEGACY.caught) { out.meat++; out.taken.add(rabbits[i].id); } else if (n.state === LEGACY.spent && num(n.day, dayOf(g)) === dayOf(g)) out.taken.add(rabbits[i].id);
  });
  return out;
}
