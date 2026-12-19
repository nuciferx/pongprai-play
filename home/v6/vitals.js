// vitals.js — กติกาความอิ่ม แรง น้ำหนักที่แบก เป็นลม และกองของที่หล่น · ไม่รู้จักภาพและ DOM
// ค่าตัวเลขทั้งหมดอยู่ใน config.js (VITAL WORK_COST WEIGHT RAW_FOOD) · สถานะเก็บใน g.vit และ g.drops
import { ITEM, RAW_FOOD, RULE, VITAL, WEIGHT, WORK_COST } from './config.js';
import { add, gain, has, say } from './bag.js';

const clamp = (v) => Math.max(0, Math.min(VITAL.max, v));
const DAY_MIN = 1440;

export const newVitals = () => ({ ...VITAL.start });
/** เซฟเก่าที่ยังไม่มีค่าพวกนี้ */
export function fillVitals(g) { g.vit ??= newVitals(); g.drops ??= []; }

/** น้ำหนักในกระเป๋า (กก.) และสัดส่วนต่อที่แบกได้สบาย */
export const weight = (g) => Object.entries(g.bag).reduce((s, [id, n]) => s + (WEIGHT[id] ?? 0) * n, 0);
const load = (g) => weight(g) / VITAL.carry;

/** ตัวคูณความเร็วเดิน : เหนื่อยเดินช้า · แบกเกินครึ่งเริ่มช้า หนักเต็มช้าลงสุด heavySlow */
export function slowOf(g) {
  const heavy = Math.min(1, Math.max(0, (load(g) - 0.5) / 0.5)), tired = g.vit.energy < VITAL.tired ? VITAL.tiredSlow : 1;
  return tired * (1 - VITAL.heavySlow * heavy);
}
/** 0 สบาย … 1 จะเป็นลม (ไว้ให้ตัวเราหอบและเซ) */
export const strain = (g) => Math.max(0, Math.min(1, (VITAL.tired - g.vit.energy) / VITAL.tired));

/** ทุกเฟรม : moving = กำลังเดิน · gameMin = นาทีในเกมที่ผ่านไป · คืน true เมื่อแรงหมด (เป็นลม) */
export function stepVitals(g, dt, moving, gameMin) {
  const v = g.vit;
  v.food = clamp(v.food - VITAL.hunger * gameMin);
  if (moving) v.energy -= VITAL.walk * (1 + Math.max(0, load(g) - 0.5) * 2) * dt;
  else if (v.food <= 0) v.energy = Math.max(v.energy, Math.min(VITAL.starveCap, v.energy + VITAL.restHungry * dt));
  else v.energy += (v.food < VITAL.hungry ? VITAL.restHungry : VITAL.rest) * dt;
  v.energy = clamp(v.energy);
  return v.energy <= 0;
}
/** เริ่มทำงานหนึ่งครั้ง */
export function spend(g, anim) { g.vit.energy = clamp(g.vit.energy - (WORK_COST[anim] ?? 0)); }

/** นอนบนเตียงหนึ่งคืน : แรงเต็ม ความอิ่มลด */
export function restNight(g) { g.vit.energy = VITAL.max; g.vit.food = clamp(g.vit.food - VITAL.night); }
/** ผ่านเช้าใหม่ : กองของที่ค้างเกินวันถัดไปเสียไป */
export function expireDrops(g) {
  const lost = g.drops.filter((d) => g.day > d.day + 1);
  g.drops = g.drops.filter((d) => g.day <= d.day + 1);
  return lost.length ? [say('ของที่หล่นไว้เมื่อวานซืนเสียไปแล้ว')] : [];
}

/** ของที่กินดิบได้ในกระเป๋า → [{ id, food }] */
export const edibles = (g) => Object.keys(RAW_FOOD).filter((id) => has(g, id) > 0).map((id) => ({ id, food: RAW_FOOD[id] }));
export function eat(g, id) {
  if (!has(g, id) || !RAW_FOOD[id]) return [];
  add(g, id, -1); g.vit.food = clamp(g.vit.food + RAW_FOOD[id]);
  return [gain(id, -1), say(`กิน${ITEM[id]} อิ่มขึ้น ${RAW_FOOD[id]}`)];
}

/** เป็นลม ณ จุด at บนแผนที่ where : ของหล่นครึ่งหนึ่งเป็นกอง · เวลาหาย · ตื่นมาหิว · nightPass(g) = ผ่านคืน (เมื่อเวลาเลยดึก) */
export function faint(g, where, at, nightPass) {
  const bag = {};
  for (const [id, n] of Object.entries(g.bag)) { const k = Math.floor(n * VITAL.faint.lose); if (k > 0) { bag[id] = k; add(g, id, -k); } }
  if (Object.keys(bag).length) g.drops.push({ where, x: at.x, z: at.z, day: g.day, bag });
  g.min += VITAL.faint.hours * 60;
  if (g.min >= RULE.late) { const left = g.min - DAY_MIN; nightPass(g); g.min = Math.max(RULE.dawn, RULE.dawn + left); }
  g.vit.food = VITAL.faint.food; g.vit.energy = VITAL.faint.energy;
}

/** เก็บกองที่ i คืนกระเป๋า */
export function pickDrop(g, i) {
  const d = g.drops[i]; if (!d) return [];
  g.drops.splice(i, 1);
  return [...Object.entries(d.bag).map(([id, n]) => { add(g, id, n); return gain(id, n); }), say('เก็บของที่หล่นไว้คืนมาแล้ว')];
}
