// huntingSpear.js — กติกาหอกหนึ่งเล่ม : เลือกเป้า ง้าง (36 tick) บิน (21 tick) โดน/พลาด ห่อและหอกบนพื้น · ตรรกะล้วน ไม่สุ่ม ไม่รู้จักภาพ
// สถานะที่เซฟอยู่ใน v.spear (ready | flight | ground · flight.id = null เมื่อเล็งเอง) · การง้างอยู่ในหน่วยความจำเท่านั้น (เซฟแล้วกลับเป็น ready)
// การง้างและเล็ง (ใช้ร่วมกับหิน) อยู่ที่ huntingDraw.js · ตัวช่วยเล็งอยู่ที่ huntingAim.js
// คู่ drop↔หอก : drop.spear !== false = หอกปักที่ชิ้นนี้ (v.spear ground ผูก dropId · มีได้ชิ้นเดียว) · drop.spear === false = ซากจากขวาน/เคียว หอกไม่เกี่ยว (ready อยู่กับตัวหรือปักที่ชิ้นอื่น) · ซากหลายชิ้นใน v.drops
// env = { g, S, v (s.huntV2), hero(): {x,z}, animal(id), animals(): [], itemsOf(a), hitOf(a)? (ระยะโดนของชนิด ไม่ใส่ = SPEAR.hit), hit(a, power, weapon, how) → { killed, ev }, take(a, day), noise(L) }
// โดนแล้วล้ม = ซากล้มตรงที่ตัวสัตว์อยู่ตอนโดน (drops ได้ชิ้นใหม่ มี kind yaw) หอกปักที่ซาก · โดนแต่ไม่ล้ม (สัตว์มี hp) = หอกตกข้างตัว (หอกอย่างเดียว) · พลาด = หอกปักที่จุดตก
import { SPEAR, WATER } from './configHuntPlay.js';
import { PSTATE } from './configPredators.js';
import { WEAPONS } from './configWeapons.js';
import { struckAt, targetable, watch } from './huntingAim.js';
import { createDraw } from './huntingDraw.js';
import { besideOf, dropById, pushDrop } from './huntingDrops.js';
import { dayOf } from './ch1/mode.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const mix = (a, b, k) => a + (b - a) * k;

/** คู่ drop↔หอกถูกต้องไหม (ใช้ตอนเก็บและตอนอ่านเซฟ) */
export const paired = (d, s) => d.spear === false || (s.state === 'ground' && s.dropId === d.id);

export const newSpear = () => ({ state: 'ready', start: null, L: null, id: null, ticks: 0, day: 0, dropId: null });

/** ความสูงเส้นโค้ง u ∈ [0,1] : มือ → ปลายทาง บวกยกกลาง 4u(1−u)×arc */
export const arcY = (y0, y1, u) => mix(y0, y1, u) + 4 * u * (1 - u) * SPEAR.arc;

/** แนวจากคนถึงจุด to ผ่านได้ไหม : ไม่ข้ามน้ำเปิด ไม่ชนลำต้น ไม่ติดสันเนิน (ตรวจทุก ≤0.125) */
export function lineClear(S, from, to) {
  const d = dist(from, to), n = Math.max(1, Math.ceil(d / SPEAR.sample)), y0 = S.footY(from.x, from.z) + SPEAR.hand, y1 = S.footY(to.x, to.z);
  for (let i = 1; i <= n; i++) {
    const u = i / n, p = { x: mix(from.x, to.x, u), z: mix(from.z, to.z, u) };
    if (S.streamOf(p) < WATER && !S.onBridge(p.x, p.z)) return false;
    if (S.trees.some((t) => dist(p, t) < t.r)) return false;
    if ((1 - u) * d >= SPEAR.ridgeTail && S.footY(p.x, p.z) > arcY(y0, y1, u) + SPEAR.ridgePad) return false;
  }
  return true;
}
/** เป้าอัตโนมัติได้ไหม : อยู่บนพื้น ระยะ ≤4.5 และแนวโล่ง · ตัวที่ซ่อนในพงเลือกได้ถ้าเคยเห็นมันเข้าไปหรืออยู่ ≤3 (targetable) */
export const eligible = (S, a, hero) => !!a && targetable(a, hero) && dist(a, hero) <= SPEAR.reach + 1e-9 && lineClear(S, hero, a);

/** เลือกเป้า : ตัวที่แตะเลือกก่อนถ้ายังใช้ได้ · ไม่มี = ตัวที่กำลังขู่/พุ่งก่อน แล้วตัวที่เห็นชัดก่อนตัวที่ซ่อนในพง แล้วใกล้กลางจอที่สุด (เสมอใช้ d แล้ว id) · screen ไม่ส่ง = ถือว่าทุกตัวอยู่บนจอ */
export function pickTarget(S, animals, hero, chosen, screen) {
  const chosenA = chosen == null ? null : animals.find((a) => a.id === chosen);
  if (chosenA && eligible(S, chosenA, hero)) return chosenA.id;
  const list = animals.filter((a) => eligible(S, a, hero)).map((a) => ({ id: a.id, rush: a.state === PSTATE.warn || a.state === PSTATE.charge ? 0 : 1, hid: a.state === 'hide' ? 1 : 0, d: dist(a, hero), px: screen ? screen.find((s) => s.id === a.id)?.px : 0 })).filter((c) => c.px !== undefined);
  list.sort((p, q) => p.rush - q.rush || p.hid - q.hid || p.px - q.px || p.d - q.d || (p.id < q.id ? -1 : 1));
  return list[0]?.id ?? null;
}

/** ระยะโดนของตัว id (ชนิดกำหนดเอง ไม่ใส่ = SPEAR.hit) */
const hitFor = (env, id) => { const a = id == null ? null : env.animal(id); return a && env.hitOf ? env.hitOf(a) : SPEAR.hit; };

/** สถานะให้ภาพ (R.spear) : { state, draw, id, at, dir, land, hit, aiming?, range?, cancel? } · hit = รัศมีวงนำเป้าตามชนิดของเป้า · range = ระยะไกลสุดตอนนี้ (เฉพาะเล็งเอง) */
function spearView(env, bow, hero) {
  const { S, v } = env, s = v.spear, hand = { x: hero.x, y: S.footY(hero.x, hero.z) + SPEAR.hand, z: hero.z };
  if (s.state === 'flight') return { ...flightView(S, s), hit: hitFor(env, s.id) };
  if (s.state === 'ground') { const d = dropById(v, s.dropId) ?? hand; return { state: 'ground', draw: 0, id: d.animalId ?? null, at: { x: d.x, y: S.footY(d.x, d.z), z: d.z }, dir: { x: 0, y: -0.4, z: 1 }, land: { x: d.x, z: d.z }, hit: SPEAR.hit }; }
  return bow.current() ? bow.view(hand, hero) : { state: 'ready', draw: 0, id: null, at: hand, dir: { x: 0, y: 0, z: 1 }, land: null, hit: SPEAR.hit };
}
/** ของที่กำลังบิน (หอก · หิน) : s = { start, L, ticks, id } */
export function flightView(S, s) {
  const u = s.ticks / SPEAR.flight, y1 = S.footY(s.L.x, s.L.z), at = { x: mix(s.start.x, s.L.x, u), y: arcY(s.start.y, y1, u), z: mix(s.start.z, s.L.z, u) };
  const dx = s.L.x - s.start.x, dz = s.L.z - s.start.z, dy = y1 - s.start.y + 4 * (1 - 2 * u) * SPEAR.arc, len = Math.hypot(dx, dy, dz) || 1;
  return { state: 'flight', draw: 1, id: s.id, at, dir: { x: dx / len, y: dy / len, z: dz / len }, land: { x: s.L.x, z: s.L.z } };
}

/** หลุดจากรายการเพราะเกินขีดจำกัด : ถ้าชิ้นนั้นถือหอกอยู่ หอกกลับมาอยู่กับตัว */
function shed(v, removed) {
  if (removed.some((d) => d.spear !== false && v.spear.state === 'ground' && v.spear.dropId === d.id)) v.spear = newSpear();
}
/** ตีในระยะประชิดด้วยอาวุธ wp (configWeapons) : สัตว์มี hp แล้วไม่ล้ม = ชะงัก ไม่มีซาก · ล้ม = ซากล้มตรงที่ตัวอยู่ · wp.spearStays = หอกปักคาซาก (หอกต้อง ready) · ขวาน/เคียว = หอกไม่เกี่ยว · เสียงทำให้ตัวใน 4.5 หนีรอบถัดไป
 * → { killed, ev } */
function strikeAt(env, a, wp) {
  const res = env.hit(a, wp.power, wp.id, 'melee');
  if (!res.killed) return res;
  const { g, v } = env, id = `${dayOf(g)}:${++v.seq}`;
  shed(v, pushDrop(v, { id, day: dayOf(g), x: a.x, z: a.z, animalId: a.id, kind: a.kind, yaw: a.yaw, items: { ...env.itemsOf(a) }, spear: wp.spearStays }));
  env.take(a, dayOf(g));
  if (wp.spearStays) v.spear = { ...newSpear(), state: 'ground', dropId: id };
  env.noise(a, a.id);
  return res;
}

export function createSpear(env) {
  const { g, S, v } = env, sp = () => v.spear, reachOf = (a) => (env.hitOf ? env.hitOf(a) : SPEAR.hit);
  const bow = createDraw({ ...env, ready: () => sp().state === 'ready', ok: (id) => eligible(S, env.animal(id), env.hero()), hitFor: (id) => hitFor(env, id) });

  /** ปล่อย : เป้าอัตโนมัติ/ไม่ลากต้องครบ 36 tick · เล็งเองครบ AIM.minTicks · ไม่ครบหรือยกเลิก = คืน ready เงียบ ๆ · เรียกซ้ำไม่ได้ผลซ้ำ */
  function up(hero) {
    const to = bow.release(hero);
    if (!to) return [];
    v.spear = { ...newSpear(), state: 'flight', id: to.id, day: dayOf(g), L: { x: to.x, z: to.z }, start: { x: hero.x, y: S.footY(hero.x, hero.z) + SPEAR.hand, z: hero.z } };
    v.firstThrow = true;
    return [{ type: 'throw' }];
  }
  /** ตกถึงพื้น : โดนตัวที่ใกล้จุดตกที่สุดซึ่งอยู่ในระยะโดนของชนิด (รวมตัวที่ซ่อนในพงและกำลังวิ่ง · ลอยสูงเกิน AIM.lowLift ไม่โดน) ตามตำแหน่งจริงตอนนี้ · โดนแล้วล้ม = ซาก+หอกปักที่ซาก · โดนไม่ล้ม = หอกตกข้างตัว · เสียงทำให้ตัวอื่นใน 4.5 หนีรอบถัดไป */
  function land(s) {
    const a = struckAt(env.animals(), s.L, reachOf), id = `${s.day}:${++v.seq}`;
    const res = a ? env.hit(a, WEAPONS.spear.power, 'spear', 'throw') : null, killed = !!res?.killed;
    const at = killed ? a : a ? besideOf(S, a, env.hero()) : s.L;
    const drop = { id, day: s.day, x: at.x, z: at.z, animalId: killed ? a.id : null, kind: killed ? a.kind : null, yaw: killed ? a.yaw : 0, items: killed ? { ...env.itemsOf(a) } : {}, spear: true };
    shed(v, pushDrop(v, drop));
    if (killed) env.take(a, s.day);
    v.spear = { ...newSpear(), state: 'ground', dropId: id };
    env.noise(s.L, a?.id ?? null);
    return [{ type: 'spear-land', x: at.x, z: at.z, hit: !!a, killed }, ...(res?.ev ?? []), { type: 'things' }];
  }
  /** หลังสมองสัตว์ทุก tick */
  function tick() {
    watch(env.animals(), env.hero());
    bow.tick();
    const s = sp();
    if (s.state !== 'flight') return [];
    s.ticks++;
    return s.ticks >= SPEAR.flight ? land(s) : [];
  }
  /** เก็บซาก/หอก : ตรวจ id ระยะ และคู่ drop↔spear ซ้ำ แล้วคืนหอก (ถ้าชิ้นนั้นถือหอก) · → drop ที่ได้ | null */
  function claim(id, hero) {
    const d = dropById(v, id);
    if (!d || !paired(d, sp()) || g.ride || dist(hero, d) > SPEAR.pick + 1e-9) return null;
    v.drops.splice(v.drops.indexOf(d), 1);
    if (d.spear !== false) v.spear = newSpear();
    return d;
  }
  return { down: bow.down, aim: bow.aim, up, cancel: bow.cancel, tick, claim, strike: (a, wp) => strikeAt(env, a, wp), view: (hero) => spearView(env, bow, hero), drawing: bow.current };
}
