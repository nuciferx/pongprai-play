// hazards.js — ความเป็นอยู่ของคน (DESIGN 8 "ความเป็นอยู่" · ใบ D3) : มื้อเย็น · จัดบ้านตามครอบครัว · หนาว · หมอยา · ตาย
// Pure JS : 0 DOM · ไม่สุ่ม · ตัวเลขมาจาก gameDb.js (NEEDS · LIFE_STAGES · BUILDINGS · SEASONS) · ลงมือผ่านฟังก์ชัน consumeAt/consumeStored ของ sites.js เพื่อให้ ledger (I1) ตรง
// งานรายเช้า dailyNeeds ประเมิน "เมื่อวาน/คืนที่ผ่านมา" · stepMeals ทำทุก tick ตอนคนนั่งล้อมกองไฟ · ฤดู (ใบ E1) : dailyWeather (น้ำท่วม) + ขาดน้ำในฤดูแล้งใน dailyNeeds · ชีวิต (ใบ E2) : dailyLife (โต แก่ ตายด้วยอายุ เกิด ย้ายเข้า) + stepTeaching (เด็กเรียนรู้ที่กองไฟ) · สัตว์ป่า ฯลฯ รอใบ E3
import {
  BIOME_TILES, BUILD, BUILDINGS, CAMP, COMBAT, CREATURE_MODE, DAILY_PHASES, EXPOSURE, GAME_META, LIFE, LIFE_STAGES, MOVE, NEEDS, RECIPES, SEASONS, START, THREATS, TORCH, UNITS,
} from './gameDb.js';
import { addStep, canStep, clearRouteCache, findRoute, findRouteAvoiding, hasSite, hexDist, isWalkable, neighbor, revealAround, stepCost } from './map.js';
import { CREATURE, THREAT_STREAM, ageOf, clockOf, lifeStageOf, makeCreature, makePerson, rand, randInt } from './state.js';
import { behaviorOf, foesOf, removePerson } from './agents.js';
import { available, bump, consumeAt, consumeStored, deliver, findSink, isDone, ledgerAdd, natureOf, retireIfEmpty, roomFor, storedOf } from './sites.js';

const EPS = 1e-9;
const FOOD = 'food', HERB = 'herb', HIDE = 'hide', POTTERY = 'pottery', WINTER = 'winter', BRONZE_SPEAR = 'spear_brz';
const HAZARD = Object.freeze({ drought: 'drought', flood: 'flood', cold: 'cold' });
const WAKE_MIN = DAILY_PHASES.find((p) => p.behavior === 'HOME').from;
const BEHAVIOR_HOME = 'HOME', POSE_SIT = 'sit', POSE_WALK = 'walk';
/** ค่าที่ไม่อยู่ใน gameDb : คนไข้คือคนที่ hp ต่ำกว่าสัดส่วนนี้ของ hp เต็ม · หมอยาหนึ่งคนรักษาได้กี่คนต่อเช้า · ระยะ (ช่อง) จากจุดรวมที่ถือว่านั่งล้อมกองไฟ */
const PATIENT_BELOW = 0.5, PATIENTS_PER_HEALER = 2, CIRCLE_RADIUS = 1;
const ROLE_HEALER = 'healer';
export const DEATH_CAUSE = Object.freeze({ hunger: 'hunger', cold: 'cold', thirst: 'thirst', age: 'age', illness: 'illness', wildlife: 'wildlife', tribe: 'tribe', bandit: 'bandit' });

const siteById = (w, id) => w.sites.find((s) => s.id === id) || null;
const doneSites = (w, type) => w.sites.filter((s) => s.type === type && isDone(s) && !s.cancelled);
const maxHpOf = (w, p) => LIFE_STAGES[lifeStageOf(w, p)].hp;
const hubOf = (w) => w.sites.find((s) => s.type === START.hub);
/** จุดรวมของหมู่บ้าน : กองไฟที่เสร็จแล้ว (ตัวแรก) ไม่มี = ถ้ำ */
const gatherSite = (w) => doneSites(w, 'campfire')[0] || hubOf(w);

// ====================== มื้อเย็น ======================
/** หน่วยอาหารที่คนทั้งหมู่บ้านต้องกินต่อวัน (ปัดขึ้น) · ใช้ตั้งเป้าอาหารที่กองไฟ */
const mealsNeeded = (w) => Math.ceil(w.people.reduce((sum, p) => sum + LIFE_STAGES[lifeStageOf(w, p)].mealsPerDay, 0) - EPS);

/** เริ่มคิดมื้อของวันนี้ : บวกมื้อของวัยเข้าหนี้ แล้วแยกส่วนที่เป็นหน่วยเต็มออกมาเป็นสิ่งที่ต้องจ่ายวันนี้ (เศษเก็บไว้ทบวันหน้า) */
function openMeal(w, p, day) {
  p.mealDay = day;
  p.mealDebt += LIFE_STAGES[lifeStageOf(w, p)].mealsPerDay;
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
const hasAnyFood = (w, fire) => [...(fire ? [fire] : []), ...w.sites.filter((s) => isDone(s) && !s.cancelled && BUILDINGS[s.type].storageCap)].some((s) => available(s, FOOD) >= 1);

function eatMeal(w, p, day, fire, hub) {
  if (p.mealDay !== day) openMeal(w, p, day);
  if (p.mealDue > 0) p.mealDue -= p.state === STATE_INSIDE ? consumeStored(w, FOOD, p.mealDue, p.at, 'eaten') : eatUp(w, p, fire, hub);
  if (p.mealDue > 0 || (!p.mealWhole && !hasAnyFood(w, fire))) return;
  p.fedDay = day;
}

/** สถานะคนที่หลบภัยอยู่ในอาคาร (agents.js fleeIntent rest 'inside') */
const STATE_INSIDE = 'inside';

/** อยู่ที่บ้านแล้ว (H17) : ยืนที่เตียงของตน หรือ (ไม่มีเตียง / เด็ก / ผู้สูงอายุ) อยู่ในวงจุดรวม · ไม่ได้เดินและไม่มีงานในมือ */
function isHomeNow(w, p, spot) {
  if (p.job || p.state === POSE_WALK) return false;
  const bed = p.home !== null ? siteById(w, p.home) : null, tiles = w.map.tiles;
  return (bed !== null && p.at === bed.tile) || hexDist(tiles[p.at], tiles[spot.tile]) <= CIRCLE_RADIUS;
}

/** ทุก tick : คนที่ถึงบ้านแล้วและยังไม่ได้กินวันนี้ กินที่นั่น (ไม่ใช่ช่วงตื่นเช้า · ได้ไม่ครบ = ลองใหม่ tick ถัดไป)
 *  บ้านไม่มีคลังของตัวเอง = ใช้กองไฟที่เสร็จ แล้วกองของติดตัวหรือคลังที่ใกล้ที่สุด (consumeStored เลือกที่ใกล้ตำแหน่งคนกิน) */
export function stepMeals(w) {
  const c = clockOf(w), day = c.minute < WAKE_MIN ? c.dayIndex - 1 : c.dayIndex, spot = gatherSite(w), fire = doneSites(w, 'campfire')[0] || null;   // หลังเที่ยงคืนยังนับเป็นวันเดิมจนถึงเช้า (ไม่กินซ้ำ · ผลวัน D ประเมินเช้า D+1)
  if (!spot) return;
  for (const p of w.people) {
    if (p.fedDay === day || behaviorOf(w, p) === BEHAVIOR_HOME) continue;
    if (p.state === STATE_INSIDE || isHomeNow(w, p, spot)) eatMeal(w, p, day, fire, hubOf(w));   // หลบภัยอยู่ในอาคาร = กินจากคลังที่ใกล้ที่หลบ
  }
}

// ====================== บ้านและผ้าห่ม ======================
/** บ้านที่ใช้ได้ : เสร็จแล้ว ไม่ถูกยกเลิก มีเตียง */
const bedSites = (w) => w.sites.filter((s) => isDone(s) && !s.cancelled && BUILDINGS[s.type].beds);
const residentsOf = (w, site) => w.people.filter((p) => p.home === site.id);

/** เตียงว่างของทุกบ้าน : Map siteId → จำนวน */
function freeBeds(w) {
  const free = new Map();
  for (const s of bedSites(w)) free.set(s.id, BUILDINGS[s.type].beds - residentsOf(w, s).length);
  return free;
}

const familiesOf = (w) => {
  const by = new Map();
  for (const p of w.people) by.set(p.family, [...(by.get(p.family) || []), p]);
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([, members]) => members);
};

/** บ้านที่รับทั้งครอบครัวได้ (เตียงว่าง + เตียงที่สมาชิกครอบครัวถืออยู่แล้วที่บ้านนั้น) · เลือกบ้านที่มีสมาชิกอยู่มากสุด แล้วพอดีตัวที่สุด แล้ว id */
function fitFor(w, family, free) {
  let best = null;
  for (const s of bedSites(w)) {
    const mine = family.filter((p) => p.home === s.id).length, room = free.get(s.id) + mine, slack = room - family.length;
    if (slack < 0) continue;
    if (!best || mine > best.mine || (mine === best.mine && slack < best.slack)) best = { site: s, mine, slack };
  }
  return best && best.site;
}

function moveFamily(free, family, site) {
  for (const p of family) if (p.home !== null && p.home !== site.id && free.has(p.home)) free.set(p.home, free.get(p.home) + 1);
  for (const p of family) {
    if (p.home !== site.id) free.set(site.id, free.get(site.id) - 1);
    p.home = site.id;
  }
}

/** เตียงที่เหลือหลังจัดครอบครัวแล้ว : คนที่ยังไม่มีเตียงเข้านอนก่อนคนละเตียง (ผู้สูงอายุ เด็ก ผู้ใหญ่ ตามลำดับ) */
function fillLeftoverBeds(w, free) {
  const rank = { elder: 0, child: 1, adult: 2 };
  const left = w.people.filter((p) => p.home === null).sort((a, b) => rank[lifeStageOf(w, a)] - rank[lifeStageOf(w, b)] || a.id - b.id);
  for (const s of bedSites(w)) {
    while (free.get(s.id) > 0 && left.length) { left.shift().home = s.id; free.set(s.id, free.get(s.id) - 1); }
  }
}

/** จัดบ้านทุกเช้า (เรียกก่อนแบ่งอาชีพ) : เตียงอาคารที่หายไปคืนเจ้าของ · ครอบครัวที่มีสมาชิกไร้เตียงย้ายเข้าบ้านเดียวกันทั้งครอบครัว (พร้อมกัน) · เตียงที่ยังว่างให้คนไร้เตียงตามลำดับ */
export function assignHomes(w) {
  const valid = new Set(bedSites(w).map((s) => s.id));
  for (const p of w.people) if (p.home !== null && !valid.has(p.home)) p.home = null;
  const free = freeBeds(w);
  if (![...free.values()].some((n) => n > 0) || w.people.every((p) => p.home !== null)) return;
  for (const family of familiesOf(w)) {
    if (family.every((p) => p.home !== null)) continue;
    const site = fitFor(w, family, free);
    if (site) moveFamily(free, family, site);
  }
  fillLeftoverBeds(w, free);
}

/** วางผ้าห่ม : บ้านที่มี hide ใน stock และยังไม่มีผ้าห่ม ใช้ hide 1 ผืน (ลง ledger.used) เป็น site.blankets = 1 */
function layBlankets(w) {
  for (const s of bedSites(w)) {
    if (s.blankets > 0 || !(s.stock[HIDE] >= 1) || BUILDINGS[s.type].storageCap) continue;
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
    const r = BUILDINGS[s.type].warmRadius;
    return r !== undefined && isDone(s) && !s.cancelled && s.lit && hexDist(at, w.map.tiles[s.tile]) <= r;
  }) || (w.camps || []).some((c) => hexDist(at, w.map.tiles[c.tile]) <= CAMP.warmRadius);
}

/** ที่นอนของคน : บ้านที่ได้เตียง ไม่มี = null (นอนข้างกองไฟหรือที่กองของ) */
const bedOf = (w, p) => (p.home === null ? null : siteById(w, p.home));

/** hp ที่เสียจากคืนฤดูหนาวที่ผ่านมา : มีเตียงและอุ่น (รัศมีอุ่น หรือบ้านมีผ้าห่ม) = 0 · มีเตียงแต่ไม่อุ่น = bedOutsideWarm · ไม่มีเตียง = bedOutsideWarm ถ้านอนในรัศมีอุ่น ไม่งั้น noBed */
function coldLoss(w, p) {
  const bed = bedOf(w, p), tile = bed ? bed.tile : p.at;   // ไม่มีเตียง = ที่ที่ตื่นขึ้นมา
  const warm = isWarmTile(w, tile) || (bed !== null && bed.blankets > 0), loss = NEEDS.coldHpPerNight;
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
    if (p.state !== 'sleep') continue;
    exposureNight(w, p);
    if (p.hp <= 0) die(w, p, DEATH_CAUSE.cold);
  }
}

// ====================== ตัวตนรายเช้า ======================
/** หนึ่งคนหนึ่งเช้า : หิว (hungryDays hp) · หนาว (ถ้าฤดูของเมื่อวานคือหนาว) · ขาดน้ำ (ฤดูแล้งที่โอ่งไม่พอ) · ได้กินและไม่หนาวและไม่ขาดน้ำ = ฟื้น healHpPerDay · คืนสาเหตุที่ทำให้เสีย hp มากสุด (เท่ากัน : หิว หนาว ขาดน้ำ) หรือ null */
function bodyDay(w, p, yesterday, env) {
  const fed = p.fedDay === yesterday, hunger = fed ? 0 : NEEDS.hungerHpPerDay, cold = env.winter ? coldLoss(w, p) : 0;
  const thirst = env.thirsty ? NEEDS.thirstHpPerDay : 0;
  p.hungryDays = fed ? 0 : p.hungryDays + 1;
  p.hp -= hunger + cold + thirst;
  if (fed && cold === 0 && thirst === 0 && !p.outLast) p.hp = Math.min(maxHpOf(w, p), p.hp + NEEDS.healHpPerDay);
  const worst = [[DEATH_CAUSE.hunger, hunger], [DEATH_CAUSE.cold, cold], [DEATH_CAUSE.thirst, thirst]].reduce((best, x) => (x[1] > best[1] ? x : best));
  return worst[1] > 0 ? worst[0] : null;
}

/** ตาย : เอาออกจากโลก (ปล่อยงานและการจอง) แล้วจดสาเหตุลง history */
function die(w, p, cause) {
  w.history.push({ tick: w.tick, type: 'death', id: p.id, cause });
  removePerson(w, p.id);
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
  const meals = mealsNeeded(w);
  for (const s of doneSites(w, 'campfire')) s.prod.meal = meals;
  layBlankets(w);
  if (w.tick < GAME_META.ticksPerDay) return;
  const yesterday = clockOf(w).dayIndex - 1, past = seasonOf(w.tick - GAME_META.ticksPerDay);
  const env = { winter: past.id === WINTER, thirsty: past.hazard === HAZARD.drought && waterShort(w, past) };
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
export const waterShort = (w, season = seasonOf(w)) => storedOf(w, POTTERY) < season.potteryPerPop * w.people.length - EPS;

/** อากาศของวันนี้ที่ render ใช้ : ฤดูฝน = ฝนตก · ฤดูหนาว = หิมะ · ฤดูแล้ง = drought · flooded = ช่องที่ท่วมอยู่ (เฉพาะในฤดูฝน) */
export function weatherToday(w) {
  const hazard = seasonOf(w).hazard, flooded = hazard === HAZARD.flood ? w.weather.flooded : [];
  return { rain: hazard === HAZARD.flood, flood: flooded.length > 0, snow: hazard === HAZARD.cold, drought: hazard === HAZARD.drought, flooded };
}

/** ช่องที่ท่วมเช้านี้ (idx เรียงตามช่อง) : ช่องชนิดของ floodBiomes แต่ละช่องสุ่มผ่าน rand(w) ตาม chance */
export function rollFlood(w, season, chance = FLOOD_CHANCE) {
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

/** อาคารที่เสร็จแล้วเสียหาย : ถอยกลับขั้น finishing (ต้องขนวัสดุของขั้นนั้นและลงแรงซ่อมเหมือนงานก่อสร้างปกติ) · ไฟดับ · แปลงเสียพืช */
function wreck(w, s) {
  s.stage = STAGE_REPAIR;
  s.progress = 0;
  s.need = { ...BUILDINGS[s.type].cost };
  s.workers = [];
  s.lit = false;
  s.wrecked = true;
  if (BUILDINGS[s.type].climbs) clearRouteCache(w);   // นั่งร้านที่เสียหายปิดผาทันที
  if (s.type === 'farm') { s.crop = 0; s.prod.growth = 0; s.prod.tended = 0; }
  w.history.push({ tick: w.tick, type: 'flood', site: s.id, building: s.type });
}

/** น้ำท่วมช่อง flooded : อาคารที่ไม่ floodProof บนช่องนั้นเสียของใน stock · ที่เสร็จแล้วถอยกลับขั้นซ่อม */
export function applyFlood(w, flooded) {
  const wet = new Set(flooded);
  for (const s of [...w.sites]) {
    if (!wet.has(s.tile) || BUILDINGS[s.type].floodProof) continue;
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

// ====================== ชีวิต : โต แก่ เกิด ย้ายเข้า (ใบ E2 · DESIGN 9 "ชีวิต") ======================
/** ค่าที่ไม่อยู่ใน gameDb (ตั้งโดย E2 · จูนใน E5) : ลองสุ่มช่องขอบแผนที่กี่ครั้งเมื่อหาช่องที่เดินเข้าหมู่บ้านได้ · ผู้ใหญ่ในกลุ่มคนย้ายเข้า (คู่ ส่วนที่เหลือเป็นเด็ก) · วัยของทารก (ปี) */
const EDGE_TRIES = 6, MIGRANT_ADULTS = 2, NEWBORN_AGE = 0;
const STAGE = Object.freeze({ child: 'child', adult: 'adult', elder: 'elder' });

/** โอกาสต่อฤดูของ gameDb → โอกาสต่อวัน (ผลรวมทั้งฤดูเท่าเดิม) */
const perDay = (perSeason) => 1 - (1 - perSeason) ** (1 / GAME_META.daysPerSeason);

/** เปลี่ยนวัย (เด็ก → ผู้ใหญ่ → ผู้สูงอายุ) : hp คงสัดส่วนของ hp เต็มของวัยเดิม · อาชีพใหม่ของวัยนั้นเริ่มที่ LIFE.skill.start (เคยถูกสอนที่กองไฟแล้ว = LIFE.skill.taught) */
function advanceStage(w, p) {
  const now = lifeStageOf(w, p), was = p.lifeStage ?? now;
  p.lifeStage = now;
  if (was === now) return;
  p.hp = Math.max(1, Math.round((p.hp / LIFE_STAGES[was].hp) * LIFE_STAGES[now].hp));
  const base = p.taught ? LIFE.skill.taught : LIFE.skill.start;
  for (const role of LIFE_STAGES[now].canWorkRoles) if (p.skill[role] === undefined) p.skill[role] = base;
}

/** ตายตามวัย : ผู้สูงอายุ (อายุถึงเพดานของวัย = ตายแน่ · ก่อนนั้น base + perYear × ปีที่เกินเกณฑ์ ต่อฤดู) · เด็ก (childDeathChance ต่อฤดู) · คืนสาเหตุ หรือ null */
function ageDeathCause(w, p) {
  if (p.lifeStage === STAGE.child) return rand(w) < perDay(LIFE.childDeathChance) ? DEATH_CAUSE.illness : null;
  if (p.lifeStage !== STAGE.elder) return null;
  const range = LIFE_STAGES.elder.ageRange, age = ageOf(w, p);
  if (age >= range[1]) return DEATH_CAUSE.age;
  return rand(w) < perDay(LIFE.elderDeathBase + LIFE.elderDeathPerYear * (age - range[0])) ? DEATH_CAUSE.age : null;
}

/** ทารกของครอบครัวนี้ : เกิดที่บ้านของพ่อแม่ ได้เตียงในบ้านนั้น */
function bear(w, family, home) {
  const baby = makePerson(w, STAGE.child, siteById(w, home).tile, NEWBORN_AGE);
  baby.family = family[0].family;
  baby.home = home;
  w.people.push(baby);
  w.history.push({ tick: w.tick, type: 'birth', id: baby.id, family: baby.family });
}

/** ผู้ใหญ่ของครอบครัวที่มีสิทธิ์มีลูก : ≥ 2 คน ทุกคนมีเตียงและได้กินเมื่อวาน · ไม่ผ่าน = null */
function eligibleParents(w, family, yesterday) {
  const parents = family.filter((p) => lifeStageOf(w, p) === STAGE.adult);
  return parents.length >= 2 && parents.every((p) => p.home !== null && p.fedDay === yesterday) ? parents : null;
}

/** บ้านของทารก : บ้านของพ่อแม่ที่มีเตียงว่างก่อน ไม่มี = บ้านอื่นที่เตียงว่าง (ลำดับ id) · ไม่มีเตียงว่างเลย = null (assignHomes จัดครอบครัวรวมกันให้ทีหลัง) */
function babyHome(parents, free) {
  const own = parents.map((p) => p.home).find((h) => free.get(h) > 0);
  return own ?? [...free.keys()].sort((a, b) => a - b).find((h) => free.get(h) > 0) ?? null;
}

/** ทารกวันนี้ : ครอบครัวที่อิ่ม มีเตียง และมีเตียงว่างให้ลูก สุ่มผ่าน rand(w) ตาม birthChance (ต่อฤดู) · เรียงตามเลขครอบครัว (ทวนซ้ำได้) */
export function birthsToday(w, chance = LIFE.birthChance) {
  const yesterday = clockOf(w).dayIndex - 1, free = freeBeds(w);
  for (const family of familiesOf(w)) {
    const parents = eligibleParents(w, family, yesterday), home = parents ? babyHome(parents, free) : null;
    if (home === null || rand(w) >= perDay(chance)) continue;
    bear(w, family, home);
    free.set(home, free.get(home) - 1);
  }
}

// ---------- คนย้ายเข้า ----------
const totalFree = (free) => [...free.values()].reduce((n, v) => n + Math.max(0, v), 0);
const foodPerDayOf = (w) => w.people.reduce((n, p) => n + LIFE_STAGES[lifeStageOf(w, p)].mealsPerDay, 0);
/** อาหารในคลังพอกี่วัน (ไม่มีคน = 0) */
const foodDaysOf = (w) => (w.people.length ? storedOf(w, FOOD) / foodPerDayOf(w) : 0);

/** ช่องที่ขอบแผนที่ฝั่งเดียวกับจุดเริ่ม เดินได้ ไม่มีอาคาร (เรียงตาม idx) */
function edgeTiles(w) {
  const side = w.map.tiles[w.map.start.idx].side, { w: cols, h: rows } = w.map;
  return w.map.tiles.filter((t) => t.side === side && (t.x === 0 || t.y === 0 || t.y === rows - 1 || t.x === cols - 1) && isWalkable(w, t) && !hasSite(w, t));
}

/** ช่องขอบแผนที่ที่เดินเข้าถึงถ้ำได้ (สุ่ม EDGE_TRIES ครั้งผ่าน rand(w, stream)) · ไม่มี = null */
function pickEdge(w, stream = 'rs') {
  const cand = edgeTiles(w);
  for (let i = 0; i < EDGE_TRIES && cand.length; i++) {
    const t = cand[randInt(w, 0, cand.length - 1, stream)];
    if (findRoute(w, t.idx, w.map.start.idx, {})) return t.idx;
  }
  return null;
}

/** กลุ่มคนย้ายเข้าขนาด size ที่ช่อง at : คู่ผู้ใหญ่ + ที่เหลือเป็นเด็ก · ครอบครัวใหม่ · ยังไม่มีเตียง (assignHomes จัดให้ต่อ) */
function spawnMigrants(w, size, at) {
  const family = Math.max(0, ...w.people.map((p) => p.family)) + 1;
  for (let i = 0; i < size; i++) {
    const p = makePerson(w, i < MIGRANT_ADULTS ? STAGE.adult : STAGE.child, at);
    p.family = family;
    w.people.push(p);
  }
  w.history.push({ tick: w.tick, type: 'migrate', size, family, tile: at });
}

/** คนย้ายเข้าวันนี้ : มีเตียงว่างพอกลุ่มเล็กสุดและอาหารพอ minFoodDays วัน แล้วสุ่มตาม migration.chance (ต่อฤดู) · เกิดที่ขอบแผนที่แล้วเดินเข้ามาเอง */
export function migrationToday(w, chance = LIFE.migration.chance) {
  const m = LIFE.migration, free = totalFree(freeBeds(w));
  if ((m.needFreeBeds && free < m.group[0]) || foodDaysOf(w) < m.minFoodDays || rand(w) >= perDay(chance)) return;
  const size = Math.min(randInt(w, m.group[0], m.group[1]), m.needFreeBeds ? free : Infinity), at = pickEdge(w);
  if (at !== null) spawnMigrants(w, size, at);
}

/** งานประจำเช้า (ก่อนจัดบ้านและแบ่งอาชีพ) : เปลี่ยนวัย + ตายตามวัย · (ตั้งแต่เช้าวันที่ 2) จัดบ้านให้ลงตัวก่อน แล้วทารกเกิด คนย้ายเข้า */
export function dailyLife(w) {
  for (const p of [...w.people]) {
    advanceStage(w, p);
    const cause = ageDeathCause(w, p);
    if (cause) die(w, p, cause);
  }
  if (w.tick < GAME_META.ticksPerDay) return;
  assignHomes(w);
  birthsToday(w);
  migrationToday(w);
}

// ---------- เด็กเรียนที่กองไฟ ----------
const TEACH_RADIUS = 2;   // เด็กเดินเล่นรอบถ้ำรัศมี 2 · ผู้สูงอายุนั่งที่จุดรวม : อยู่ในวงนี้ = เรียนได้
const nearSpot = (w, p, spot) => !p.job && p.state !== POSE_WALK && hexDist(w.map.tiles[p.at], w.map.tiles[spot.tile]) <= TEACH_RADIUS;
const sitsAtCircle = (w, p, spot) => (p.lifeStage === STAGE.elder ? p.state === POSE_SIT : true) && nearSpot(w, p, spot);

/** ทุก tick : เด็กที่ยังไม่เคยถูกสอนและนั่งล้อมจุดรวมที่จุดรวมช่วงทำงาน ขณะมีผู้สูงอายุนั่งอยู่ด้วย ได้ฝีมือทุกอาชีพที่ทำได้อย่างน้อย LIFE.skill.taught (ครั้งเดียวต่อคน) */
export function stepTeaching(w) {
  const spot = gatherSite(w), pupils = w.people.filter((p) => !p.taught && p.lifeStage === STAGE.child && LIFE_STAGES.child.learnsAtCampfire);
  if (!spot || !pupils.length || !w.people.some((p) => p.lifeStage === STAGE.elder && sitsAtCircle(w, p, spot))) return;
  for (const kid of pupils) {
    if (!sitsAtCircle(w, kid, spot)) continue;
    for (const role of Object.keys(kid.skill)) kid.skill[role] = Math.max(kid.skill[role], LIFE.skill.taught);
    kid.taught = true;
  }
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
  const walls = new Set(w.sites.filter((s) => BUILDINGS[s.type].blocksHostiles && isDone(s) && !s.cancelled).map((s) => s.tile));
  const scared = new Set();
  for (const s of w.sites) if (s.type === 'campfire' && isDone(s) && s.lit) addDisc(w, scared, s.tile, BUILDINGS.campfire.scareWildlifeRadius);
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
  if (!tgt) return halt(a);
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
/** คำสั่ง gift : ตั้งคำสั่งส่ง UNITS.wild_tribe.befriendCost ให้ค่ายคนป่า (คนแบกไปส่งจริง) · ไม่มีค่าย/เป็นมิตรแล้ว/มีคำสั่งค้าง/ของในคลังไม่พอ = ปฏิเสธ */
export function giftCommand(w) {
  const cost = UNITS.wild_tribe.befriendCost;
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
/** คะแนนทรัพย์ของหมู่บ้าน = ของในคลังคูณน้ำหนักต่อชนิด THREATS.wealth (อาหารทุก 10 หน่วยนับ foodPer10) */
export function wealthScore(w) {
  const W = THREATS.wealth;
  const goods = Object.entries(W).filter(([res]) => res !== 'foodPer10').reduce((sum, [res, weight]) => sum + storedOf(w, res) * weight, 0);
  return goods + Math.floor(storedOf(w, FOOD) / 10) * W.foodPer10;
}

const lootWeight = (res) => THREATS.wealth[res] ?? 0;
/** ของที่ควรขโมยจากไซต์ : ชนิดที่ทรัพย์มีน้ำหนักมากสุดที่ว่างอยู่ (อาหารนับ foodPer10 ÷ 10) · ไม่มี = null */
function bestLoot(site) {
  const weight = (res) => (res === FOOD ? THREATS.wealth.foodPer10 / 10 : lootWeight(res));
  const cand = Object.keys(site.stock).filter((res) => available(site, res) > 0 && weight(res) > 0).sort((x, y) => weight(y) - weight(x) || (x < y ? -1 : 1));
  return cand[0] || null;
}

/** ไซต์ที่โจรจะปล้น : อาคารเป้าหมาย (UNITS.bandits.targets) ที่เสร็จแล้วและมีของ ใกล้โจรที่สุด · ไม่มี = คลังใดก็ได้ที่มีของ · ไม่มีเลย = null */
function pickLootSite(w, a) {
  const T = UNITS.bandits.targets, ok = (s) => isDone(s) && !s.cancelled && bestLoot(s) !== null;
  const order = (x, y) => distIdx(w, a.at, x.tile) - distIdx(w, a.at, y.tile) || x.id - y.id;
  const direct = w.sites.filter((s) => T.includes(s.type) && ok(s)).sort(order);
  return direct[0] || w.sites.filter((s) => BUILDINGS[s.type].storageCap && ok(s)).sort(order)[0] || null;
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
  if (rand(w, THREAT_STREAM) >= perDay(B.raidChancePerSeason)) return;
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
const isWild = (a) => DEF_OF[a.type] === 'wildlife';
const hostileAtk = (a) => UNITS[DEF_OF[a.type]].atk;
function warriorDamage(p) {
  const W = UNITS.warrior;
  if (p.weapon === 'spear_brz') return W.atkBronze;
  return p.weapon === 'spear_wood' ? W.atkBase : W.atkBase * COMBAT.unarmedMult;
}

const adjacentPeople = (w, a) => w.people.filter((p) => awake(p) && distIdx(w, a.at, p.at) <= 1);

/** ศัตรูตีคนที่ติดกัน 1 คน (เป้าเดิมก่อน ไม่งั้น hp ต่ำสุด) · สัตว์ป่าที่ติดคอกที่เป็นเป้า = กินสัตว์ในคอก 1 ตัวแล้วถอย */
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
  pen.herd -= 1;
  a.mode = MODE.retreat;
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
