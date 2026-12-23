// huntingSave.js — เซฟทุ่งรอยเท้ารุ่น 2 : s.huntV2 (JSON ล้วน) · อ่านแล้วแก้ค่าเพี้ยน · ย้ายเซฟบ่วงเดิม (snares) · ไม่เขียน mesh callback หรือ pointer
// s.huntV2 = { version:2, day, taught, firstThrow, seq, animals:{ [id]: สัตว์ }, flocks:{}, spear:{ state, ... }, drop:null|{ id, day, x, z, animalId, items } }
// สถานะสัตว์ที่ใช้เล่น = ตัวที่เซฟ (แก้ในที่) จึงไม่มีขั้นแปลงตอนเซฟ · อ่านไม่ได้ = null ให้ผู้เรียกสร้างตัวใหม่
import { SAVE, SPEAR } from './configHuntPlay.js';
import { SUB, STATE, spotsOf, placeOk } from './huntingBrain.js';
import { newSpear } from './huntingSpear.js';

const LEGACY = Object.freeze({ caught: 'caught', spent: 'spent' });   // สถานะบ่วงเดิมที่มีผลต่อการย้าย
const num = (v, d) => (Number.isFinite(v) ? v : d), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);
const point = (p) => isObj(p) && Number.isFinite(p.x) && Number.isFinite(p.z);

export const freshV2 = (g) => ({ version: SAVE.version, day: g.day, taught: false, firstThrow: false, seq: 0, animals: {}, flocks: {}, spear: newSpear(), drop: null });

/** ตัวพิมพ์ล้วนของสัตว์ที่ตรวจแล้ว (ฟิลด์ที่ไม่รู้จักหายไป) */
function shell(o, spec, S) {
  const { home, hides } = spotsOf(spec), hide = Number.isInteger(o.hideIndex) ? clamp(o.hideIndex, -1, hides.length - 1) : -1;
  const path = Array.isArray(o.path) ? o.path.filter(point).slice(0, SAVE.pathMax).map((p) => ({ x: p.x, z: p.z })) : [];
  return {
    id: spec.id, kind: spec.kind, x: num(o.x, home.x), z: num(o.z, home.z), yaw: num(o.yaw, Math.PI / 2), state: o.state,
    sub: Object.values(SUB).includes(o.sub) ? o.sub : SUB.graze, subT: Math.max(0, Math.round(num(o.subT, 0))), phase: o.phase === 1 ? 1 : 0,
    A: clamp(num(o.A, 0), 0, 100), t: Math.max(0, Math.round(num(o.t, 0))), path, hideIndex: hide, closeLatch: o.closeLatch === true,
    takenDay: Number.isFinite(o.takenDay) ? o.takenDay : null, sx: num(o.sx, home.x), sz: num(o.sz, home.z), retry: Math.max(0, Math.round(num(o.retry, 0))), best: 1e9, stall: 0, speed: 0,
  };
}
/** สัตว์หนึ่งตัวจากเซฟ : ถูกล่าในวันนั้นยังถูกล่า · สถานะเพี้ยนหรือจุดเสีย (ติดลำต้น น้ำ นอกเขต) = null → เกิดที่ช่องประจำ */
export function fixAnimal(o, spec, S, day) {
  if (!isObj(o)) return null;
  if (Number.isFinite(o.takenDay) && o.takenDay === day) return { ...shell({ ...o, state: STATE.taken }, spec, S), state: STATE.taken, path: [] };
  if (!Object.values(STATE).includes(o.state) || o.state === STATE.taken || !placeOk(S, spec.def, o)) return null;
  return shell(o, spec, S);
}

/** ที่ของเก็บ : ลานจอดข้างจุดเกิดเมื่อจุดเดิมเสีย */
const parking = (S) => S.standAt({ x: S.start.x + SAVE.parkX, z: S.start.z });
function fixDrop(o, S) {
  if (!isObj(o) || typeof o.id !== 'string') return null;
  const items = {};
  if (isObj(o.items)) for (const [k, n] of Object.entries(o.items)) if (Number.isInteger(n) && n > 0) items[k] = n;
  const spot = point(o) && placeOk(S, { radius: 0 }, o) ? { x: o.x, z: o.z } : parking(S);
  return { id: o.id, day: num(o.day, 0), x: spot.x, z: spot.z, animalId: typeof o.animalId === 'string' ? o.animalId : null, items };
}
/** หอก : มี drop = ปักอยู่ที่ drop · บินค้างต้องมีจุดครบ · อื่น ๆ = ready (การง้างไม่เก็บ) */
function fixSpear(o, drop, g) {
  if (drop) return { ...newSpear(), state: 'ground', dropId: drop.id };
  const fly = isObj(o) && o.state === 'flight' && point(o.L) && isObj(o.start) && Number.isFinite(o.start.x) && Number.isFinite(o.start.y) && Number.isFinite(o.start.z) && typeof o.id === 'string';
  if (!fly) return newSpear();
  return { ...newSpear(), state: 'flight', id: o.id, day: num(o.day, g.day), ticks: clamp(Math.round(num(o.ticks, 0)), 0, SPEAR.flight - 1), L: { x: o.L.x, z: o.L.z }, start: { x: o.start.x, y: o.start.y, z: o.start.z } };
}

/** อ่าน s.huntV2 → ตัวที่ตรวจแล้ว | null (ไม่มี / คนละรุ่น) · animals เฉพาะตัวที่อ่านได้ · id ที่ไม่รู้จัก (ขั้นหน้า) ผ่านไปตามเดิม */
export function readV2(raw, g, S, specs) {
  if (!isObj(raw) || raw.version !== SAVE.version) return null;
  const v = freshV2(g);
  v.day = num(raw.day, g.day); v.taught = raw.taught === true; v.firstThrow = raw.firstThrow === true || v.taught; v.seq = Math.max(0, Math.round(num(raw.seq, 0)));
  if (isObj(raw.flocks)) v.flocks = raw.flocks;
  const known = new Map(specs.map((sp) => [sp.id, sp]));
  for (const [id, o] of Object.entries(isObj(raw.animals) ? raw.animals : {})) {
    if (!known.has(id)) { v.animals[id] = o; continue; }
    const a = fixAnimal(o, known.get(id), S, v.day);
    if (a) v.animals[id] = a;
  }
  v.drop = fixDrop(raw.drop, S); v.spear = fixSpear(raw.spear, v.drop, g);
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
    if (n.state === LEGACY.caught) { out.meat++; out.taken.add(rabbits[i].id); } else if (n.state === LEGACY.spent && num(n.day, g.day) === g.day) out.taken.add(rabbits[i].id);
  });
  return out;
}
