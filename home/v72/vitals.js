// vitals.js — กติกาความอิ่ม แรง น้ำหนักที่แบก เป็นลม และกองของที่หล่น · ไม่รู้จักภาพและ DOM
// ค่าตัวเลขทั้งหมดอยู่ใน config.js (VITAL WORK_COST WEIGHT RAW_FOOD) · สถานะเก็บใน g.vit และ g.drops
import { FOOD, HEAVY, ITEM, RULE, VITAL, WEIGHT, WORK_COST } from './config.js';
import { add, gain, has, say } from './bag.js';
import { paceCost } from './climbRules.js';
import { COOKED, MEAL_MIN } from './configCooking.js';
import { bodyCap } from './ch1/bodyRules.js';
import { effortOf } from './ch1/freshRules.js';
import { isChapter } from './ch1/mode.js';

const clamp = (v) => Math.max(0, Math.min(VITAL.max, v));
const DAY_MIN = 1440;

/** warm อุ่น · wake ความตื่น (0 = ง่วงสุด) · restCap เพดานแรงของวันนี้จากการหลับ */
export const newVitals = () => ({ ...VITAL.start, warm: VITAL.max, wake: VITAL.max, restCap: VITAL.max });
/** เซฟเก่าที่ยังไม่มีค่าพวกนี้ */
export function fillVitals(g) { g.vit = { ...newVitals(), ...g.vit }; g.drops ??= []; }

/** น้ำหนักในกระเป๋า (กก.) และสัดส่วนต่อที่แบกได้สบาย */
export const weight = (g) => Object.entries(g.bag).reduce((s, [id, n]) => s + (WEIGHT[id] ?? 0) * n, 0);
const load = (g) => weight(g) / VITAL.carry;

/** หมดแรงอยู่ไหม (g.vit.spent) : เริ่มเมื่อแรงเหลือศูนย์ เลิกเมื่อพักจนแรงถึง VITAL.spent.until (หรือเต็มเพดานถ้าเพดานต่ำกว่า) */
export const isSpent = (g) => !!g.vit.spent;
function markSpent(g) {
  const v = g.vit;
  if (v.energy <= 0) v.spent = true;
  else if (v.spent && v.energy >= Math.min(VITAL.spent.until, capOf(g))) delete v.spent;
}
/** ตัวคูณความเร็วเดิน : แบกเกินพิกัดช้าลง (เกิน ×1 เริ่มช้า ถึง ×1.5 ช้าสุด) · หมดแรงเดินช้าจนกว่าจะหยุดพัก · แรงต่ำที่ยังไม่หมดไม่ช้า */
export const slowOf = (g) => (1 - VITAL.heavySlow * Math.min(1, Math.max(0, (load(g) - 1) / 0.5))) * (isSpent(g) ? VITAL.spent.slow : 1);
/** 0 สบาย … 1 หอบหนัก (ไว้ให้ตัวเราหอบ) */
export const strain = (g) => Math.max(0, Math.min(1, (VITAL.tired - g.vit.energy) / VITAL.tired));
const clock = (g) => g.day * DAY_MIN + g.min;
/** ผลของอาหารย่างมื้อล่าสุดที่ยังอยู่ → { cap?, run?, text } | null */
export function mealOf(g) { const m = g.vit.meal; return m && clock(g) < m.until ? COOKED[m.id]?.meal ?? null : null; }
/** แรงเต็มได้เท่าไร : หิวแล้วเหลือ hungryCap · กินเนื้อย่างเพิ่มได้ */
export const capOf = (g) => {
  if (isChapter(g)) return bodyCap(g) + (mealOf(g)?.cap ?? 0);
  return g.vit.food < VITAL.hungry ? VITAL.hungryCap : VITAL.max + (mealOf(g)?.cap ?? 0);
};
/** งานท่านี้หนักเกินกว่าแรงที่เหลือไหม (งานเบาไม่เคยถูกกั้น) */
export const exhausted = (g, anim) => HEAVY.includes(anim) && g.vit.energy < WORK_COST[anim];

/** วิ่งได้ไหม : กำลังวิ่งอยู่ วิ่งต่อได้จนแรงหมด · เริ่มวิ่งใหม่ต้องมีแรงถึง runAgain */
export const canRun = (g, running) => g.vit.energy > (running ? 0 : VITAL.runAgain);
/** ทุกเฟรม : moving = กำลังเดิน · running = กำลังวิ่ง · busy = กำลังทำงาน · tense = กำลังถูกสัตว์ล่า · grade = ความชันตามทิศที่เดิน (ขึ้น + ลง −) · gameMin = นาทีในเกมที่ผ่านไป */
export function stepVitals(g, dt, { moving, busy, running, sitting, tense, grade = 0 }, gameMin) {
  const v = g.vit;
  v.food = clamp(v.food - VITAL.hunger * gameMin);
  if (busy) return;
  const kg = weight(g), pay = (rate) => { v.energy += (rate < 0 ? rate * effortOf(g) : rate) * dt; };
  if (moving && running) pay(paceCost(-VITAL.runCost, grade, true, kg) * (mealOf(g)?.run ?? 1));
  else if (!moving) { if (!tense) pay(sitting ? VITAL.sit : VITAL.rest); }               // กำลังถูกล่า : แรงไม่ฟื้นจนกว่าจะพ้น
  else {
    const rate = paceCost(VITAL.stroll, grade, false, kg), heavy = load(g) > 1;
    pay(heavy || tense || v.spent ? Math.min(0, rate) - (heavy ? VITAL.overDrain : 0) : rate);   // หมดแรงแล้วเดินต่อ : แรงไม่ฟื้น ต้องหยุด
  }
  v.energy = Math.max(0, Math.min(capOf(g), v.energy)); markSpent(g);
}
/** เลยดึกแล้วยังไม่นอน : นับวินาที · คืน 'warn' ครั้งแรก 'faint' เมื่อเกินเวลา */
export function lateStep(g, dt, isLate) {
  const v = g.vit, was = v.lateT; v.lateT = isLate ? was + dt : 0;
  if (!isLate) return null;
  return v.lateT >= VITAL.lateGrace ? 'faint' : was === 0 ? 'warn' : null;
}
/** เริ่มทำงานหนึ่งครั้ง */
export function spend(g, anim) { g.vit.energy = Math.max(0, g.vit.energy - (WORK_COST[anim] ?? 0) * effortOf(g)); markSpent(g); }

/** นอนบนเตียงหนึ่งคืน : แรงเต็ม ความอิ่มลด */
export function restNight(g) { g.vit.food = clamp(g.vit.food - VITAL.night); g.vit.restCap = VITAL.max; g.vit.energy = capOf(g); g.vit.lateT = 0; }
/** ผ่านเช้าใหม่ : กองของที่ค้างเกินวันถัดไปเสียไป */
export function expireDrops(g) {
  const lost = g.drops.filter((d) => !d.keep && g.day > d.day + 1);
  g.drops = g.drops.filter((d) => d.keep || g.day <= d.day + 1);
  return lost.length ? [say('ของที่หล่นไว้เมื่อวานซืนเสียไปแล้ว')] : [];
}

/** ของกินในกระเป๋า → [{ id, food, meal }] */
export const edibles = (g) => Object.keys(FOOD).filter((id) => has(g, id) > 0).map((id) => ({ id, food: FOOD[id], meal: COOKED[id]?.meal ?? null }));
/** รับผลของมื้อ (แทนผลเดิม) · แรงสูงสุดที่เพิ่มเติมให้ทันที กินซ้ำระหว่างผลยังอยู่ไม่เติมซ้ำ */
function takeMeal(g, id) {
  const meal = COOKED[id]?.meal; if (!meal) return;
  const more = (meal.cap ?? 0) - (mealOf(g)?.cap ?? 0);
  g.vit.meal = { id, until: clock(g) + MEAL_MIN };
  g.vit.energy = Math.min(capOf(g), g.vit.energy + Math.max(0, more));
}
export function eat(g, id) {
  if (!has(g, id) || !FOOD[id]) return [];
  add(g, id, -1); g.vit.food = clamp(g.vit.food + FOOD[id]); takeMeal(g, id);
  return [{ ...gain(id, -1), sound: 'eat' }, say(`กิน${ITEM[id]} อิ่มขึ้น ${FOOD[id]}${COOKED[id]?.meal ? ` · ${COOKED[id].meal.text}` : ''}`)];
}

/**
 * เป็นลม ณ จุด at บนแผนที่ where : ของหล่นครึ่งหนึ่งเป็นกอง · เวลาหาย · ตื่นมาหิว · nightPass(g) = ผ่านคืน (เมื่อเวลาเลยดึก)
 * opt (ไม่ใส่ = เป็นลมปกติ ค่าจาก VITAL.faint) : hours = ชม.ที่หาย · energy = แรงตอนตื่น · foodMin = อิ่มตอนตื่นไม่ต่ำกว่านี้ (ไม่ใส่ = ตั้งเป็น VITAL.faint.food) · only = หล่นเฉพาะของเหล่านี้ · lose = สัดส่วนที่หล่น
 */
export function faint(g, where, at, nightPass, opt = {}) {
  const F = { ...VITAL.faint, ...opt }, bag = {};
  for (const [id, n] of Object.entries(g.bag)) {
    if (opt.only && !opt.only.includes(id)) continue;
    const k = Math.floor(n * F.lose); if (k > 0) { bag[id] = k; add(g, id, -k); }
  }
  if (Object.keys(bag).length) g.drops.push({ where, x: at.x, z: at.z, day: g.day, bag });
  g.min += F.hours * 60;
  if (g.min >= RULE.late) { const next = g.min - DAY_MIN; nightPass(g); g.min = Math.max(RULE.dawn, next); }   // next = นาทีของวันรุ่งขึ้น (ติดลบ = ยังไม่เลยเที่ยงคืน → ตื่นตอนเช้า)
  g.vit.food = opt.foodMin == null ? F.food : Math.max(g.vit.food, opt.foodMin); g.vit.energy = F.energy; g.vit.lateT = 0;
}

/** เก็บกองที่ i คืนกระเป๋า */
export function pickDrop(g, i) {
  const d = g.drops[i]; if (!d) return [];
  g.drops.splice(i, 1);
  return [...Object.entries(d.bag).map(([id, n]) => { add(g, id, n); return gain(id, n); }), say('เก็บของที่หล่นไว้คืนมาแล้ว')];
}
