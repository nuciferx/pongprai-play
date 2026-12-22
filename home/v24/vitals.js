// vitals.js — กติกาความอิ่ม แรง น้ำหนักที่แบก เป็นลม และกองของที่หล่น · ไม่รู้จักภาพและ DOM
// ค่าตัวเลขทั้งหมดอยู่ใน config.js (VITAL WORK_COST WEIGHT RAW_FOOD) · สถานะเก็บใน g.vit และ g.drops
import { HEAVY, ITEM, RAW_FOOD, RULE, VITAL, WEIGHT, WORK_COST } from './config.js';
import { add, gain, has, say } from './bag.js';

const clamp = (v) => Math.max(0, Math.min(VITAL.max, v));
const DAY_MIN = 1440;

export const newVitals = () => ({ ...VITAL.start });
/** เซฟเก่าที่ยังไม่มีค่าพวกนี้ */
export function fillVitals(g) { g.vit = { ...newVitals(), ...g.vit }; g.drops ??= []; }

/** น้ำหนักในกระเป๋า (กก.) และสัดส่วนต่อที่แบกได้สบาย */
export const weight = (g) => Object.entries(g.bag).reduce((s, [id, n]) => s + (WEIGHT[id] ?? 0) * n, 0);
const load = (g) => weight(g) / VITAL.carry;

/** ตัวคูณความเร็วเดิน : ช้าลงเฉพาะแบกเกินพิกัด (เกิน ×1 เริ่มช้า ถึง ×1.5 ช้าสุด) · แรงต่ำไม่ทำให้เดินช้า */
export const slowOf = (g) => 1 - VITAL.heavySlow * Math.min(1, Math.max(0, (load(g) - 1) / 0.5));
/** 0 สบาย … 1 หอบหนัก (ไว้ให้ตัวเราหอบ) */
export const strain = (g) => Math.max(0, Math.min(1, (VITAL.tired - g.vit.energy) / VITAL.tired));
/** แรงเต็มได้เท่าไร : หิวแล้วเหลือ hungryCap */
export const capOf = (g) => (g.vit.food < VITAL.hungry ? VITAL.hungryCap : VITAL.max);
/** งานท่านี้หนักเกินกว่าแรงที่เหลือไหม (งานเบาไม่เคยถูกกั้น) */
export const exhausted = (g, anim) => HEAVY.includes(anim) && g.vit.energy < WORK_COST[anim];

/** วิ่งได้ไหม : กำลังวิ่งอยู่ วิ่งต่อได้จนแรงหมด · เริ่มวิ่งใหม่ต้องมีแรงถึง runAgain */
export const canRun = (g, running) => g.vit.energy > (running ? 0 : VITAL.runAgain);
/** ทุกเฟรม : moving = กำลังเดิน · running = กำลังวิ่ง · busy = กำลังทำงาน · gameMin = นาทีในเกมที่ผ่านไป */
export function stepVitals(g, dt, { moving, busy, running }, gameMin) {
  const v = g.vit;
  v.food = clamp(v.food - VITAL.hunger * gameMin);
  if (busy) return;
  if (moving && running) v.energy -= VITAL.runCost * dt;
  else if (!moving) v.energy += VITAL.rest * dt;
  else if (load(g) > 1) v.energy -= VITAL.overDrain * dt;
  else v.energy += VITAL.stroll * dt;
  v.energy = Math.max(0, Math.min(capOf(g), v.energy));
}
/** เลยดึกแล้วยังไม่นอน : นับวินาที · คืน 'warn' ครั้งแรก 'faint' เมื่อเกินเวลา */
export function lateStep(g, dt, isLate) {
  const v = g.vit, was = v.lateT; v.lateT = isLate ? was + dt : 0;
  if (!isLate) return null;
  return v.lateT >= VITAL.lateGrace ? 'faint' : was === 0 ? 'warn' : null;
}
/** เริ่มทำงานหนึ่งครั้ง */
export function spend(g, anim) { g.vit.energy = clamp(g.vit.energy - (WORK_COST[anim] ?? 0)); }

/** นอนบนเตียงหนึ่งคืน : แรงเต็ม ความอิ่มลด */
export function restNight(g) { g.vit.food = clamp(g.vit.food - VITAL.night); g.vit.energy = capOf(g); g.vit.lateT = 0; }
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
  if (g.min >= RULE.late) { const next = g.min - DAY_MIN; nightPass(g); g.min = Math.max(RULE.dawn, next); }   // next = นาทีของวันรุ่งขึ้น (ติดลบ = ยังไม่เลยเที่ยงคืน → ตื่นตอนเช้า)
  g.vit.food = VITAL.faint.food; g.vit.energy = VITAL.faint.energy; g.vit.lateT = 0;
}

/** เก็บกองที่ i คืนกระเป๋า */
export function pickDrop(g, i) {
  const d = g.drops[i]; if (!d) return [];
  g.drops.splice(i, 1);
  return [...Object.entries(d.bag).map(([id, n]) => { add(g, id, n); return gain(id, n); }), say('เก็บของที่หล่นไว้คืนมาแล้ว')];
}
