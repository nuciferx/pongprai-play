// hazards.js — ความเป็นอยู่ของคน (DESIGN 8 "ความเป็นอยู่" · ใบ D3) : มื้อเย็น · จัดบ้านตามครอบครัว · หนาว · หมอยา · ตาย
// Pure JS : 0 DOM · ไม่สุ่ม · ตัวเลขมาจาก gameDb.js (NEEDS · LIFE_STAGES · BUILDINGS · SEASONS) · ลงมือผ่านฟังก์ชัน consumeAt/consumeStored ของ sites.js เพื่อให้ ledger (I1) ตรง
// งานรายเช้า dailyNeeds ประเมิน "เมื่อวาน/คืนที่ผ่านมา" · stepMeals ทำทุก tick ตอนคนนั่งล้อมกองไฟ · ฤดู (ใบ E1) : dailyWeather (น้ำท่วม) + ขาดน้ำในฤดูแล้งใน dailyNeeds · ชีวิต (ใบ E2) : dailyLife (โต แก่ ตายด้วยอายุ เกิด ย้ายเข้า) + stepTeaching (เด็กเรียนรู้ที่กองไฟ) · สัตว์ป่า ฯลฯ รอใบ E3
import { BIOME_TILES, BUILD, CAMP, COMBAT, CREATURE_MODE, DAILY_PHASES, EXPOSURE, GAME_META, LIFE_STAGES, MOVE, NEEDS, PATH_B, PROTO, RECIPES, SEASONS, START, THREATS, TORCH, UNITS } from './gameDb.js';
import { addStep, canStep, clearRouteCache, findRoute, findRouteAvoiding, hasSite, hexDist, isWalkable, neighbor, revealAround, stepCost } from './map.js';
import { CREATURE, THREAT_STREAM, clockAt, clockOf, daysPerSeasonOf, isPathB, isProto, isTown, lifeStageOf, makeCreature, mealMultOf, onTrip, rand, randInt, siteDef, tribeBefriendCostOf } from './state.js';
import { behaviorOf, carryCapOf, carryLimit, endJob, releaseJob, removePerson } from './agents.js';
import { PATIENT_BELOW, available, bump, consumeAt, consumeStored, deliver, findSink, findSource, isDone, isFireSite, ledgerAdd, natureOf, reserve, reserveRoom, retireIfEmpty, roomFor, storedOf } from './sites.js';

import { bedSites, perDay, pickEdge, spawnMigrants, waterCapOf } from './life.js';
import { clearTilth, cropDef } from './fields.js';
export { assignHomes, birthsToday, dailyLife, demolishHome, migrationToday, moveHome, planCamp, planHomes, upgradeCamp, setExpand, stepTeaching } from './life.js';   // ผู้ใช้เดิม import จาก hazards.js ได้ต่อ

const EPS = 1e-9;
const FOOD = 'food', HERB = 'herb', HIDE = 'hide', POTTERY = 'pottery', WINTER = 'winter', BRONZE_SPEAR = 'spear_brz';
const HAZARD = Object.freeze({ drought: 'drought', flood: 'flood', cold: 'cold' });
const WAKE_MIN = DAILY_PHASES.find((p) => p.behavior === 'HOME').from;
const BEHAVIOR_HOME = 'HOME', POSE_SIT = 'sit', POSE_WALK = 'walk';
/** ค่าที่ไม่อยู่ใน gameDb : หมอยาหนึ่งคนรักษาได้กี่คนต่อเช้า · ระยะ (ช่อง) จากจุดรวมที่ถือว่านั่งล้อมกองไฟ */
const PATIENTS_PER_HEALER = 2, CIRCLE_RADIUS = 1;
const ROLE_HEALER = 'healer';
export const DEATH_CAUSE = Object.freeze({ hunger: 'hunger', cold: 'cold', thirst: 'thirst', age: 'age', illness: 'illness', wildlife: 'wildlife', tribe: 'tribe', bandit: 'bandit' });

const siteById = (w, id) => w.sites.find((s) => s.id === id) || null;
const doneSites = (w, type) => w.sites.filter((s) => s.type === type && isDone(s) && !s.cancelled);
/** กองไฟของหมู่บ้าน = แคมป์กลาง (K8 · กองไฟแยกเลิกใช้) */
const fireSites = (w) => w.sites.filter((s) => isFireSite(s) && isDone(s) && !s.cancelled);
const maxHpOf = (w, p) => LIFE_STAGES[lifeStageOf(w, p)].hp;
const hubOf = (w) => w.sites.find((s) => s.type === START.hub);
/** จุดรวมของหมู่บ้าน : กองไฟที่เสร็จแล้ว (ตัวแรก) ไม่มี = ถ้ำ */
export const gatherSite = (w) => fireSites(w)[0] || hubOf(w);

// ====================== มื้อเย็น ======================
/** หน่วยอาหารที่คนทั้งหมู่บ้านต้องกินต่อวัน (ปัดขึ้น) · ใช้ตั้งเป้าอาหารที่กองไฟ */
const mealsNeeded = (w) => Math.ceil(w.people.reduce((sum, p) => sum + LIFE_STAGES[lifeStageOf(w, p)].mealsPerDay, 0) * mealMultOf(w) - EPS);

/** เริ่มคิดมื้อของวันนี้ : บวกมื้อของวัยเข้าหนี้ แล้วแยกส่วนที่เป็นหน่วยเต็มออกมาเป็นสิ่งที่ต้องจ่ายวันนี้ (เศษเก็บไว้ทบวันหน้า) */
function openMeal(w, p, day) {
  p.mealDay = day;
  p.mealDebt += LIFE_STAGES[lifeStageOf(w, p)].mealsPerDay * mealMultOf(w);
  p.mealDue = Math.floor(p.mealDebt + EPS);
  p.mealDebt -= p.mealDue;
  p.mealWhole = p.mealDue > 0;
}

/** กินจากจุดรวม : กองไฟที่เสร็จแล้วก่อน แล้วคลังที่ใกล้ (ถ้ำ) · คืนจำนวนที่กินได้ */
function eatUp(w, p, fire, hub) {
  const want = p.mealDue, got = fire && hexDist(w.map.tiles[p.at], w.map.tiles[fire.tile]) <= CIRCLE_RADIUS ? consumeAt(w, fire, FOOD, want, 'eaten') : 0;
  return got + (got < want ? consumeStored(w, FOOD, want - got, p.at, 'eaten') : 0);   // ไม่ใช่กองไฟที่ใกล้ = กองของติดตัว/คลังที่ใกล้ตัวที่สุด   // ของที่กองไฟไม่พอ = หยิบจากคลังที่ใกล้
}

/** มีอาหารเหลือพอให้ "ได้กินครึ่งมื้อ" ไหม (วันที่ส่วนของมื้อไม่ถึงหน่วยเต็ม · เด็กกินวันเว้นวัน) */
const hasAnyFood = (w, fire) => [...(fire ? [fire] : []), ...w.sites.filter((s) => isDone(s) && !s.cancelled && siteDef(s).storageCap)].some((s) => available(s, FOOD) >= 1);

function eatMeal(w, p, day, fire, hub) {
  if (p.mealDay !== day) openMeal(w, p, day);
  if (p.mealDue > 0) p.mealDue -= p.state === STATE_INSIDE ? consumeStored(w, FOOD, p.mealDue, p.at, 'eaten') : eatUp(w, p, fire, hub);
  if (p.mealDue > 0 || (!p.mealWhole && !hasAnyFood(w, fire))) return;
  p.fedDay = day;
}

/** สถานะคนที่หลบภัยอยู่ในอาคาร (agents.js fleeIntent rest 'inside') */
const STATE_INSIDE = 'inside';

/** อยู่ที่บ้านแล้ว (H17) : ยืนที่เตียงของตน หรือ (ไม่มีเตียง / เด็ก / ผู้สูงอายุ) อยู่ในวงจุดรวม หรือค้างอยู่ที่แคมป์ของตน (ในรัศมี CAMP.joinRadius) · ไม่ได้เดินและไม่มีงานในมือ */
function isHomeNow(w, p, spot) {
  if (p.job || p.state === POSE_WALK) return false;
  const bed = p.home !== null ? siteById(w, p.home) : null, tiles = w.map.tiles, camp = p.camp != null ? (w.camps || []).find((c) => c.id === p.camp) : null;
  return (bed !== null && p.at === bed.tile) || hexDist(tiles[p.at], tiles[spot.tile]) <= CIRCLE_RADIUS || (!!camp && hexDist(tiles[p.at], tiles[camp.tile]) <= CAMP.joinRadius);
}

/** ทุก tick : คนที่ถึงบ้านแล้ว (รวมแคมป์ค้างคืน) และยังไม่ได้กินวันนี้ กินที่นั่น (ไม่ใช่ช่วงตื่นเช้า · ได้ไม่ครบ = ลองใหม่ tick ถัดไป)
 *  บ้านไม่มีคลังของตัวเอง = ใช้กองไฟที่เสร็จ แล้วกองของติดตัวหรือคลังที่ใกล้ที่สุด (consumeStored เลือกที่ใกล้ตำแหน่งคนกิน) */
export function stepMeals(w) {
  const c = clockOf(w), day = c.minute < WAKE_MIN ? c.dayIndex - 1 : c.dayIndex, spot = gatherSite(w), fire = fireSites(w)[0] || null;   // หลังเที่ยงคืนยังนับเป็นวันเดิมจนถึงเช้า (ไม่กินซ้ำ · ผลวัน D ประเมินเช้า D+1)
  if (!spot) return;
  for (const p of w.people) {
    if (onTrip(w, p)) { p.fedDay = day; continue; }   // ทีมสำรวจกินเสบียงที่หยิบไปตอนออก
    if (p.fedDay === day || behaviorOf(w, p) === BEHAVIOR_HOME) continue;
    if (p.state === STATE_INSIDE || isHomeNow(w, p, spot)) eatMeal(w, p, day, fire, hubOf(w));   // หลบภัยอยู่ในอาคาร = กินจากคลังที่ใกล้ที่หลบ
  }
}

// ====================== ผ้าห่ม ======================
/** วางผ้าห่ม (โหมดเดิม · Path B ใช้ชุดกันหนาวแทน) : บ้านที่มี hide ใน stock และยังไม่มีผ้าห่ม ใช้ hide 1 ผืน (ลง ledger.used) เป็น site.blankets = 1 */
function layBlankets(w) {
  if (isPathB(w)) return;
  for (const s of bedSites(w)) {
    if (s.blankets > 0 || !(s.stock[HIDE] >= 1) || siteDef(s).storageCap) continue;
    bump(s.stock, HIDE, -1);
    ledgerAdd(w, HIDE, 'used', 1);
    s.blankets = 1;
  }
}

// ====================== หนาว ======================
/** ช่องนี้อยู่ในรัศมีอุ่นไหม : กองไฟที่ไฟติดอยู่ภายใน warmRadius */
function isWarmTile(w, tile) {
  const at = w.map.tiles[tile];
  return w.sites.some((s) => {
    const r = siteDef(s).warmRadius;
    return r !== undefined && isDone(s) && !s.cancelled && s.lit && hexDist(at, w.map.tiles[s.tile]) <= r;
  }) || (w.camps || []).some((c) => hexDist(at, w.map.tiles[c.tile]) <= CAMP.warmRadius);
}

/** ที่นอนของคน : บ้านที่ได้เตียง ไม่มี = null (นอนข้างกองไฟหรือที่กองของ) */
const bedOf = (w, p) => (p.home === null ? null : siteById(w, p.home));

/** hp ที่เสียจากคืนฤดูหนาวที่ผ่านมา : มีเตียงและอุ่น (รัศมีอุ่น หรือบ้านมีผ้าห่ม) = 0 · มีเตียงแต่ไม่อุ่น = bedOutsideWarm · ไม่มีเตียง = bedOutsideWarm ถ้านอนในรัศมีอุ่น ไม่งั้น noBed · มีชุดกันหนาว (clothed · Path B) = อุ่น */
function coldLoss(w, p, clothed) {
  const bed = bedOf(w, p), tile = bed ? bed.tile : p.at;   // ไม่มีเตียง = ที่ที่ตื่นขึ้นมา
  const warm = isWarmTile(w, tile) || (bed !== null && bed.blankets > 0) || clothed.has(p.id), loss = NEEDS.coldHpPerNight;
  if (bed) return warm ? 0 : loss.bedOutsideWarm;
  return warm ? loss.bedOutsideWarm : loss.noBed;
}

// ====================== นอนนอกบ้าน (H15) ======================
/** คนที่กำลังนอนอยู่ในเตียงของตัวเอง (ถึงบ้านที่ได้เตียงแล้ว) */
const inBed = (w, p) => { const bed = bedOf(w, p); return bed !== null && p.at === bed.tile; };

/** คืนหนึ่งของคนที่นอนอยู่ : ในเตียง = exposure ลด (ต่ำกว่า recoverBelow แล้วหายป่วย) · นอกบ้าน = hp ลด hpPerNight และ exposure เพิ่ม (นอนในรัศมีกองไฟที่ติดอยู่ × warmMult) · exposure ≥ sickAt = ป่วย */
function exposureNight(w, p) {
  if (inBed(w, p)) {
    p.exposure = Math.max(0, p.exposure - EXPOSURE.recoverPerBedNight);
    p.outLast = false;
  } else {
    const mult = isWarmTile(w, p.at) ? EXPOSURE.warmMult : 1;
    p.exposure += mult;
    p.hp -= EXPOSURE.hpPerNight * mult;
    p.outLast = true;
  }
  if (p.exposure >= EXPOSURE.sickAt) p.sick = true;
  else if (p.sick && p.exposure < EXPOSURE.recoverBelow) p.sick = false;
}

/** ทุก tick : ถึงนาที EXPOSURE.checkMinute (กลางคืน) ตรวจทุกคนที่นอนอยู่ · คนที่ hp หมดตาย (สาเหตุ cold) · ยามเวรที่ยืนอยู่ไม่ถูกนับ */
export function stepExposure(w) {
  if (clockOf(w).minute !== EXPOSURE.checkMinute) return;
  for (const p of [...w.people]) {
    if (p.state !== 'sleep' || onTrip(w, p)) continue;   // ทีมสำรวจนอนในซาก มีหลังคา
    exposureNight(w, p);
    if (p.hp <= 0) die(w, p, DEATH_CAUSE.cold);
  }
}

// ====================== ตัวตนรายเช้า ======================
/** หนึ่งคนหนึ่งเช้า : หิว (hungryDays hp) · หนาว (ถ้าฤดูของเมื่อวานคือหนาว) · ขาดน้ำ (ฤดูแล้งที่โอ่งไม่พอ) · ได้กินและไม่หนาวและไม่ขาดน้ำ = ฟื้น healHpPerDay · คืนสาเหตุที่ทำให้เสีย hp มากสุด (เท่ากัน : หิว หนาว ขาดน้ำ) หรือ null */
function bodyDay(w, p, yesterday, env) {
  const fed = p.fedDay === yesterday, hunger = fed ? 0 : NEEDS.hungerHpPerDay, cold = env.winter ? coldLoss(w, p, env.clothed) : 0, thirst = env.thirst;
  p.hungryDays = fed ? 0 : p.hungryDays + 1;
  p.hp -= hunger + cold + thirst;
  if (fed && cold === 0 && thirst === 0 && !p.outLast) p.hp = Math.min(maxHpOf(w, p), p.hp + NEEDS.healHpPerDay);
  const worst = [[DEATH_CAUSE.hunger, hunger], [DEATH_CAUSE.cold, cold], [DEATH_CAUSE.thirst, thirst]].reduce((best, x) => (x[1] > best[1] ? x : best));
  return worst[1] > 0 ? worst[0] : null;
}

/** ตาย : เอาออกจากโลก (ปล่อยงานและการจอง) แล้วจดสาเหตุลง history */
export function die(w, p, cause) {
  w.history.push({ tick: w.tick, type: 'death', id: p.id, cause });
  removePerson(w, p.id, cause);
}

/** หมอยารักษาคนไข้ (hp < PATIENT_BELOW ของเต็ม · hp ต่ำสุดก่อน) : หมอหนึ่งคนไม่เกิน PATIENTS_PER_HEALER คน ใช้สมุนไพรคนไข้ละ 1 จากคลัง (ลง used) · ฟื้น herbHealHp */
export function treatPatients(w) {
  const healers = w.people.filter((p) => p.role === ROLE_HEALER);
  const patients = w.people.filter((p) => p.hp < maxHpOf(w, p) * PATIENT_BELOW).sort((a, b) => a.hp - b.hp || a.id - b.id);
  for (const patient of patients.slice(0, healers.length * PATIENTS_PER_HEALER)) {
    if (consumeStored(w, HERB, 1, hubOf(w).tile, 'used') < 1) return;
    patient.hp = Math.min(maxHpOf(w, patient), patient.hp + NEEDS.herbHealHp);
  }
}

/** งานประจำเช้า : เป้าอาหารที่กองไฟ · วางผ้าห่ม · (ตั้งแต่เช้าวันที่ 2) ประเมินเมื่อวานของทุกคน · คนที่ hp หมดตาย (หมอยารักษาต่อหลังแบ่งอาชีพ : treatPatients)
 *  วันแรกของเกมยังไม่มีเมื่อวานให้ประเมิน */
export function dailyNeeds(w) {
  const meals = mealsNeeded(w), eatAt = doneSites(w, 'campfire')[0];   // กองไฟแยกของเซฟเก่า (แคมป์กลางกินจากคลังของตัวเอง)   // มื้อเย็นกินที่กองไฟแรก (stepMeals) : กองอื่นไม่ต้องกักอาหาร (K2 · ของเกินถูกขนกลับคลัง)
  for (const s of doneSites(w, 'campfire')) s.prod.meal = s === eatAt ? meals : 0;
  layBlankets(w);
  if (w.tick < GAME_META.ticksPerDay) return;
  const yesterday = clockOf(w).dayIndex - 1, past = SEASONS[clockAt(w, w.tick - GAME_META.ticksPerDay).seasonIndex];
  const env = { winter: past.id === WINTER, thirst: past.hazard === HAZARD.drought ? thirstLoss(w, past) : 0, clothed: warmSleepers(w) };
  for (const p of [...w.people]) {
    const cause = bodyDay(w, p, yesterday, env);
    if (p.hp <= 0) die(w, p, cause);
  }
}

// ====================== ฤดู : แล้ง น้ำท่วม (ใบ E1) ======================
/** ค่าที่ไม่อยู่ใน gameDb (ตั้งโดย E1 · จูนใน E5) : โอกาสที่ช่องริมน้ำแต่ละช่องท่วมในเช้าของแต่ละวันฤดูฝน · สัดส่วนของใน stock ที่หายเมื่อท่วม (ปัดขึ้นเป็นหน่วย) */
export const FLOOD_CHANCE = 0.25, FLOOD_STOCK_LOSS = 0.25;
const STAGE_REPAIR = BUILD.stages[3];
const seasonOf = (tickOrWorld) => SEASONS[clockOf(tickOrWorld).seasonIndex];

/** โอ่งในคลังไม่พอสำหรับฤดูแล้งนี้ไหม : pottery ที่เก็บในคลัง < potteryPerPop × จำนวนคน (ใช้ตั้งคำเตือนได้) */
export const waterShort = (w, season = seasonOf(w)) => (isPathB(w) ? waterCoverage(w) < 1 - EPS : storedOf(w, POTTERY) < season.potteryPerPop * w.people.length - EPS);

// ====================== ชุดกันหนาวและน้ำฝน (PATH_B · STEP2A 3.5) ======================
const CLOTHES = 'clothes', CISTERN = 'cistern', ADULT = 'adult', NOBODY = Object.freeze(new Set());
/** น้ำพอกี่ส่วนของหมู่บ้าน (0..1) : ฐานธรรมชาติ drought.baseCap คน + waterCap ของหอเก็บน้ำฝนที่เสร็จแล้ว */
export const waterCoverage = (w) => Math.min(1, isTown(w) ? waterCapOf(w) / Math.max(1, w.people.length) : (PATH_B.drought.baseCap + doneSites(w, CISTERN).reduce((n, s) => n + siteDef(s).waterCap, 0)) / Math.max(1, w.people.length));
/** hp ที่เสียต่อคนจากวันแล้งที่น้ำไม่พอ : โหมดเดิมเต็มค่าเมื่อโอ่งไม่พอ · Path B ตามสัดส่วนน้ำที่ขาด (ทศนิยม 1 ตำแหน่ง) */
function thirstLoss(w, season) {
  if (isPathB(w)) return Math.round(NEEDS.thirstHpPerDay * (1 - waterCoverage(w)) * 10) / 10;
  return waterShort(w, season) ? NEEDS.thirstHpPerDay : 0;
}
/** ตัวคูณแรงงานวันนี้ : Path B ฤดูแล้งที่น้ำไม่พอ ช้าลงตามสัดส่วนที่ขาด (เดินตักน้ำไกล) · นอกนั้น 1 */
export const droughtWorkMult = (w) => (isPathB(w) && seasonOf(w).hazard === HAZARD.drought ? 1 - (1 - waterCoverage(w)) * PATH_B.drought.maxSlow : 1);

/** เช้า (Path B) : หนังดิบในคลังที่เกิน PATH_B.hideKeep เน่าทิ้ง (ledger.lost) · หนังจากการล่าจึงไม่กินที่คลังจนไม้และหินเข้าไม่ได้ */
export function dailyHides(w) {
  const extra = isPathB(w) ? Math.floor(storedOf(w, HIDE)) - PATH_B.hideKeep : 0;
  if (extra > 0) consumeStored(w, HIDE, extra, hubOf(w).tile, 'lost');
}

/** id ของ n คนแรกใน list (n = ชุดกันหนาวในคลัง · ชุดไม่ผูกกับคน) ที่ first(p) เป็นจริงก่อน แล้ว id น้อยไปมาก */
function wearers(w, list, first) {
  const n = Math.floor(storedOf(w, CLOTHES));
  return n > 0 ? new Set([...list].sort((a, b) => first(b) - first(a) || a.id - b.id).slice(0, n).map((p) => p.id)) : NOBODY;
}
/** คนที่นอนอุ่นเพราะมีชุด (คนมีเตียงก่อน) · โหมดเดิม = ไม่มี */
export const warmSleepers = (w) => (isPathB(w) ? wearers(w, w.people, (p) => p.home !== null) : NOBODY);
/** ผู้ใหญ่ที่มีชุดออกทำงานไกลกองไฟ (อาชีพกลางแจ้ง PATH_B.cold.outdoorRoles ก่อน) · โหมดเดิม = ไม่มี */
export const warmWorkers = (w) => (isPathB(w) ? wearers(w, w.people.filter((p) => lifeStageOf(w, p) === ADULT), (p) => PATH_B.cold.outdoorRoles.includes(p.role)) : NOBODY);
/** id ของคนที่สวมชุดกันหนาวอยู่ : ฤดูหนาวของ Path B เท่าจำนวนชุดในคลัง (กติกาเดียวกับที่ให้ออกไปทำงานไกลกองไฟ) */
export const coatsOn = (w) => (clockOf(w).season === WINTER ? warmWorkers(w) : NOBODY);
/** ข้อจำกัดงานฤดูหนาวของ Path B : ฟังก์ชัน (คน) → ตัวกรองช่องที่อยู่ในรัศมี nearFireRadius ของ anchor สำหรับผู้ใหญ่ที่ไม่มีชุด · มีชุด = null · ไม่ใช่ฤดูหนาว Path B = null ทั้งตัว */
export function winterStay(w, anchor) {
  if (!isPathB(w) || clockOf(w).season !== WINTER) return null;
  const dressed = warmWorkers(w), near = (idx) => distIdx(w, idx, anchor) <= PATH_B.cold.nearFireRadius;
  return (p) => (lifeStageOf(w, p) !== ADULT || dressed.has(p.id) ? null : near);
}

// ====================== ต้นแบบ 5 วัน : เครื่องมือเหล็กและพายุหนาว (PROTO) ======================
/** ความเร็วงานของคนนี้ : เครื่องมือในกองกลาง 1 ชิ้นต่อผู้ใหญ่ 1 คน (id น้อยก่อน) · โหมดอื่น = 1 */
export function toolMult(w, p) {
  const n = isProto(w) || isTown(w) ? Math.floor(storedOf(w, 'tools')) : 0;
  if (n < 1 || lifeStageOf(w, p) !== ADULT) return 1;
  return w.people.filter((q) => q.id < p.id && lifeStageOf(w, q) === ADULT).length < n ? PROTO.toolSpeed : 1;
}
const STORM_FROM = (PROTO.days - 1) * GAME_META.ticksPerDay + PROTO.storm.fromMinute / GAME_META.minutesPerTick;
const STORM_HIT = PROTO.days * GAME_META.ticksPerDay + PROTO.storm.hitMinute / GAME_META.minutesPerTick;
export const stormOn = (w) => isProto(w) && w.tick >= STORM_FROM;
/** อีกกี่ชั่วโมงหิมะเริ่มตก (0 = ตกแล้ว) */
export const hoursToStorm = (w) => Math.max(0, ((STORM_FROM - w.tick) * GAME_META.minutesPerTick) / 60);

/** พายุจะทำให้ใครเสียกี่ hp : [{ id, loss, why }] · มีเตียงในบ้าน = 0 · ชุดกันหนาวให้คนไม่มีบ้านก่อน (เด็กก่อนผู้ใหญ่) · nearFire(p) = นอนข้างกองไฟที่ติดอยู่ไหม */
export function stormLosses(w, nearFire) {
  const { hp, clothesSave } = PROTO.storm, out = w.people.filter((p) => p.home === null);
  const dressed = wearers(w, out, (p) => lifeStageOf(w, p) !== ADULT);
  return w.people.map((p) => {
    if (p.home !== null) return { id: p.id, loss: 0, why: 'home' };
    const fire = nearFire(p), coat = dressed.has(p.id);
    return { id: p.id, loss: (fire ? hp.fire : hp.open) - (coat ? clothesSave : 0), why: coat ? 'clothes' : fire ? 'fire' : 'open' };
  });
}

/** ทุก tick : ถึงเวลาพายุพัดแรงสุด คิดผลครั้งเดียว · คนที่ hp หมดตายเพราะหนาว */
export function stepStorm(w) {
  if (!isProto(w) || w.proto.stormHit || w.tick < STORM_HIT) return;
  w.proto.stormHit = true;
  const loss = new Map(stormLosses(w, (p) => isWarmTile(w, p.at)).map((x) => [x.id, x.loss]));
  for (const p of [...w.people]) {
    p.hp -= loss.get(p.id);
    if (p.hp <= 0) die(w, p, DEATH_CAUSE.cold);
  }
}

/** อากาศของวันนี้ที่ render ใช้ : ฤดูฝน = ฝนตก · ฤดูหนาว = หิมะ · ฤดูแล้ง = drought · flooded = ช่องที่ท่วมอยู่ (เฉพาะในฤดูฝน) */
export function weatherToday(w) {
  const hazard = seasonOf(w).hazard, flooded = hazard === HAZARD.flood ? w.weather.flooded : [];
  return { rain: hazard === HAZARD.flood, flood: flooded.length > 0, snow: hazard === HAZARD.cold || stormOn(w), drought: hazard === HAZARD.drought, flooded };
}

/** โอกาสท่วมต่อช่องต่อเช้า : FLOOD_CHANCE คิดกับฤดูแบบเดิม (GAME_META.daysPerSeason วัน) · ฤดูยาวกว่า = โอกาสต่อวันน้อยลง ผลรวมทั้งฤดูเท่าเดิม */
const floodChanceOf = (w) => 1 - (1 - FLOOD_CHANCE) ** (GAME_META.daysPerSeason / daysPerSeasonOf(w));
/** ช่องที่ท่วมเช้านี้ (idx เรียงตามช่อง) : ช่องชนิดของ floodBiomes แต่ละช่องสุ่มผ่าน rand(w) ตาม chance */
export function rollFlood(w, season, chance = floodChanceOf(w)) {
  const types = new Set(season.floodBiomes.flatMap((b) => BIOME_TILES[b] || []));
  return w.map.tiles.filter((t) => types.has(t.type) && rand(w) < chance).map((t) => t.idx);
}

/** ของใน stock ที่หายเมื่อท่วม : FLOOD_STOCK_LOSS ของส่วนที่ไม่ถูกจอง (ปัดขึ้น) · ลง ledger.lost */
function loseStock(w, s) {
  for (const res of Object.keys(s.stock)) {
    const n = Math.min(available(s, res), Math.ceil(available(s, res) * FLOOD_STOCK_LOSS - EPS));
    if (n <= 0) continue;
    bump(s.stock, res, -n);
    ledgerAdd(w, res, 'lost', n);
  }
  retireIfEmpty(w, s);
}

/** น้ำพัดพืชไปหมดแปลง ดินแน่นต้องไถใหม่ */
function loseCrop(s) {
  s.crop = 0;
  s.prod.growth = 0;
  s.prod.tended = 0;
  clearTilth(s);
}

/** อาคารที่เสร็จแล้วเสียหาย : ถอยกลับขั้น finishing (ต้องขนวัสดุของขั้นนั้นและลงแรงซ่อมเหมือนงานก่อสร้างปกติ) · ไฟดับ · แปลงเสียพืช */
function wreck(w, s) {
  if (s.type === 'farm') loseCrop(s);
  if (s.type === 'farm' && isPathB(w)) return void w.history.push({ tick: w.tick, type: 'flood', site: s.id, building: s.type });   // แปลงเป็นที่ดิน ไม่มีอะไรต้องซ่อม : ไถใหม่
  s.stage = STAGE_REPAIR;
  s.progress = 0;
  s.need = { ...siteDef(s).cost };
  s.workers = [];
  s.lit = false;
  s.wrecked = true;
  if (siteDef(s).climbs) clearRouteCache(w);   // นั่งร้านที่เสียหายปิดผาทันที
  w.history.push({ tick: w.tick, type: 'flood', site: s.id, building: s.type });
}

/** น้ำท่วมช่อง flooded : อาคารที่ไม่ floodProof บนช่องนั้นเสียของใน stock · ที่เสร็จแล้วถอยกลับขั้นซ่อม */
export function applyFlood(w, flooded) {
  const wet = new Set(flooded);
  for (const s of [...w.sites]) {
    if (!wet.has(s.tile) || siteDef(s).floodProof || cropDef(w, s)?.wetTolerant) continue;   // เผือกแช่น้ำได้ (PATH_B.crops)
    loseStock(w, s);
    if (isDone(s) && !s.cancelled) wreck(w, s);
  }
}

/** งานประจำเช้า : ฤดูฝน = สุ่มช่องท่วมของวันนี้แล้วให้อาคารเสียหาย · ฤดูอื่น = น้ำลด */
export function dailyWeather(w) {
  const season = seasonOf(w);
  w.weather.flooded = season.hazard === HAZARD.flood ? rollFlood(w, season) : [];
  applyFlood(w, w.weather.flooded);
}

// ====================== ภัย : สัตว์ป่า คนป่า โจร การสู้ (ใบ E3 · DESIGN 9) ======================
// สัตว์ป่า/คนป่า/โจรอยู่ใน w.animals : { id, type, look, at, to, moveT, route, routeI, goal, hp, state (ท่า : walk|stand|fight), mode, target, home, carry, wait }
// สุ่มผ่าน rand(w, THREAT_STREAM) เท่านั้น · ของที่โจรขโมยอยู่ใน animal.carry (I1 : นับเป็นของที่มีที่อยู่) จนกว่าจะถูกชิงคืนหรือหนีออกแผนที่ (ledger.lost)
/** ค่าที่ไม่อยู่ใน gameDb (ตั้งโดย E3 · จูนใน E5) : ความเร็ว (ตัวคูณของ MOVE.tilesPerTick) · ช่วงระยะจากถ้ำที่สัตว์ป่าเกิด · ลองหาช่องใหม่ทุกกี่ tick เมื่อไปไม่ได้ · พักกี่ tick (คนป่าเดินเล่น) · โจรยืนขโมยกี่ tick
 *  ป้อมหน้าด่านใกล้ถิ่นกี่ช่องถึงนับเป็นยั่วยุ · คนป่าที่เป็นศัตรูไล่คนที่อยู่ห่างค่ายเกินรัศมีถิ่นได้อีกกี่ช่อง · หารัศมีรอบช่องที่ถูกกั้นเพื่อหาที่เข้าใกล้ */
const SPEED = Object.freeze({ wolf: 1.2, boar: 1.1, tribe: 1.0, bandit: 1.0 });
const WILD_MIN_DIST = 8, WILD_MAX_DIST = 22, REPATH_TICKS = 12, WANDER_WAIT = [3, 8], STEAL_TICKS = 2;
const OUTPOST_NEAR = 2, RAID_REACH = 4, APPROACH_RADIUS = 6, APPROACH_TRIES = 4;
/** สัตว์ป่าถอยกลับถิ่นเมื่อ hp เหลือต่ำกว่าสัดส่วนนี้ของ hp เต็ม (ถอยหลังฆ่าคนหรือกินสัตว์ในคอกด้วย) */
const WILD_RETREAT_BELOW = 0.4;
const MODE = CREATURE_MODE;
const DEF_OF = Object.freeze({ wolf: 'wildlife', boar: 'wildlife', tribe: 'wild_tribe', bandit: 'bandits' });
const CAUSE_OF = Object.freeze({ wolf: DEATH_CAUSE.wildlife, boar: DEATH_CAUSE.wildlife, tribe: DEATH_CAUSE.tribe, bandit: DEATH_CAUSE.bandit });
const NIGHT_PHASE = DAILY_PHASES.find((p) => p.behavior === 'SLEEP');
const ROUND_TICKS = Math.max(1, Math.round(COMBAT.roundMin / GAME_META.minutesPerTick));
const WEAPONS = Object.freeze(['spear_brz', 'spear_wood']);
const FRIENDLY = 'friendly', HOSTILE = 'hostile', NEUTRAL = 'unknown';

const tileAtIdx = (w, i) => w.map.tiles[i];
const distIdx = (w, a, b) => hexDist(tileAtIdx(w, a), tileAtIdx(w, b));
/** ช่อง idx อยู่ในถิ่นคนป่าที่ยังไม่เป็นมิตร (คนตัดไม้ไม่ล้มต้นไม้ในถิ่น ไม่ยั่วยุ) */
export const inTribeLand = (w, idx) => w.tribe.camp !== null && w.tribe.relation !== FRIENDLY && distIdx(w, w.tribe.camp, idx) <= UNITS.wild_tribe.territoryRadius;
const nearestFirst = (w, from) => (a, b) => distIdx(w, from, a) - distIdx(w, from, b) || a - b;
const personById = (w, id) => w.people.find((q) => q.id === id) || null;
/** ตื่นและอยู่ข้างนอก (คนที่นอนหรือหลบอยู่ในอาคารศัตรูตีไม่ได้) */
const awake = (p) => p.state !== 'sleep' && p.state !== 'inside';

// ---------- ช่องที่ศัตรูผ่านไม่ได้ ----------
/** ช่องที่อยู่ในรัศมี radius ของช่อง center (Set ของ idx เพิ่มเข้า out) */
function addDisc(w, out, center, radius) {
  const c = tileAtIdx(w, center);
  for (let y = c.y - radius; y <= c.y + radius; y++) {
    for (let x = c.x - radius - 1; x <= c.x + radius + 1; x++) {
      const t = w.map.tiles[y * w.map.w + x];
      if (x >= 0 && y >= 0 && x < w.map.w && y < w.map.h && hexDist(t, c) <= radius) out.add(t.idx);
    }
  }
}

/** บริบทของ tick : เวลาที่สัตว์ป่าออกหากิน (กลางคืน/ฤดูหนาว ตาม UNITS.wildlife.activeAt) · ช่องกำแพงหิน (ศัตรูทุกชนิดผ่านไม่ได้) · ช่องในรัศมีกลัวไฟ (เฉพาะสัตว์ป่า) */
function threatCtx(w) {
  const clock = clockOf(w), at = UNITS.wildlife.activeAt;
  const walls = new Set(w.sites.filter((s) => siteDef(s).blocksHostiles && isDone(s) && !s.cancelled).map((s) => s.tile));
  const scared = new Set();
  for (const s of fireSites(w)) if (s.lit) addDisc(w, scared, s.tile, siteDef(s).scareWildlifeRadius);
  for (const c of w.camps || []) addDisc(w, scared, c.tile, CAMP.scareRadius);   // แคมป์มีกองไฟอัตโนมัติ
  for (const p of w.people) if (p.torch) addDisc(w, scared, p.at, TORCH.scareRadius);   // คนถือคบเพลิง
  const wildActive = (at.includes('night') && clock.phase === NIGHT_PHASE.id) || (at.includes('winter') && clock.season === 'winter');
  return { walls, scared, wildBlock: new Set([...walls, ...scared]), wildActive, clock };
}

// ---------- เดิน ----------
/** เส้นทางไปใกล้ goal : ไปถึง goal ได้ = ไปตรง ๆ · goal ถูกกั้น (กำแพง รัศมีไฟ) หรือล้อมไว้/ข้ามน้ำไม่ได้ = ไปช่องที่ไม่ถูกกั้นและใกล้ goal ที่สุดที่ไปถึงได้ · ไม่มี = null */
function approachRoute(w, from, goal, blocked) {
  const direct = blocked.has(goal) ? null : findRouteAvoiding(w, from, goal, blocked);
  if (direct) return direct;
  const near = new Set();
  addDisc(w, near, goal, APPROACH_RADIUS);
  const cand = [...near].filter((i) => !blocked.has(i) && isWalkable(w, tileAtIdx(w, i))).sort(nearestFirst(w, goal));
  for (const i of cand.slice(0, APPROACH_TRIES)) {
    const r = findRouteAvoiding(w, from, i, blocked);
    if (r) return r;
  }
  return null;
}

function halt(a, state = 'stand') {
  a.route = [];
  a.routeI = 0;
  a.to = a.at;
  a.moveT = 0;
  a.state = state;
}

function plan(w, a, goal, blocked) {
  const route = approachRoute(w, a.at, goal, blocked), keep = route && route.length > 1 && route[1] === a.to ? a.moveT : 0;
  a.goal = goal;
  a.route = route ? route.slice(1) : [];
  a.routeI = 0;
  a.to = a.route.length ? a.route[0] : a.at;
  a.moveT = keep;
  a.wait = route && route.length > 1 ? 0 : REPATH_TICKS;
}

/** เดินตามเส้นทาง 1 tick (ก้าวถัดไปถูกกั้นแล้ว = ยกเลิกเส้นทาง) */
function walk(w, a, blocked) {
  if (a.routeI >= a.route.length) return halt(a);
  a.to = a.route[a.routeI];
  if (blocked.has(a.to)) { halt(a); a.goal = null; return undefined; }
  a.state = 'walk';
  const tiles = w.map.tiles;
  a.moveT += (MOVE.tilesPerTick * SPEED[a.type]) / stepCost(w, tiles[a.at], tiles[a.to], a.routeI === a.route.length - 1);
  while (a.moveT >= 1 && a.routeI < a.route.length) {
    addStep(w, tiles[a.at], tiles[a.to], 'animal');
    a.at = a.to;
    a.moveT -= 1;
    a.routeI += 1;
    if (a.routeI >= a.route.length) return halt(a);
    a.to = a.route[a.routeI];
  }
  return undefined;
}

/** ไปที่ช่อง goal (วางเส้นทางใหม่เมื่อเป้าเปลี่ยน หรือไม่มีทางและพ้นเวลารอ) · ถึงแล้วหยุด · คืน true เมื่ออยู่ที่ goal */
function goTo(w, a, goal, blocked) {
  if (a.at === goal) { halt(a); return true; }
  if (a.goal !== goal || (!a.route.length && a.wait <= 0)) plan(w, a, goal, blocked);
  walk(w, a, blocked);
  return false;
}

/** อยู่ในช่องที่ถูกกั้น (ไฟเพิ่งติด) : ก้าวไปเพื่อนบ้านที่เดินได้และไม่ถูกกั้น (ทิศแรกที่ได้) · ไม่มี = หยุด
 *  กำลังก้าวออกอยู่แล้ว = เดินต่อ (ไม่ตั้งก้าวใหม่ทุก tick · ไม่งั้นก้าวที่ใช้หลาย tick ไม่มีวันถึง สัตว์ค้างอยู่ขอบแสงไฟตลอดไป) */
function escape(w, a, blocked) {
  if (a.route.length === 1 && a.routeI === 0 && a.goal === a.route[0] && !blocked.has(a.goal)) return walk(w, a, new Set());
  for (let e = 0; e < 6; e++) {
    const n = neighbor(w.map, tileAtIdx(w, a.at), e);
    if (!n || !isWalkable(w, n) || blocked.has(n.idx) || !canStep(w, tileAtIdx(w, a.at), n)) continue;
    a.route = [n.idx];
    a.routeI = 0;
    a.goal = n.idx;
    a.moveT = 0;
    return walk(w, a, new Set());
  }
  return halt(a);
}

/** เดินเล่นรอบ center ในรัศมี radius (สุ่มผ่าน rand(w, THREAT_STREAM)) : เดินถึงแล้วพักตาม WANDER_WAIT */
function wanderAround(w, a, center, radius, blocked) {
  if (a.route.length) return walk(w, a, blocked);
  halt(a);
  if (a.wait > 0) return undefined;
  const disc = new Set();
  addDisc(w, disc, center, radius);
  const cand = [...disc].filter((i) => i !== a.at && isWalkable(w, tileAtIdx(w, i)) && !hasSite(w, tileAtIdx(w, i)) && !blocked.has(i)).sort((x, y) => x - y);
  if (!cand.length) return undefined;
  plan(w, a, cand[randInt(w, 0, cand.length - 1, THREAT_STREAM)], blocked);
  if (a.route.some((i) => !disc.has(i))) halt(a);   // เป้าอยู่ในรัศมีแต่ทางไปต้องอ้อมออกนอกรัศมี (ชั้นบนของเขา) : ไม่ไป
  if (a.route.length) a.wait = randInt(w, WANDER_WAIT[0], WANDER_WAIT[1], THREAT_STREAM);
  return undefined;
}

// ---------- เป้าหมายของศัตรู ----------
/** เป้าที่ยังใช้ได้ : { tile, person?, site? } · ไม่มี/หายไปแล้ว = null */
function targetOf(w, a) {
  const t = a.target;
  if (!t) return null;
  if (t.kind === 'person') {
    const p = personById(w, t.id);
    return p && awake(p) ? { tile: p.at, person: p } : null;
  }
  const s = w.sites.find((x) => x.id === t.id);
  return s && !s.cancelled ? { tile: s.tile, site: s } : null;
}

const setTarget = (a, kind, id) => { a.target = { kind, id }; };

/** เป้าของสัตว์ป่า (UNITS.wildlife.targets) : คอกที่มีสัตว์ และคนเก็บของป่าที่ตื่นอยู่ · ใกล้ที่สุด (ระยะเท่ากันเอา id ต่ำ) · ไม่มี = null */
function pickWildTarget(w, a) {
  const want = UNITS.wildlife.targets, cand = [];
  if (want.includes('pen')) for (const s of w.sites) if (s.type === 'pen' && isDone(s) && !s.cancelled && s.herd > 0) cand.push({ kind: 'site', id: s.id, tile: s.tile });
  if (want.includes('forager')) for (const p of w.people) if (p.role === 'forager' && awake(p) && !p.torch && !p.camp) cand.push({ kind: 'person', id: p.id, tile: p.at });
  cand.sort((x, y) => distIdx(w, a.at, x.tile) - distIdx(w, a.at, y.tile) || x.id - y.id);
  if (!cand.length) return null;
  setTarget(a, cand[0].kind, cand[0].id);
  return targetOf(w, a);
}

/** เข้าหาเป้า : ติดกันแล้ว = ยืนสู้ (state fight) · ยังไม่ถึง = เดินเข้าไป (หลบ blocked) */
function chase(w, a, tgt, blocked) {
  if (distIdx(w, a.at, tgt.tile) <= 1) { halt(a, 'fight'); return; }
  goTo(w, a, tgt.tile, blocked);
}

// ---------- ซากและของโจร ----------
/** ของ n หน่วยเข้าคลังที่ใกล้ช่อง near ที่มีที่ว่าง (ledger key : gathered = ซากสัตว์ · null = ของที่ถูกชิงคืน ไม่ลง ledger) · ที่ใส่ไม่ได้ = ไม่หาย (คืนจำนวนที่เหลือ) */
function depositAt(w, res, n, near, key) {
  const sink = n > 0 ? findSink(w, res, near, 1) : null;
  const put = sink ? Math.min(n, roomFor(sink, res)) : 0;
  if (put > 0) { deliver(w, sink, res, put); if (key) ledgerAdd(w, res, key, put); }
  return n - put;
}

/** สัตว์/คนที่ตาย : ของที่โจรแบกอยู่ถูกชิงคืนเข้าคลัง (ที่ใส่ไม่ได้ = lost) · ซากสัตว์ป่าให้ lootOnDefeat เข้าคลัง */
function slay(w, h) {
  h.gone = true;
  if (h.carry) {
    const left = depositAt(w, h.carry.res, h.carry.n, h.at, null);
    if (left > 0) ledgerAdd(w, h.carry.res, 'lost', left);
    w.history.push({ tick: w.tick, type: 'recovered', res: h.carry.res, n: h.carry.n - left });
    h.carry = null;
  }
  for (const [res, n] of Object.entries(UNITS[DEF_OF[h.type]].lootOnDefeat || {})) depositAt(w, res, n, h.at, 'gathered');
  w.history.push({ tick: w.tick, type: 'slain', creature: h.type });
}

// ---------- สัตว์ป่า ----------
/** ช่องที่สัตว์ป่าเกิด : ชนิดช่องตาม spawnBiomes (ป่า ถ้ำ) ที่ยังเป็นหมอก ห่างถ้ำ WILD_MIN_DIST..WILD_MAX_DIST ไม่มีอาคาร ไม่อยู่ในรัศมีกลัวไฟ */
function wildSpawnTiles(w, ctx) {
  const types = new Set(UNITS.wildlife.spawnBiomes.flatMap((b) => BIOME_TILES[b] || []));
  return w.map.tiles.filter((t) => {
    const d = hexDist(t, w.map.start);
    return types.has(t.type) && w.vis[t.idx] !== 1 && isWalkable(w, t) && !hasSite(w, t) && !ctx.scared.has(t.idx) && d >= WILD_MIN_DIST && d <= WILD_MAX_DIST;
  });
}

/** ต้นคืน : สุ่มตาม THREATS.wildlife.nightChance (ฤดูหนาวคูณ wildlifeAggroMult) แล้วฝูง pack ตัวออกจากช่องในหมอก */
function rollWildlife(w, ctx) {
  const T = THREATS.wildlife, mult = SEASONS[ctx.clock.seasonIndex].wildlifeAggroMult ?? 1;
  if (rand(w, THREAT_STREAM) >= T.nightChance * mult) return;
  const tiles = wildSpawnTiles(w, ctx);
  if (!tiles.length) return;
  const at = tiles[randInt(w, 0, tiles.length - 1, THREAT_STREAM)].idx, n = randInt(w, T.pack[0], T.pack[1], THREAT_STREAM);
  for (let i = 0; i < n; i++) w.animals.push(makeCreature(w, rand(w, THREAT_STREAM) < 0.5 ? CREATURE.wolf : CREATURE.boar, at, DEF_OF.wolf));
  w.history.push({ tick: w.tick, type: 'wildlife', n, tile: at });
}

/** กลับถิ่นแล้วหายไป (ไม่มีผลต่อ ledger) · ถิ่นอยู่ในแสงไฟหรือหาทางกลับไม่ได้ = หายเข้าป่าไปเลย (ไม่ค้างอยู่ใกล้หมู่บ้านให้คนหนีตลอดวัน) */
function retreat(w, a, ctx) {
  a.mode = MODE.retreat;
  a.target = null;
  if (ctx.wildBlock.has(a.at)) return escape(w, a, ctx.wildBlock);
  if (ctx.wildBlock.has(a.home) || goTo(w, a, a.home, ctx.wildBlock) || (!a.route.length && a.wait > 0)) a.gone = true;
  return undefined;
}

function actWild(w, a, ctx) {
  if (!ctx.wildActive || a.mode === MODE.retreat) return retreat(w, a, ctx);
  if (ctx.wildBlock.has(a.at)) return escape(w, a, ctx.wildBlock);
  const tgt = targetOf(w, a) || pickWildTarget(w, a);
  if (!tgt) return retreat(w, a, ctx);   // ไม่มีเหยื่อ (คนเก็บของป่า/คอก) = กลับถิ่น · ไม่ยืนเฝ้าข้างหมู่บ้านให้คนหลบอยู่ที่กองไฟทั้งวัน
  return chase(w, a, tgt, ctx.wildBlock);
}

// ---------- คนป่า ----------
/** คนที่ตื่นอยู่และอยู่ในระยะ territoryRadius + RAID_REACH จากค่าย ใกล้คนป่าที่สุด · ไม่มี = null */
function pickRaidVictim(w, a) {
  const reach = UNITS.wild_tribe.territoryRadius + RAID_REACH;
  const cand = w.people.filter((p) => awake(p) && distIdx(w, w.tribe.camp, p.at) <= reach).sort((x, y) => distIdx(w, a.at, x.at) - distIdx(w, a.at, y.at) || x.id - y.id);
  if (!cand.length) return null;
  setTarget(a, 'person', cand[0].id);
  return targetOf(w, a);
}

function actTribe(w, a, ctx) {
  if (w.tribe.relation !== HOSTILE) return wanderAround(w, a, w.tribe.camp, UNITS.wild_tribe.territoryRadius, ctx.walls);
  const tgt = targetOf(w, a) || pickRaidVictim(w, a);
  if (tgt) return chase(w, a, tgt, ctx.walls);
  return wanderAround(w, a, w.tribe.camp, UNITS.wild_tribe.territoryRadius, ctx.walls);
}

/** ยั่วยุคนป่า (ครั้งเดียว) : มีคนตัดต้นไม้ในถิ่นวันนี้ หรือมีป้อมหน้าด่าน (แม้ยังสร้างไม่เสร็จ) ใกล้ถิ่นภายใน OUTPOST_NEAR ช่องนอกรัศมี */
function checkProvoked(w) {
  const camp = w.tribe.camp, radius = UNITS.wild_tribe.territoryRadius;
  if (camp === null || w.tribe.relation !== NEUTRAL) return;
  const today = clockOf(w).dayIndex, cuts = Object.entries(w.nature ? natureOf(w).regrow : {}).filter(([, day]) => day === today);
  const cutIn = cuts.some(([tile]) => distIdx(w, camp, Number(tile)) <= radius);
  const nearPost = w.sites.some((s) => s.type === 'outpost' && !s.cancelled && distIdx(w, camp, s.tile) <= radius + OUTPOST_NEAR);
  if (!cutIn && !nearPost) return;
  w.tribe.relation = HOSTILE;
  w.history.push({ tick: w.tick, type: 'tribe_hostile', cause: cutIn ? 'cut_in_territory' : 'outpost_near' });
}

// ---------- ของกำนัลและการผูกมิตร ----------
/** คำสั่ง gift : ตั้งคำสั่งส่ง tribeBefriendCostOf ให้ค่ายคนป่า (คนแบกไปส่งจริง) · ไม่มีค่าย/เป็นมิตรแล้ว/มีคำสั่งค้าง/ของในคลังไม่พอ = ปฏิเสธ */
export function giftCommand(w) {
  const cost = tribeBefriendCostOf(w);
  if (w.tribe.camp === null) return { ok: false, reason: 'no_tribe' };
  if (w.tribe.relation === FRIENDLY) return { ok: false, reason: 'already_friendly' };
  if (w.gift) return { ok: false, reason: 'in_progress' };
  if (Object.entries(cost).some(([res, n]) => storedOf(w, res) < n)) return { ok: false, reason: 'not_enough' };
  w.gift = { need: { ...cost }, given: {} };
  return { ok: true };
}

/** ของกำนัลครบ : เป็นมิตร · คนย้ายเข้า befriendReward.migrants คนเกิดที่ค่ายแล้วเดินเข้ามา · เปิดหมอกรอบค่าย revealRadius */
function befriend(w) {
  const reward = UNITS.wild_tribe.befriendReward;
  w.tribe.relation = FRIENDLY;
  w.gift = null;
  for (const a of w.animals) if (a.type === CREATURE.tribe) { a.target = null; halt(a); }
  revealAround(w, w.tribe.camp, reward.revealRadius);
  spawnMigrants(w, reward.migrants, w.tribe.camp);
  w.history.push({ tick: w.tick, type: 'befriend' });
}

const giftComplete = (w) => !!w.gift && Object.entries(w.gift.need).every(([res, n]) => (w.gift.given[res] || 0) >= n);

// ---------- โจร ----------
const wealthOf = (wOrSite) => (isPathB(wOrSite) ? PATH_B.wealth : THREATS.wealth);
/** คะแนนทรัพย์ของหมู่บ้าน = ของในคลังคูณน้ำหนักต่อชนิด (THREATS.wealth หรือ PATH_B.wealth · อาหารทุก 10 หน่วยนับ foodPer10) */
export function wealthScore(w) {
  const W = wealthOf(w);
  const goods = Object.entries(W).filter(([res]) => res !== 'foodPer10').reduce((sum, [res, weight]) => sum + storedOf(w, res) * weight, 0);
  return goods + Math.floor(storedOf(w, FOOD) / 10) * W.foodPer10;
}

/** ของที่ควรขโมยจากไซต์ : ชนิดที่ทรัพย์มีน้ำหนักมากสุดที่ว่างอยู่ (อาหารนับ foodPer10 ÷ 10) · ไม่มี = null */
function bestLoot(site) {
  const W = wealthOf(site), weight = (res) => (res === FOOD ? W.foodPer10 / 10 : W[res] ?? 0);
  const cand = Object.keys(site.stock).filter((res) => available(site, res) > 0 && weight(res) > 0).sort((x, y) => weight(y) - weight(x) || (x < y ? -1 : 1));
  return cand[0] || null;
}

/** ไซต์ที่โจรจะปล้น : อาคารเป้าหมาย (UNITS.bandits.targets) ที่เสร็จแล้วและมีของ ใกล้โจรที่สุด · ไม่มี = คลังใดก็ได้ที่มีของ · ไม่มีเลย = null */
function pickLootSite(w, a) {
  const T = UNITS.bandits.targets, ok = (s) => isDone(s) && !s.cancelled && bestLoot(s) !== null;
  const order = (x, y) => distIdx(w, a.at, x.tile) - distIdx(w, a.at, y.tile) || x.id - y.id;
  const direct = w.sites.filter((s) => T.includes(s.type) && ok(s)).sort(order);
  return direct[0] || w.sites.filter((s) => siteDef(s).storageCap && ok(s)).sort(order)[0] || null;
}

function grab(w, a, site) {
  const res = bestLoot(site);
  if (res) {
    const n = Math.min(UNITS.bandits.stealAmount, available(site, res));
    bump(site.stock, res, -n);
    a.carry = { res, n };
    w.history.push({ tick: w.tick, type: 'theft', res, n, site: site.id });
  }
  a.mode = MODE.flee;
  a.target = null;
}

/** โจรหนีออกแผนที่ถึงขอบแล้ว : ของที่แบกหายไป (ledger.lost) */
function escapeMap(w, a) {
  if (a.carry) {
    ledgerAdd(w, a.carry.res, 'lost', a.carry.n);
    w.history.push({ tick: w.tick, type: 'escaped', res: a.carry.res, n: a.carry.n });
    a.carry = null;
  }
  a.gone = true;
}

function actBandit(w, a, ctx) {
  if (a.mode === MODE.flee) return goTo(w, a, a.home, ctx.walls) ? escapeMap(w, a) : undefined;
  if (a.mode === MODE.steal) {
    if (a.wait > 0) return halt(a);
    const site = targetOf(w, a);
    return site ? grab(w, a, site.site) : (a.mode = MODE.flee);
  }
  const loot = targetOf(w, a) ? { id: a.target.id } : pickLootSite(w, a);
  if (!loot) return (a.mode = MODE.flee);
  setTarget(a, 'site', loot.id);
  const tgt = targetOf(w, a);
  if (!goTo(w, a, tgt.tile, ctx.walls)) return undefined;
  a.mode = MODE.steal;
  a.wait = STEAL_TICKS;
  return undefined;
}

/** เช้า : โจรมาเมื่อ year ≥ minYear และคะแนนทรัพย์ ≥ minWealthScore (ครั้งละหนึ่งกลุ่ม) แล้วสุ่มตาม raidChancePerSeason (ต่อฤดู → ต่อวัน) · เกิดที่ขอบแผนที่ที่เดินเข้าหมู่บ้านได้ */
function rollRaid(w) {
  const C = UNITS.bandits.spawnCondition, B = THREATS.bandits;
  if (clockOf(w).year < C.minYear || wealthScore(w) < C.minWealthScore || w.animals.some((a) => a.type === CREATURE.bandit)) return;
  if (rand(w, THREAT_STREAM) >= perDay(B.raidChancePerSeason, w)) return;
  const at = pickEdge(w, THREAT_STREAM);
  if (at === null) return;
  const n = randInt(w, B.party[0], B.party[1], THREAT_STREAM);
  for (let i = 0; i < n; i++) w.animals.push(makeCreature(w, CREATURE.bandit, at, DEF_OF.bandit));
  w.history.push({ tick: w.tick, type: 'raid', n, tile: at });
}

// ---------- หอกและนักรบ ----------
/** หยิบหอกที่ดีที่สุดที่มีในหมู่บ้านให้นักรบ (ตัดจากกอง · ledger.used) · ไม่มี = null */
function takeWeapon(w) {
  for (const res of WEAPONS) {
    const site = w.sites.find((s) => isDone(s) && !s.cancelled && available(s, res) >= 1);
    if (site) { consumeAt(w, site, res, 1, 'used'); return res; }
  }
  return null;
}

/** เช้า (หลังแบ่งอาชีพ) : นักรบที่ยังไม่มีหอกหยิบหอก (หอกสำริดก่อน) */
export function armWarriors(w) {
  for (const p of w.people) {
    if (p.role !== 'warrior') continue;
    if (!p.weapon) p.weapon = takeWeapon(w);
    else if (p.weapon !== BRONZE_SPEAR && w.sites.some((s) => isDone(s) && !s.cancelled && available(s, BRONZE_SPEAR) >= 1)) p.weapon = takeWeapon(w);   // หอกสำริดจากโรงตีอาวุธ : เปลี่ยนจากหอกไม้
  }
}

/** เช้า : ป้อมยามที่เสร็จแล้วสั่งทำหอกไม้ให้ครบนักรบที่ยังไม่มีหอก (หักหอกที่มีอยู่ในกองแล้ว) */
function orderSpears(w) {
  const unarmed = w.people.filter((p) => p.role === 'warrior' && !p.weapon).length;
  const stocked = w.sites.reduce((n, s) => n + WEAPONS.reduce((m, res) => m + (s.stock[res] || 0), 0), 0);
  const site = w.sites.find((s) => RECIPES.spear_wood.at.includes(s.type) && isDone(s) && !s.cancelled && !s.prod.order);
  if (site && unarmed - stocked > 0) site.prod.order = { recipe: 'spear_wood', n: unarmed - stocked };
  orderBronze(w);
}

/** เช้า : โรงตีอาวุธที่เสร็จแล้วรับใบสั่งหอกสำริดให้ครบนักรบที่ยังไม่มีหอกสำริด (หักที่มีในกองแล้ว · ไม่เกินสำริดในคลัง) */
function orderBronze(w) {
  const lacking = w.people.filter((p) => p.role === 'warrior' && p.weapon !== BRONZE_SPEAR).length;
  const stocked = w.sites.reduce((n, s) => n + (s.stock[BRONZE_SPEAR] || 0), 0);
  const forge = w.sites.find((s) => RECIPES[BRONZE_SPEAR].at.includes(s.type) && isDone(s) && !s.cancelled && !s.prod.order);
  const n = Math.min(lacking - stocked, storedOf(w, 'bronze'));
  if (forge && n > 0) forge.prod.order = { recipe: BRONZE_SPEAR, n };
}

/** งานประจำเช้า (ก่อนแบ่งอาชีพ) : โจรมาปล้น · สั่งทำหอก */
export function dailyThreats(w) {
  rollRaid(w);
  orderSpears(w);
}

// ---------- การสู้ ----------
const PEN_LOSS_GAP = (THREATS.wildlife.penLossGapHours * 60) / GAME_META.minutesPerTick;
const isWild = (a) => DEF_OF[a.type] === 'wildlife';
const hostileAtk = (a) => UNITS[DEF_OF[a.type]].atk;
function warriorDamage(p) {
  const W = UNITS.warrior;
  if (p.weapon === 'spear_brz') return W.atkBronze;
  return p.weapon === 'spear_wood' ? W.atkBase : W.atkBase * COMBAT.unarmedMult;
}

const adjacentPeople = (w, a) => w.people.filter((p) => awake(p) && distIdx(w, a.at, p.at) <= 1);

/** ศัตรูตีคนที่ติดกัน 1 คน (เป้าเดิมก่อน ไม่งั้น hp ต่ำสุด) · สัตว์ป่าที่ติดคอกที่เป็นเป้า = กินสัตว์ในคอก 1 ตัวแล้วถอย (คอกที่เพิ่งเสียสัตว์ในช่วง penLossGapHours : ถอยโดยไม่ได้กิน · s.lossAt = tick ที่เสียล่าสุด) */
function hostileStrike(w, a) {
  if (a.mode === MODE.retreat || a.mode === MODE.flee) return;
  const near = adjacentPeople(w, a).sort((x, y) => (a.target && a.target.id === y.id) - (a.target && a.target.id === x.id) || x.hp - y.hp || x.id - y.id);
  if (near.length) {
    near[0].hp -= hostileAtk(a);
    if (near[0].hp <= 0) { die(w, near[0], CAUSE_OF[a.type]); if (isWild(a)) a.mode = MODE.retreat; }
    return;
  }
  const pen = a.target && a.target.kind === 'site' && a.type !== CREATURE.bandit ? w.sites.find((s) => s.id === a.target.id) : null;
  if (!pen || pen.herd <= 0 || distIdx(w, a.at, pen.tile) > 1) return;
  a.mode = MODE.retreat;
  if (w.tick - (pen.lossAt ?? -Infinity) < PEN_LOSS_GAP) return;
  pen.herd -= 1;
  pen.lossAt = w.tick;
  w.history.push({ tick: w.tick, type: 'livestock_lost', site: pen.id });
}

/** นักรบตีศัตรูที่ติดกัน 1 ตัว (hp ต่ำสุดก่อน) */
function warriorStrike(w, p) {
  const foes = foesOf(w).filter((a) => !a.gone && distIdx(w, p.at, a.at) <= 1).sort((x, y) => x.hp - y.hp || x.id - y.id);
  if (!foes.length) return;
  foes[0].hp -= warriorDamage(p);
  if (foes[0].hp <= 0) slay(w, foes[0]);
  else if (isWild(foes[0]) && foes[0].hp < UNITS.wildlife.hp * WILD_RETREAT_BELOW) foes[0].mode = MODE.retreat;
}

/** ทุก COMBAT.roundMin นาที : ศัตรูทุกตัวตี แล้วนักรบที่ยังอยู่ตีกลับ */
function fightRound(w) {
  for (const a of foesOf(w)) if (!a.gone) hostileStrike(w, a);
  for (const p of [...w.people]) if (p.role === 'warrior' && awake(p)) warriorStrike(w, p);
}

// ---------- คนหนีภัย (agents.js เรียกตอนตัดสินใจเดิน) ----------
/** ศัตรูที่กำลังจากไป (สัตว์ถอยกลับถิ่น โจรหนีออกแผนที่) ไม่ไล่ใคร : คนไม่ต้องวิ่งหนี */
export const menacing = (a) => a.mode !== CREATURE_MODE.retreat && a.mode !== CREATURE_MODE.flee;

/** ศัตรูที่เป็นภัยตอนนี้ : สัตว์ป่า โจร และคนป่าเมื่อเป็นศัตรู */
export const foesOf = (w) => w.animals.filter((a) => a.type !== CREATURE.tribe || w.tribe.relation === 'hostile');

/** ที่หลบภัย : ป้อมยาม ป้อมหน้าด่าน และกองไฟที่ติดอยู่ (idx ช่อง) · shelters = ที่หลบที่เป็นอาคาร (เข้าไปข้างในได้ · กองไฟไม่ใช่) */
export function refugeTiles(w) {
  const live = (s) => isDone(s) && !s.cancelled, shelters = new Set([...w.sites.filter((s) => live(s) && ['watchtower', 'outpost'].includes(s.type)).map((s) => s.tile)]);
  const fires = w.sites.filter((s) => live(s) && isFireSite(s) && s.lit).map((s) => s.tile);
  return { tiles: [...new Set([...shelters, ...fires])], shelters };
}

/** ศัตรูที่ใกล้ช่อง at ที่สุด : { foe, d } (ระยะเท่ากันเอา id ต่ำ) */
function nearestFoe(w, at, foes) {
  let best = { foe: null, d: Infinity };
  for (const foe of foes) {
    const d = hexDist(tileAtIdx(w, at), tileAtIdx(w, foe.at));
    if (d < best.d) best = { foe, d };
  }
  return best;
}

/** ก้าวเดียวที่ไกลจากศัตรูที่สุด (ช่องเดินได้ ไม่มีอาคาร) · ไม่มี = อยู่ที่เดิม */
function stepAway(w, p, foe) {
  let best = p.at, bestD = hexDist(tileAtIdx(w, p.at), tileAtIdx(w, foe.at));
  for (let e = 0; e < 6; e++) {
    const n = neighbor(w.map, tileAtIdx(w, p.at), e);
    if (!n || !isWalkable(w, n) || hasSite(w, n) || !canStep(w, tileAtIdx(w, p.at), n)) continue;
    const d = hexDist(n, tileAtIdx(w, foe.at));
    if (d > bestD || (d === bestD && best !== p.at && n.idx < best)) { best = n.idx; bestD = d; }
  }
  return best;
}

/** คนที่ไม่ใช่นักรบเห็นศัตรูในระยะ COMBAT.fleeRadius → วิ่งไปที่หลบภัยที่ไกลจากศัตรูกว่าที่ยืนอยู่ (ใกล้ตัวที่สุด) · ถึงที่หลบแล้วอยู่ต่อ (อาคาร = เข้าไปข้างใน ศัตรูไม่ตี) · ไม่มีที่หลบ = ก้าวหนี · ไม่ต้องหนี = null */
export function fleeIntent(w, p, ctx) {
  if (!ctx.foes.length || p.role === 'warrior' || p.state === 'sleep') return null;
  const { foe, d } = nearestFoe(w, p.at, ctx.foes);
  if (d > COMBAT.fleeRadius) return null;
  if (ctx.refuges.includes(p.at)) return { tile: p.at, rest: ctx.shelters.has(p.at) ? 'inside' : 'stand', flee: true };
  const away = ctx.refuges.filter((r) => hexDist(tileAtIdx(w, r), tileAtIdx(w, foe.at)) > d)
    .sort((a, b) => hexDist(tileAtIdx(w, p.at), tileAtIdx(w, a)) - hexDist(tileAtIdx(w, p.at), tileAtIdx(w, b)) || a - b);
  return { tile: away.length ? away[0] : stepAway(w, p, foe), rest: 'stand', flee: true };
}

// ---------- ของกำนัลคนป่า ----------
const giftInflight = (w, res) => w.people.reduce((n, p) => n + (p.job && p.job.kind === 'gift' && p.job.res === res ? p.job.n : 0), 0);

/** ของกำนัลที่ยังต้องส่งอีก : [[res, n]] = ที่ต้องมี − ที่ส่งถึงแล้ว − ที่คนกำลังแบกไป · ไม่มีคำสั่ง = [] */
export function giftOutstanding(w) {
  if (!w.gift) return [];
  return Object.entries(w.gift.need).map(([res, n]) => [res, n - (w.gift.given[res] || 0) - giftInflight(w, res)]).filter(([, n]) => n > 0);
}

/** รับของกำนัลจากคลังที่ใกล้ (จองไว้) ไปส่งค่ายคนป่า → งาน gift · ไม่มีคำสั่ง/ของ/ทางไป = null */
export function pickGift(w, p) {
  if (!w.gift || w.tribe.camp === null || !findRoute(w, p.at, w.tribe.camp, p)) return null;
  for (const [res, left] of giftOutstanding(w)) {
    for (let n = Math.min(left, carryLimit(res, carryCapOf(p))); n >= 1; n--) {
      const src = findSource(w, res, p.at, n);
      if (src && reserve(src, res, n)) return { kind: 'gift', res, n, from: src.id, leg: 0 };
    }
  }
  return null;
}

/** ถึงค่าย : ของกลายเป็นของกำนัล (ledger.used) นับเข้า w.gift.given */
export function giveGift(w, p, j) {
  w.gift.given[j.res] = (w.gift.given[j.res] || 0) + p.carry.n;
  ledgerAdd(w, j.res, 'used', p.carry.n);
  p.carry = null;
  endJob(p);
}

/** ส่งของกำนัลไม่ได้ (ค่ายไปไม่ถึง/คำสั่งหมดแล้ว) : เปลี่ยนเป็นงานขนกลับคลัง (ไม่มีที่ว่าง = ถือไว้รอ) */
export function returnGift(w, p, j) {
  const sink = findSink(w, j.res, p.at, j.n);
  p.job = { kind: 'haul', res: j.res, n: j.n, from: null, to: sink && reserveRoom(sink, j.res, j.n) ? sink.id : null, leg: 1 };
}

export function syncGift(w, p, j, behavior) {
  if (j.leg === 1) return w.gift ? undefined : returnGift(w, p, j);
  if (behavior !== 'WORK' || !w.gift || !siteById(w, j.from)) releaseJob(w, p);
  return undefined;
}

// ---------- รวมทุก tick ----------
const ACT = Object.freeze({ wolf: actWild, boar: actWild, tribe: actTribe, bandit: actBandit });

/** ทุก tick : ยั่วยุคนป่า · ของกำนัลครบ = ผูกมิตร · ต้นคืนสัตว์ป่าออกหากิน · สัตว์ป่า คนป่า โจรทำตามโหมด · ผลัดกันสู้ทุก ROUND_TICKS tick */
export function stepThreats(w) {
  const ctx = threatCtx(w);
  checkProvoked(w);
  if (giftComplete(w)) befriend(w);
  if (ctx.clock.minute === NIGHT_PHASE.from) rollWildlife(w, ctx);
  for (const a of [...w.animals]) {
    if (!a.route.length && a.wait > 0) a.wait -= 1;
    if (!a.gone) ACT[a.type](w, a, ctx);
  }
  if (w.tick % ROUND_TICKS === 0) fightRound(w);
  if (w.animals.some((a) => a.gone)) w.animals = w.animals.filter((a) => !a.gone);
}
