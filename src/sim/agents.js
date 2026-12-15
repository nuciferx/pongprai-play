// agents.js — คน : อาชีพ · ตารางวัน (DAILY_PHASES + เหลื่อมเวลา) · เลือกงาน · เดินตามเส้นทางทีละช่อง · แบก · ลงมือ (DESIGN 8)
// Pure JS : 0 DOM · สุ่มผ่าน rand(w) เท่านั้น · งานทำเฉพาะช่วง WORK (ไม่มีงาน = เดินเล่นรอบถ้ำ) · ขณะแบกของข้ามช่วงเวลา = ส่งให้ถึงก่อน
// ฟิลด์ที่เพิ่มบนคน (สร้างเมื่ออ่านครั้งแรก · อยู่ใน JSON ปกติ) : goal (idx ปลายทางของเส้นทาง) · wanderGoal · wait · job
// job : { kind:'build', site } | { kind:'operate'|'tend'|'craft', site } (คนประจำอาคารผลิต · sites.js) | { kind:'gather', res, tile, n, to, leg:0, work } (ครบเวลา → กลายเป็น haul leg 1 จาก from:null) | { kind:'haul', res, n, from, to, leg } | { kind:'guard', site, chase } (ยามที่ป้อม · ใบ E3) | { kind:'scout', site, tile, wait } | { kind:'gift', res, n, from, leg } (ของกำนัลคนป่า) · leg 0 = เดินไปรับ (held ที่ from) · leg 1 = แบกไปส่ง (coming ที่ to)
import {
  BUILD, COMBAT, CREATURE_MODE, DAILY_PHASES, DAY_RULES, EXPOSURE, GAME_META, GATHER, HAUL, LIFE, LIFE_STAGES, MOVE, POLICIES, ROLE_GROUP, STAFFING, START, TORCH, UNITS,
} from './gameDb.js';
import { addStep, canStep, hasSite, findRoute, hexDist, isWalkable, neighbor, reachFromStart, stepCost, workTile } from './map.js';
import { CREATURE, ageOf, clockOf, isDark, isPathB, lifeStageOf, randInt, resDef, siteDef } from './state.js';
import {
  addWorker, available, blockedBy, deliver, foodUrgent, findSink, findSource, forageNeeds, forageRange, gatherUnits, haulRequests, haulStock, storeRoom, supplyReader, takeFromNature, isBuilding, isDone, isFireSite, labor, release, removeWorker, reserve, reserveRoom, roomFor,
  take, workRequests, STAFF_KINDS, craftStep, operateStep, staffNeeds, ledgerAdd, urgentRoles, PREY_ROLES, preyNear,
} from './sites.js';
import { droughtWorkMult, inTribeLand, winterStay } from './hazards.js';
import { campTileOf, considerCamp, leaveCamp, LOOSE_ROLES, onOrder, pioneerFallen, reserveOrder, standFor, syncOrder, tendCamps, tileGoods } from './life.js';
import { NATURE_KINDS, isNatureRole, looseWood, natureLegTile, natureToHaul, pickNatureJob, runNatureJob, takeLooseWood } from './wildlife.js';
import { gardenAction, gardenKeepers, gardenStep, hasGarden, motherHours, tendStep } from './fields.js';

/** เดินเล่นช่วง WORK (ยังไม่มีงานจริง · ไม่อยู่ใน gameDb) : รัศมีรอบถ้ำ (ช่อง) · ยืนพักกี่ tick */
const WANDER_RADIUS = { adult: 4, child: 2 };
const WAIT_TICKS = [2, 6];
const PICK_TRIES = 3;
/** เส้นทางเดินเล่นยาวได้ไม่เกินกี่เท่าของ (รัศมี + ระยะเส้นตรง) */
const HASH_MUL = 2654435761;
/** น้ำหนักตัดสินงาน (ไม่อยู่ใน gameDb) : คะแนนขน = ลำดับเร่งด่วน × PRIORITY_STEP − ก้าวเดินไปรับ × DIST_WEIGHT · ทรัพยากรน้ำหนัก ≥ HEAVY_WEIGHT นับเป็น heavy */
const PRIORITY_STEP = 10, DIST_WEIGHT = 0.1, HEAVY_WEIGHT = 2;
const ROLE_BUILDER = 'builder', ROLE_CARRIER = 'carrier', ROLE_FORAGER = 'forager', ROLE_HEALER = 'healer', FOOD = 'food';
/** งานประจำอาคารผลิต → ฟังก์ชันที่เดินความคืบหน้า (sites.js fields.js) */
const STAFF_STEP = { operate: operateStep, tend: tendStep, craft: craftStep };
/** ค้นเส้นทางจริงกี่ช่องเป้าหมาย (เรียงตามระยะเส้นตรง) ตอนเลือกที่เก็บของ · ไม่อยู่ใน gameDb */
const GATHER_CANDIDATES = 3;
const WORK_MIN_PER_DAY = DAILY_PHASES.filter((p) => p.behavior === 'WORK').reduce((sum, p) => sum + (p.to - p.from), 0);

const MIN_PER_HOUR = 60;
const mod = (n, m) => ((n % m) + m) % m;
const MINUTES_PER_DAY = GAME_META.ticksPerDay * GAME_META.minutesPerTick;

/** พฤติกรรมของคนนี้ ณ ตอนนี้ (รวมเหลื่อมเวลาตาม id) : HOME | WORK | SLEEP */
export const behaviorOf = (w, p) => behaviorAt(mod(clockOf(w).minute - jitterOf(p.id), MINUTES_PER_DAY));

/** พฤติกรรมของช่วงที่นาทีนี้ (night ข้ามเที่ยงคืน) */
function behaviorAt(minute) {
  const hit = DAILY_PHASES.find((p) => (p.from < p.to ? minute >= p.from && minute < p.to : minute >= p.from || minute < p.to));
  return hit.behavior;
}

/** เหลื่อมเวลาของคน (นาที) : hash ของ id → ใน [-jitterMin, +jitterMin] ก้าวละ 1 tick */
export function jitterOf(id) {
  const steps = Math.floor(DAY_RULES.jitterMin / GAME_META.minutesPerTick);
  const h = Math.imul(id, HASH_MUL) >>> 0;
  return (((h >>> 12) % (2 * steps + 1)) - steps) * GAME_META.minutesPerTick;
}

// ====================== ที่หมายของวัน ======================
const siteOf = (w, id) => w.sites.find((s) => s.id === id) || null;
const hubTile = (w) => (w.sites.find((s) => s.type === START.hub) || { tile: w.map.start.idx }).tile;
/** ช่องที่คนนอนของตน : เตียงที่ได้ ไม่มี = null (นอนนอกบ้าน ที่จุดรวม) */
const bedTileOf = (w, p) => (p.home !== null && siteOf(w, p.home) ? siteOf(w, p.home).tile : null);

/** ช่องเดินได้รอบ anchor ที่ไม่มีอาคาร เรียงตาม idx */
function ringAround(w, anchor) {
  const out = [], t = w.map.tiles[anchor];
  for (let e = 0; e < 6; e++) {
    const n = neighbor(w.map, t, e);
    if (isWalkable(w, n) && !hasSite(w, n) && canStep(w, t, n)) out.push(n.idx);
  }
  return out.sort((a, b) => a - b);
}

/** บริบทของ tick : นาที · จุดรวม (กองไฟที่เสร็จแล้ว ไม่มี = กองของติดตัว) · ช่องรอบจุดรวม */
function dayContext(w) {
  const fire = w.sites.find((s) => isFireSite(s) && s.stage === 'done' && !s.cancelled);
  const anchor = fire ? fire.tile : hubTile(w);
  const foes = foesOf(w).filter(menacing), hub = hubTile(w), refuge = foes.length ? refugeTiles(w) : { tiles: [], shelters: new Set() };
  return { minute: clockOf(w).minute, anchor, ring: ringAround(w, anchor), hub, foes, refuges: refuge.tiles, shelters: refuge.shelters, stay: winterStay(w, anchor) };
}

/** จุดยืนของคนรอบจุดรวม (กระจายตาม id) · วงว่าง = ตัวจุดรวมเอง */
const gatherSpot = (ctx, p) => (ctx.ring.length ? ctx.ring[p.id % ctx.ring.length] : ctx.anchor);

function wanderCandidates(w, p, center, radius) {
  const map = w.map, c = map.tiles[center], out = [];
  for (let y = Math.max(0, c.y - radius); y <= Math.min(map.h - 1, c.y + radius); y++) {
    for (let x = Math.max(0, c.x - radius - 1); x <= Math.min(map.w - 1, c.x + radius + 1); x++) {
      const t = map.tiles[y * map.w + x];
      if (t.idx !== p.at && t.side === c.side && hexDist(t, c) <= radius && isWalkable(w, t) && !hasSite(w, t)) out.push(t.idx);
    }
  }
  return out;
}

/** เลือกจุดเดินเล่นรอบบ้าน (สุ่มด้วย rand(w)) · ไปถึงได้เท่านั้น · ไม่มี = null */
function pickWander(w, p, ctx) {
  const radius = WANDER_RADIUS[lifeStageOf(w, p)] || WANDER_RADIUS.child;
  const cand = wanderCandidates(w, p, ctx.hub, radius);   // เล่นรอบกองของ (ใกล้วงกองไฟ = ได้กินมื้อ) · ไม่ใช่รอบบ้าน : บ้านบนผาทางอ้อมไกลทำให้เด็กไม่ผ่านวงกินข้าวเลย
  for (let i = 0; i < PICK_TRIES && cand.length; i++) {
    const pick = cand[randInt(w, 0, cand.length - 1)];
    if (findRoute(w, p.at, pick, p)) return pick;
  }
  return null;
}

/** สิ่งที่คนอยากทำตอนนี้ : { tile, rest } · rest = ท่าที่ใช้เมื่อถึงที่หมาย (sleep | sit | stand) */
function intentOf(w, p, behavior, ctx, mayPick) {
  if (behavior !== 'WORK') { p.wanderGoal = null; p.wait = 0; }
  const flee = fleeIntent(w, p, ctx);
  if (flee) return flee;
  if (p.job) return { tile: legTile(w, p), rest: 'stand', job: true };
  if (behavior === 'SLEEP' && p.camp) return { tile: campTileOf(w, p) ?? bedTileOf(w, p) ?? gatherSpot(ctx, p), rest: 'sleep' };   // นอนที่แคมป์
  if (behavior === 'SLEEP') return { tile: bedTileOf(w, p) ?? gatherSpot(ctx, p), rest: 'sleep' };   // ไม่มีเตียง = นอนรอบกองไฟ (ไม่มีไฟ = รอบกองของ)
  if (behavior === 'HOME' && mayPick && (p.job = pickGarden(w, p, behavior, ctx.stay && ctx.stay(p)))) return { tile: legTile(w, p), rest: 'stand', job: true };   // แม่ดูแลแปลงผักช่วงตื่นเช้า
  if (behavior === 'HOME') return { tile: bedTileOf(w, p) ?? gatherSpot(ctx, p), rest: 'stand' };   // ตื่นเช้าอยู่บ้านตัวเอง แล้วออกจากบ้านไปทำงานตรง ๆ · ไม่มีเตียง = ตื่นข้างกองไฟ
  return workIntent(w, p, ctx, mayPick);
}

/** ช่วงทำงานต่อเนื่อง (H17) : ผู้ใหญ่หางานทำทุก tick ที่ว่าง (มีงาน = ทำจนหมด · ไม่มี = กลับบ้านไปยืนที่เตียง ไม่มีเตียง = จุดรวม) · เด็กโตช่วยงานง่ายในหมู่บ้าน ไม่มีงาน = เดินเล่นรอบถ้ำ · ผู้สูงอายุนั่งที่จุดรวม */
function workIntent(w, p, ctx, mayPick) {
  if (lifeStageOf(w, p) === 'elder') return { tile: gatherSpot(ctx, p), rest: 'sit' };
  if (mayPick && (lifeStageOf(w, p) === 'adult' || helperMayPick(w, p))) {
    p.job = pickJob(w, p, ctx);
    if (!p.job && lifeStageOf(w, p) === 'child') p.kidRetry = w.tick + KID.retryTicks;   // เด็กหางานไม่เจอ = เล่นไปก่อน ค่อยถามใหม่
    if (p.job) { p.wanderGoal = null; p.wait = 0; return { tile: legTile(w, p), rest: 'stand', job: true }; }
  }
  if (p.role === ROLE_HEALER) return { tile: gatherSpot(ctx, p), rest: 'sit' };
  if (lifeStageOf(w, p) === 'adult') return { tile: bedTileOf(w, p) ?? gatherSpot(ctx, p), rest: 'stand' };
  if (p.wanderGoal === null) p.wanderGoal = pickWander(w, p, ctx);
  return p.wanderGoal === null ? { tile: p.at, rest: 'stand' } : { tile: p.wanderGoal, rest: 'stand', wander: true };
}

// ====================== เดิน ======================
const ensureFields = (p) => {
  if (p.wait === undefined) { p.goal = null; p.wanderGoal = null; p.wait = 0; }
  if (p.job === undefined) p.job = null;
};

/** ความเร็วบนก้าวปัจจุบัน (ช่องต่อ tick) = tilesPerTick × moveSpeed ÷ ต้นทุนช่องที่กำลังเข้า */
function speedOf(w, p) {
  const tiles = w.map.tiles, last = p.routeI === p.route.length - 1;
  const cost = stepCost(w, tiles[p.at], tiles[p.to], last);
  const load = p.carry ? MOVE.loadedMult : 1, role = p.role && UNITS[p.role] ? UNITS[p.role].speedMult : 1;
  const sick = p.sick ? EXPOSURE.sickMoveMult : 1;
  return (MOVE.tilesPerTick * LIFE_STAGES[lifeStageOf(w, p)].moveSpeed * load * role * sick) / cost;
}

/** ตั้งเส้นทางจากช่องที่ยืนอยู่ไปที่หมาย · ไปไม่ได้ = false */
function startRoute(w, p, tile) {
  const r = findRoute(w, p.at, tile, p);
  if (!r) return false;
  p.route = r.slice(1);
  p.routeI = 0;
  p.to = p.route.length ? p.route[0] : p.at;
  p.goal = tile;
  return true;
}

/** เดินต่อ 1 tick : ถึงช่องกลางทางแล้วถามใหม่ว่าที่หมายเปลี่ยนไหม (เปลี่ยนช่วงเวลา) */
function advance(w, p, behavior, ctx) {
  p.state = 'walk';
  p.moveT += speedOf(w, p);
  while (p.moveT >= 1) {
    addStep(w, w.map.tiles[p.at], w.map.tiles[p.to], lifeStageOf(w, p));
    p.at = p.to;
    p.moveT -= 1;
    p.routeI += 1;
    if (p.routeI >= p.route.length) { p.moveT = 0; p.route = []; return; }
    p.to = p.route[p.routeI];
    const want = intentOf(w, p, behavior, ctx, !p.job && behavior === 'WORK').tile;   // เดินกลับบ้านเพราะว่างงาน = รับงานใหม่ได้ทุกช่องที่ก้าวถึง ไม่ต้องเดินถึงบ้านก่อน
    if (want !== p.goal && !startRoute(w, p, want)) { p.to = p.at; p.moveT = 0; p.route = []; return; }
    if (p.to === p.at) { p.moveT = 0; return; }
  }
}

/** ถึงที่หมายแล้ว : ตั้งท่า · เดินเล่นให้ยืนพักสักครู่แล้วเลือกจุดใหม่ */
function settle(w, p, intent) {
  p.state = intent.rest;
  p.moveT = 0;
  p.goal = null;
  if (!intent.wander) return;
  if (p.wait <= 0) p.wait = randInt(w, WAIT_TICKS[0], WAIT_TICKS[1]);
  p.wait -= 1;
  if (p.wait <= 0) p.wanderGoal = null;
}

function stepPerson(w, p, ctx) {
  ensureFields(p);
  const behavior = dutyBehavior(w, p, behaviorAt(mod(ctx.minute - jitterOf(p.id), MINUTES_PER_DAY)));
  syncJob(w, p, behavior);
  if (p.camp && behavior !== 'SLEEP') leaveCamp(w, p);
  else if (behavior === 'SLEEP' && !p.camp) considerCamp(w, p, ctx.minute, bedTileOf(w, p) ?? gatherSpot(ctx, p));
  if (w.pioneer?.order && p.id === w.pioneer.id && behavior === 'WORK' && !p.carry) followOrder(w, p, ctx);
  if (p.at === p.to) {
    const intent = intentOf(w, p, behavior, ctx, true);
    if (p.at === intent.tile) return intent.job ? runJob(w, p) : settle(w, p, intent);
    if (!startRoute(w, p, intent.tile)) return failRoute(w, p);
  }
  return advance(w, p, behavior, ctx);
}

/** หาเส้นทางไปที่หมายไม่ได้ : ยืนนิ่ง · งานที่ยังไม่ได้แบกถูกปล่อย · ที่แบกอยู่ = หาปลายทางใหม่ */
function failRoute(w, p) {
  p.state = 'stand';
  p.wanderGoal = null;
  if (!p.job) return;
  if (NATURE_KINDS.includes(p.job.kind) && p.carry) natureToHaul(w, p);
  else if (p.job.kind === 'gift' && p.job.leg === 1) returnGift(w, p, p.job);
  else if (p.job.kind === 'haul' && p.job.leg === 1) retarget(w, p, p.job);
  else releaseJob(w, p);
}

// ====================== อาชีพ ======================
const isAdult = (w, p) => lifeStageOf(w, p) === 'adult';
const carryCapOf = (p) => (UNITS[p.role] || UNITS.carrier).carryCap;

/** จำนวนหน่วยสูงสุดที่แบกได้ในเที่ยวเดียวของทรัพยากร res เมื่อ carryCap = carryCap */
export const carryLimit = (res, carryCap) => HAUL.unitsPerCap[resDef(res).weight >= HEAVY_WEIGHT ? 'heavy' : 'light'] * carryCap;

/** ความต้องการจริงของเช้านี้ : open = ที่ว่างช่างทุก site ที่กำลังสร้าง · trips = จำนวนเที่ยวขนของที่ทำได้จริงตอนนี้ (ปลายทางมีที่รับ ต้นทางมีของให้หยิบ เดินถึงทั้งคู่ · คำขอที่ทำไม่ได้ไม่เรียกคนขนมายืนรอ · ใบ L1) + เที่ยวของกำนัลที่มีของให้แบก */
function demandOf(w) {
  const open = w.sites.filter((s) => isBuilding(s) && buildable(w, s)).length * BUILD.maxBuilders, left = new Map();
  const tripsOf = (res, n) => Math.ceil(n / carryLimit(res, UNITS.carrier.carryCap));
  const gift = giftOutstanding(w).reduce((sum, [res, n]) => sum + tripsOf(res, Math.min(n, haulStock(w, res))), 0);
  return { open, trips: haulRequests(w).reduce((sum, r) => sum + tripsOf(r.res, haulable(w, r, left)), gift) };
}
/** งานก่อสร้างนี้มีเรื่องให้ช่างทำไหม · Path B (ผู้ใหญ่น้อย) : งานที่ยังรอวัสดุ = ไม่นับ คนจะได้ไปเก็บหรือขนวัสดุแทนยืนรอ · โหมดเดิมนับทุกงาน */
const buildable = (w, s) => !isPathB(w) || !blockedBy(s);
/** หน่วยของคำขอขน r ที่ขนได้จริง : store = ไม่เกินที่ว่างรวมทุกคลัง · อื่น ๆ = ไม่เกินของที่หยิบได้ทั้งหมู่บ้าน · left = ที่เหลือหลังคำขอก่อนหน้า (ของชิ้นเดียวนับให้คำขอเดียว) */
function haulable(w, r, left) {
  const { src, dst } = endpointsOf(w, r), key = `${r.kind === 'store'}:${r.res}`;
  if (!src || !dst) return 0;
  const have = left.get(key) ?? (r.kind === 'store' ? storeRoom(w, r.res) : haulStock(w, r.res, r.to)), n = Math.min(r.n, have);
  left.set(key, have - n);
  return n;
}

/** คนที่ forager หนึ่งคนเลี้ยงได้ (วัดจากชุด long : ~2.6 นอกหน้าหนาว) · ชาวไร่หนึ่งคนแทน forager ได้ราว FARMER_AS_FORAGERS คน */
const FORAGER_FEEDS = 2.5, FARMER_AS_FORAGERS = 2;
/** อาชีพประจำที่ยังอยู่ตอนอาหารใกล้หมด (ผลิตอาหารหรือรักษาไฟ) */
const FOOD_TIME_STAFF = Object.freeze(['farmer', 'herder', 'hunter', 'fisher', 'smoker', 'healer', 'woodcutter', 'forester']);   // woodcutter : แปลงต้องใช้ไม้ ไม่มีไม้ = อาหารไม่เพิ่ม
/** นายพราน/คนตกปลาหนึ่งคนแทน forager ได้ราวกี่คน (คัมภีร์ 13 : เลี้ยงได้ 2.5–3 คน ≈ forager 1 คน) */
const HUNTER_AS_FORAGERS = 1;
/** ผู้ใหญ่ที่เว้นไว้ไม่ให้เป็นคนประจำอาคาร (STAFFING) : { full = เพดานตามสัดส่วนผู้ใหญ่ · need = เท่าที่งานสร้าง ขน เก็บ ที่ทำได้จริงต้องใช้ (ไม่เกิน full) } */
function spareHands(w, adults) {
  const { open, trips } = demandOf(w), full = Math.floor(adults * STAFFING.spareShare);
  return { full, need: Math.min(full, STAFFING.floorLeaves + open + Math.ceil((trips + forageNeeds(w).trips) / STAFFING.tripsPerHand)) };
}
/** forager ขั้นต่ำเมื่ออาหารยังไม่ถึงเป้า : พอเลี้ยงทั้งหมู่บ้าน หักส่วนที่ชาวไร่ประจำแปลงเลี้ยงอยู่แล้ว */
function foragerFloor(w) {
  const farmers = w.people.filter((p) => p.role === 'farmer').length, catchers = w.people.filter((p) => p.role === 'hunter' || p.role === 'fisher').length;
  return Math.max(0, Math.ceil(w.people.length / FORAGER_FEEDS) - farmers * FARMER_AS_FORAGERS - catchers * HUNTER_AS_FORAGERS);
}

/** โควตาอาชีพจากผู้ใหญ่ `adults` คน : น้ำหนัก = ช่างก่อสร้าง (ที่ว่างช่าง) · คนเก็บของ (เที่ยวที่ต้องเก็บ) · คนขนส่ง (เที่ยวขนค้าง) คูณน้ำหนักนโยบาย (ROLE_GROUP) · ที่เหลือว่างงาน */
function quotas(w, adults) {
  const { open, trips } = demandOf(w), need = forageNeeds(w), forage = need.trips, wt = POLICIES[w.policy].weights;
  const tripW = Math.min(trips, adults);   // เที่ยวขนค้างเป็นร้อยก็ต้องการคนขนไม่เกินจำนวนผู้ใหญ่ที่มี : ไม่ปล่อยให้กลบช่างก่อสร้างจนได้ 0 คน
  const wBuild = open * wt[ROLE_GROUP[ROLE_BUILDER]], wForage = forage * wt[ROLE_GROUP[ROLE_FORAGER]], total = wBuild + wForage + tripW;
  if (total <= 0) return { [ROLE_BUILDER]: 0, [ROLE_FORAGER]: 0, [ROLE_CARRIER]: 0 };
  const floor = Math.min(Math.max(0, adults - STAFFING.floorLeaves), forage, need.foodShort ? foragerFloor(w) : 0);
  const builder = Math.min(open, adults - floor, Math.round((adults * wBuild) / total));
  const forager = Math.max(floor, Math.min(forage, adults - builder, Math.round((adults * wForage) / total)));
  return { [ROLE_BUILDER]: builder, [ROLE_FORAGER]: forager, [ROLE_CARRIER]: Math.min(trips, adults - builder - forager) };
}

const bySkill = (role) => (a, b) => (b.skill[role] ?? 0) - (a.skill[role] ?? 0) || a.id - b.id;

/** เติมอาชีพ role ให้ครบโควตา : คนที่ถืออาชีพนี้อยู่แล้วก่อน (คงอาชีพเดิม) แล้วคนที่ skill สูงสุด เสมอกันตาม id */
function fillRole(adults, taken, role, quota) {
  const keep = adults.filter((p) => p.role === role && !taken.has(p.id));
  const pool = adults.filter((p) => p.role !== role && !taken.has(p.id)).sort(bySkill(role));
  for (const p of [...keep, ...pool].slice(0, quota)) taken.set(p.id, role);
}

/** คนประจำอาคาร (staffNeeds : [[role, first, extra]]) : รอบแรกหนึ่งคนต่ออาชีพเร่ง (urgentRoles : ผลิตของที่งานก่อสร้างรอ · นักหาแร่ · กระท่อมคนตัดไม้ 4 หลังจึงไม่กินโควตาจนช่างฟอกหนังไม่ได้สักคน) รอบสองคนแรกของทุกอาคาร แล้วรอบสามเติม slots ที่เหลือ · ผู้ใหญ่ที่เป็นคนประจำได้ไม่เกินจำนวนที่เหลือจาก spareHands (รอบแรกและรอบสองเว้นเท่าที่งานจริงต้องใช้ · รอบสามเว้นเต็มสัดส่วน) · อาหารใกล้หมดเติมเฉพาะ FOOD_TIME_STAFF */
function fillStaff(w, adults, elders, taken) {
  const urgent = urgentRoles(w);   // อาชีพที่งานก่อสร้างรอของอยู่ : คนแรกยังทำแม้อาหารใกล้หมด (ไม่งั้นบ้านค้างรอดินตลอด)
  const tight = foodUrgent(w), foodTime = (role) => !tight || FOOD_TIME_STAFF.includes(role);
  const wt = POLICIES[w.policy].weights, weightOf = ([role]) => wt[ROLE_GROUP[role]] ?? 1;
  const needs = staffNeeds(w).filter(([role]) => foodTime(role) || urgent.includes(role)).sort((a, b) => weightOf(b) - weightOf(a));   // นโยบาย : อาชีพกลุ่มที่เน้นเติมก่อน
  const n0 = adults.length, spare = spareHands(w, n0), focus = Math.min(spare.full, STAFFING.floorLeaves);
  const roomOf = (role, pass) => n0 - (weightOf([role]) > 1 ? focus : pass < 2 ? spare.need : spare.full) - used();   // กลุ่มที่นโยบายเน้นใช้คนได้เกินส่วนประจำ เหลือคนว่างไว้ floorLeaves
  const used = () => adults.filter((p) => taken.has(p.id) && !LOOSE_ROLES.includes(taken.get(p.id))).length;   // ตัวฉันที่รับคำสั่งสร้าง ขน เก็บ นับเป็นคนว่าง ไม่ใช่คนประจำ
  for (const pass of [0, 1, 2]) {
    for (const [role, first, extra] of needs) {
      if ((pass === 0 && !urgent.includes(role)) || (pass > 0 && !foodTime(role))) continue;
      const want = pass === 0 ? 1 : pass === 1 ? first : first + extra, have = [...taken.values()].filter((r) => r === role).length;
      const n = role === ROLE_HEALER ? want - have : Math.min(want - have, roomOf(role, pass));
      if (n <= 0) continue;
      if (role === ROLE_HEALER) fillHealers(elders, adults, taken, n, roomOf(role, pass)); else fillRole(adults, taken, role, n);
    }
  }
}

/** หมอยา : ผู้สูงอายุก่อน (LIFE_STAGES.elder.canWorkRoles · ไม่นับใน budget) ที่เหลือเติมด้วยผู้ใหญ่ไม่เกิน adultRoom */
function fillHealers(elders, adults, taken, quota, adultRoom) {
  const before = taken.size;
  fillRole(elders, taken, ROLE_HEALER, quota);
  const got = taken.size - before;
  if (got < quota) fillRole(adults, taken, ROLE_HEALER, Math.min(quota - got, adultRoom));
}

/** แบ่งอาชีพทุกเช้า (งานประจำเช้าใน step.js) : คนประจำอาคารผลิตตาม slots ก่อน (คนเดิมอยู่ต่อ · ว่างเติมด้วย skill สูงสุด) แล้วผู้ใหญ่ที่เหลือ → builder / forager / carrier / null (ว่างงาน = ทำได้ทั้งก่อสร้างและขน) · เด็กและผู้สูงอายุ null */
export function assignRoles(w) {
  const adults = w.people.filter((p) => isAdult(w, p)), elders = w.people.filter((p) => lifeStageOf(w, p) === 'elder'), taken = new Map();
  const mine = reserveOrder(w, adults, taken);
  fillStaff(w, adults, elders, taken);   // อาหารใกล้หมด : ช่างและยามไปหาอาหารก่อน
  const q = quotas(w, adults.filter((p) => !taken.has(p.id)).length);
  for (const role of LOOSE_ROLES) fillRole(adults, taken, role, Math.max(0, q[role] - (role === mine ? 1 : 0)));
  for (const p of w.people) p.role = taken.get(p.id) ?? null;
  assignShifts(w);
}

// ====================== เลือกงาน ======================
/** คนที่มีงาน build ที่ site นี้แต่ยังเดินไม่ถึง (ยังไม่อยู่ใน site.workers) นอกจากตัวเอง */
function claimsOn(w, site, self) {
  return w.people.filter((q) => q !== self && q.job && q.job.kind === 'build' && q.job.site === site.id && !site.workers.includes(q.id)).length;
}

/** คำขอแรงงานที่ใกล้ที่สุดตามเส้นทาง (ที่ยังมีที่ว่างตาม spare และไปถึงได้ · near = รับเฉพาะช่องที่ผ่าน) · ไม่มี = null */
function nearestRequest(w, p, reqs, spare, near) {
  let best = null, bestLen = Infinity;
  for (const r of reqs) {
    const site = siteOf(w, r.site), stand = workTile(w, site);
    if (stand === null || (near && !near(site.tile)) || spare(r, site) <= 0) continue;
    const route = findRoute(w, p.at, stand, p);
    if (route && route.length < bestLen) { best = r; bestLen = route.length; }
  }
  return best;
}

/** งานช่างที่ใกล้ที่สุดตามเส้นทาง (site ที่ยังมีที่ว่างช่างและไปถึงได้) · ไม่มี = null */
function pickBuild(w, p, near = null) {
  const reqs = workRequests(w).filter((r) => r.role === ROLE_BUILDER), spare = (r, site) => r.free - claimsOn(w, site, p);
  const isSelf = (r) => !!siteOf(w, r.site).selfBuilt;   // ที่พักที่ชาวบ้านสร้างเอง : ทำให้เสร็จก่อนอาคารอื่น   // บ้านที่ชาวบ้านสร้างเอง : ทำเมื่อไม่มีอาคารที่ผู้เล่นสั่งให้ทำ (HOUSING ข้อ 6)
  const best = nearestRequest(w, p, reqs.filter(isSelf), spare, near) || nearestRequest(w, p, reqs.filter((r) => !isSelf(r)), spare, near);
  return best ? { kind: 'build', site: best.site } : null;
}

/** งานประจำอาคารผลิตของอาชีพตัวเอง (operate / tend / craft) ที่ใกล้ที่สุด · free คิดจากคนที่ถืองานที่ site แล้ว · ไม่มี = null */
function pickStaff(w, p, near = null) {
  const reqs = workRequests(w).filter((r) => r.role === p.role && STAFF_KINDS.includes(r.kind));
  const best = nearestRequest(w, p, reqs, (r) => r.free, near);
  if (best) p.work = best.site;   // ที่ทำงานล่าสุด : ครอบครัวเลือกบ้านใกล้ที่นี่ (life.js anchorOf · ใบ L4)
  return best ? { kind: best.kind, site: best.site } : null;
}

const INBOUND_KINDS = ['build', 'fire', 'meal', 'input'];

/** ต้นทางและปลายทางของคำขอขน : build/fire/meal/input = หาต้นทางใกล้ปลายทาง · store = หาคลังใกล้ต้นทาง */
function endpointsOf(w, r) {
  if (INBOUND_KINDS.includes(r.kind)) {
    const dst = siteOf(w, r.to);
    return { dst, src: dst && workTile(w, dst) !== null ? findSource(w, r.res, workTile(w, dst), 1, dst.id) : null };
  }
  if (r.kind !== 'store') return { src: null, dst: null };
  const src = siteOf(w, r.from);
  return { src, dst: src ? findSink(w, r.res, workTile(w, src)) : null };
}

/** แผนขนหนึ่งเที่ยวของคนนี้ต่อคำขอ r : { src, dst, n, steps } · ไปไม่ถึง/ไม่มีของ/ไม่มีที่ว่าง = null */
function planHaul(w, p, r) {
  const { src, dst } = endpointsOf(w, r);
  if (!src || !dst) return null;
  const n = Math.min(r.n, loadOf(w, p, r.res), available(src, r.res), roomFor(dst, r.res));
  const route = n > 0 ? findRoute(w, p.at, workTile(w, src), p) : null;
  return route ? { src, dst, res: r.res, n, steps: route.length, kind: r.kind } : null;
}

/** จองของที่ต้นทางและที่ว่างที่ปลายทางตามแผน · สำเร็จ = งานขนใหม่ */
function claimHaul(w, plan) {
  if (!reserve(plan.src, plan.res, plan.n)) return null;
  if (!reserveRoom(plan.dst, plan.res, plan.n)) { release(w, plan.src, 'held', plan.res, plan.n); return null; }
  return { kind: 'haul', res: plan.res, n: plan.n, from: plan.src.id, to: plan.dst.id, leg: 0 };
}

/** งานขนที่คะแนนสูงสุด = ลำดับเร่งด่วน − ก้าวเดินไปรับ × ค่าคงที่ (เสมอกันเอาคำขอที่มาก่อน = ลำดับคงที่) */
function pickHaul(w, p, near = null) {
  let best = null, bestScore = -Infinity;
  for (const r of haulRequests(w)) {
    const plan = planHaul(w, p, r);
    if (!plan || (near && !(near(plan.src.tile) && near(plan.dst.tile)))) continue;
    const score = (HAUL.priority.length - HAUL.priority.indexOf(r.kind)) * PRIORITY_STEP - plan.steps * DIST_WEIGHT;
    if (score > bestScore) { best = plan; bestScore = score; }
  }
  return best ? claimHaul(w, best) : null;
}

// ====================== เก็บของจากธรรมชาติ ======================
/** ช่องที่เก็บ res ได้และไม่ถูกคนอื่นจองจนหมด (หน่วยที่เหลือ − หน่วยที่คนอื่นกำลังไปเก็บที่ช่องนั้น ≥ n) เรียงตามระยะเส้นตรงจากคน · คนอยู่ในผืนที่เดินถึงจากจุดเริ่ม = ตัดช่องนอกผืน (อีกฝั่งน้ำ บนผา) ออกตั้งแต่ตรงนี้ */
function gatherCandidates(w, p, res, n, alone, near) {
  const claimed = new Map(), occ = new Set(w.sites.map((s) => s.tile)), from = w.map.tiles[p.at], supply = supplyReader(w, res), reach = reachFromStart(w), inside = reach[p.at] === 1, inRange = forageRange(w, res);
  for (const q of w.people) {
    if (q === p || !q.job || q.job.kind !== 'gather') continue;
    if (alone) occ.add(q.job.tile);   // คนละช่อง : ช่องที่มีคนเก็บอยู่แล้ว (ของชนิดใดก็ตาม) ข้าม
    if (q.job.res === res) claimed.set(q.job.tile, (claimed.get(q.job.tile) || 0) + q.job.n);
  }
  const ranked = [];
  for (const t of w.map.tiles) {
    if ((n > 0 && w.vis[t.idx] !== 1) || (inside && !reach[t.idx])) continue;   // ช่องในหมอกเก็บไม่ได้ (supply = 0) · n ≤ 0 ไม่ข้าม เพื่อให้ผลเท่าเดิม
    if (inRange && !inRange(t)) continue;
    if (res === 'wood' && inTribeLand(w, t.idx)) continue;   // ตัดต้นไม้ในถิ่นคนป่าที่ยังไม่เป็นมิตร = ยั่วยุ (คนตัดไม้ก็เลี่ยงเหมือนกัน)
    if (!occ.has(t.idx) && (!near || near(t.idx)) && supply(t) - (claimed.get(t.idx) || 0) >= n) ranked.push({ idx: t.idx, d: hexDist(from, t) });
  }
  return ranked.sort((a, b) => a.d - b.d || a.idx - b.idx);
}

/** ช่องเก็บ res ที่ใกล้ที่สุด : ช่องที่ยังไม่มีคนเก็บก่อน (คนละช่อง) · ไม่มีเลย = ยอมเก็บช่องเดียวกับคนอื่น · ไม่มี = null */
function nearestGatherTile(w, p, res, n, near) {
  return nearestGatherIn(w, p, gatherCandidates(w, p, res, n, true, near)) ?? nearestGatherIn(w, p, gatherCandidates(w, p, res, n, false, near));
}

/** ตัวที่ใกล้สุดตามเส้นทางเดินใน cands (ลองเส้นทางจริงไม่เกิน GATHER_CANDIDATES ช่อง) · ไม่มี = null */
function nearestGatherIn(w, p, cands) {
  let best = null, bestLen = Infinity, tried = 0;
  for (const { idx, d } of cands) {
    if (d >= bestLen || tried >= GATHER_CANDIDATES) break;
    const route = findRoute(w, p.at, idx, p);
    if (!route) continue;
    tried += 1;
    if (route.length < bestLen) { best = idx; bestLen = route.length; }
  }
  return best;
}

/** ช่องและจำนวนที่จะเก็บ res ในเที่ยวนี้ : { n, tile } (tile null = ไม่มีที่) · Path B อาหารป่าหมดเป็นช่อง ๆ : ไม่มีช่องที่ให้เต็มเที่ยว = เก็บเศษทีละ 1 หน่วย */
function foragePlan(w, p, res, near) {
  const n = Math.min(gatherUnits(w, res), loadOf(w, p, res)), tile = n > 0 ? nearestGatherTile(w, p, res, n, near) : null;
  return tile === null && n > 1 && res === FOOD && isPathB(w) ? { n: 1, tile: nearestGatherTile(w, p, res, 1, near) } : { n, tile };
}

/** งานเก็บของของ forager : ชนิดตาม forageNeeds (ขาดอะไรก่อน) · ช่องใกล้สุด · จองที่ว่างในคลังใกล้ช่องนั้นไว้ก่อน (คลังเต็ม = ไม่เก็บ) · ไม่มี = null */
function pickGather(w, p, near = null) {
  for (const res of forageNeeds(w).order) {
    if (lifeStageOf(w, p) === 'child' && !KID.works.includes(res)) continue;
    const { n, tile } = foragePlan(w, p, res, near);
    const sink = tile === null ? null : findSink(w, res, tile, n);
    if (sink && reserveRoom(sink, res, n)) return { kind: 'gather', res, tile, n, to: sink.id, leg: 0, work: 0 };
  }
  return null;
}

/** งานของอาชีพป่าและน้ำ · Path B ปลา/กวางหมดเป็นแหล่ง ๆ : ที่ทำงานเดิมไม่เหลือแหล่งให้ไป = ย้ายไปหลังของอาชีพเดียวกันที่ยังเหลือ (คนประจำน้อยสุด แล้วใกล้สุด) ก่อนเลือกงาน */
function pickWild(w, p) {
  const mine = p.work == null ? null : siteOf(w, p.work);
  if (isPathB(w) && PREY_ROLES.includes(p.role) && !(mine && siteDef(mine).role === p.role && preyNear(w, mine) > 0)) {
    const crew = (s) => w.people.filter((q) => q !== p && q.role === p.role && q.work === s.id).length, far = (s) => hexDist(w.map.tiles[p.at], w.map.tiles[s.tile]);
    const open = w.sites.filter((s) => isDone(s) && !s.cancelled && siteDef(s).role === p.role && crew(s) < Math.min(siteDef(s).slots, preyNear(w, s)));
    if (open.length) p.work = open.sort((a, b) => crew(a) - crew(b) || far(a) - far(b) || a.id - b.id)[0].id;
  }
  return pickNatureJob(w, p);
}

/** ตัวเลือกงานที่เลือกช่องเอง (ป่า ป้อม สำรวจ ของกำนัล) : คนที่ต้องอยู่ใกล้ไฟ (near) ได้งานที่ปลายทางไกล = ปล่อยงานและการจองแล้วไม่รับ */
const stayNear = (pick) => (w, p, near = null) => {
  const job = pick(w, p);
  if (!job || !near || near(farEnd(w, p, job))) return job;
  p.job = job;
  releaseJob(w, p);
  return null;
};
/** ช่องปลายทางที่ไกลที่สุดของงาน (ของกำนัล = ค่ายคนป่า) */
const farEnd = (w, p, job) => (job.kind === 'gift' ? w.tribe.camp : job.kind === 'guard' ? siteOf(w, job.site).tile : NATURE_KINDS.includes(job.kind) ? natureLegTile(w, p, job) : job.tile);

/** ลำดับตัวเลือกงานตามอาชีพ : ยาม = งานของป้อม (หอก) แล้วยืนเวร · นักสำรวจ = ของกำนัลแล้วสำรวจ · คนขนส่งและว่างงาน = ของกำนัลก่อน */
function jobOrder(w, p) {
  if (p.role === ROLE_WARRIOR) return [pickStaff, stayNear(pickGuard)];
  if (p.role === ROLE_SCOUT) return [stayNear(pickGift), stayNear(pickScout)];
  if (p.role === ROLE_CARRIER) return [stayNear(pickGift), pickHaul];
  if (p.role === ROLE_FORAGER) return [pickGather];
  if (isNatureRole(p.role)) return isPathB(w) ? [stayNear(pickWild), pickHaul, pickBuild, pickGather] : [stayNear(pickWild), pickHaul];   // Path B คนน้อย : แหล่งหมดก็ไปช่วยงานอื่น ไม่ยืนว่าง
  return p.role === null ? [stayNear(pickGift), pickBuild, pickHaul] : p.role === ROLE_BUILDER ? [pickBuild, pickHaul] : [pickStaff, pickHaul];
}

// ---------- เด็กช่วยงาน (LIFE_STAGES.child) ----------
const KID = LIFE_STAGES.child;
/** เด็กที่อายุถึง workFromAge : ช่วยขนของและเก็บของป่าเบา ๆ (KID.works) ในรัศมี KID.workRadius รอบจุดรวม ด้วยแรงของวัยเด็ก */
const isHelper = (w, p) => lifeStageOf(w, p) === 'child' && ageOf(w, p) >= KID.workFromAge;
/** เด็กโตถามหางานได้ไหม tick นี้ : หางานไม่เจอแล้วรอ KID.retryTicks ก่อนถามใหม่ (ไม่ค้นทุก tick) */
const helperMayPick = (w, p) => isHelper(w, p) && w.tick >= (p.kidRetry ?? 0);
/** หน่วยที่คนนี้แบกได้ต่อเที่ยว : ผู้ใหญ่ = carryLimit · เด็ก = × carryMult ปัดลง (ของหนักแบกไม่ไหว = 0) */
const loadOf = (w, p, res) => Math.floor(carryLimit(res, carryCapOf(p)) * (lifeStageOf(w, p) === 'child' ? KID.carryMult : 1));
/** งานของเด็กโต : ขนในหมู่บ้านก่อน แล้วเก็บของป่าใกล้จุดรวม */
function kidJobs(ctx) {
  const near = (w) => (idx) => hexDist(w.map.tiles[idx], w.map.tiles[ctx.anchor]) <= KID.workRadius;
  return [(w, p) => pickHaul(w, p, near(w)), (w, p) => pickGather(w, p, near(w))];
}

/** เลือกงานให้คนที่ว่าง : ช่างก่อสร้างและว่างงาน = ก่อสร้างก่อนแล้วขน · คนขนส่ง = ขนอย่างเดียว · คนเก็บของ = เก็บของ · คนประจำอาคาร = งานของอาคารก่อนแล้วขน · เด็กโต = kidJobs */
function pickJob(w, p, ctx) {
  const near = ctx.stay && ctx.stay(p), garden = pickGarden(w, p, 'WORK', near);
  if (garden) return garden;
  for (const pick of lifeStageOf(w, p) === 'child' ? kidJobs(ctx) : jobOrder(w, p)) {
    const job = pick(w, p, near);
    if (job) return job;
  }
  return null;
}

// ---------- สวนผักหลังบ้าน (GARDEN · fields.js) ----------
const GARDEN_KIND = 'garden', GARDEN_TASK = 'garden_', ROLE_FARMER = 'farmer';
/** นาทีของวันของคนนี้ (เหลื่อมตาม id เหมือนตารางวัน) */
const localMinute = (w, p) => mod(clockOf(w).minute - jitterOf(p.id), MINUTES_PER_DAY);
/** ดูแลแปลงของบ้าน house ได้ตอนนี้ไหม : ต้องเป็นผู้ดูแลของบ้านนั้น (gardenKeepers) · เด็กโต = ช่วงทำงาน · แม่ = ช่วงสั้น GARDEN.motherWindows (เช้าก่อนงาน · เย็นท้ายงาน) */
function mayGarden(w, p, behavior, house) {
  if (!house || !hasGarden(house) || p.home !== house.id) return false;
  const k = gardenKeepers(w, house);
  if (!k || !k.people.includes(p)) return false;
  return k.kind === 'kid' ? behavior === 'WORK' : motherHours(localMinute(w, p));
}
/** งานแปลงผักของบ้านตัวเอง : มีงานในแปลง และยังไม่มีคนอื่นทำอยู่ · ไม่มี = null */
function pickGarden(w, p, behavior, near = null) {
  const house = p.home === null ? null : siteOf(w, p.home);
  if (!house || (near && !near(house.tile)) || !gardenAction(house) || !mayGarden(w, p, behavior, house)) return null;
  if (w.people.some((q) => q !== p && q.job && q.job.kind === GARDEN_KIND && q.job.site === house.id)) return null;
  return { kind: GARDEN_KIND, site: house.id };
}
/** ผู้ดูแลลงมือ 1 tick ที่แปลง (ฝีมือชาวไร่) · ไม่มีงานเหลือ = จบงาน */
function runGarden(w, p, j) {
  const site = siteOf(w, j.site), task = site ? gardenAction(site) : null, spent = task ? gardenStep(w, site, laborPerTick(w, p, ROLE_FARMER)) : 0;
  if (spent <= 0) return endJob(p);
  p.state = 'work';
  p.task = GARDEN_TASK + task;
  return undefined;
}

// ---------- คำสั่ง "ฉันไปช่วยที่นี่" (w.pioneer.order · life.js) ----------
/** เก็บของชนิด res ที่ช่อง tile ไปลง sink (ไม่ระบุ = คลังใกล้สุด) · ไม่ไหว/ไม่มีที่วาง/เดินไม่ถึง = null */
function gatherAt(w, p, res, tile) {
  const stand = standFor(w, tile, res), loose = res === 'wood' && looseWood(w, tile) > 0;
  const n = Math.min(gatherUnits(w, res), loadOf(w, p, res), loose ? looseWood(w, tile) : tileGoods(w, tile)[res]);
  if (stand === null || n <= 0 || !findRoute(w, p.at, stand, p)) return null;
  const sink = findSink(w, res, stand, n);
  if (!sink || !reserveRoom(sink, res, n)) return null;
  return { kind: 'gather', res, tile, n, to: sink.id, leg: 0, work: 0, ...(stand === tile ? {} : { stand }), ...(loose ? { loose } : {}) };
}
/** เก็บวัสดุที่งานก่อสร้าง site ยังขาดมาลงหน้างานตรง ๆ (จองที่ว่างของ site) */
function gatherFor(w, p, site, near) {
  for (const res of Object.keys(site.need)) {
    if (!GATHER[res]) continue;
    const n = Math.min(gatherUnits(w, res), loadOf(w, p, res), roomFor(site, res)), tile = n > 0 ? nearestGatherTile(w, p, res, n, near) : null;
    if (tile !== null && reserveRoom(site, res, n)) return { kind: 'gather', res, tile, n, to: site.id, leg: 0, work: 0 };
  }
  return null;
}
/** ขนของเข้าหรือออกจาก site ตามคำขอที่มีอยู่ */
function haulAt(w, p, site, near) {
  for (const r of haulRequests(w)) {
    const plan = planHaul(w, p, r);
    if (plan && (plan.src.id === site.id || plan.dst.id === site.id) && (!near || (near(plan.src.tile) && near(plan.dst.tile)))) return claimHaul(w, plan);
  }
  return null;
}
/** ช่วยงานที่กำลังสร้าง : ลงแรง · ของไม่ครบ = ขนมา ไม่มีให้ขน = ไปเก็บมา */
function helpBuild(w, p, site, near) {
  const r = workRequests(w).filter((x) => x.site === site.id), free = (x, s) => x.free - claimsOn(w, s, p);
  return nearestRequest(w, p, r, free, near) ? { kind: 'build', site: site.id } : haulAt(w, p, site, near) || gatherFor(w, p, site, near);
}
/** ช่วยงานประจำของอาคารที่เสร็จแล้ว : งานของคนประจำ (แปลง เตา คอก) งานป่าและน้ำ เวรป้อม สำรวจ · ไม่มี = ขนของของอาคารนั้น */
function helpStaff(w, p, site, near) {
  const fields = w.sites.filter((s) => s.home === site.id && !s.cancelled), ids = new Set([site.id, ...fields.map((s) => s.id)]);
  const r = nearestRequest(w, p, workRequests(w).filter((x) => ids.has(x.site) && STAFF_KINDS.includes(x.kind)), (x) => x.free, near);
  if (r) return { kind: r.kind, site: r.site, role: r.role };
  const raw = fields.find(isBuilding), pick = siteDef(site).role !== p.role ? null : isNatureRole(p.role) ? pickNatureJob : p.role === ROLE_WARRIOR ? pickGuard : p.role === ROLE_SCOUT ? pickScout : null;
  return (raw && helpBuild(w, p, raw, near)) || (pick && stayNear(pick)(w, p, near)) || haulAt(w, p, site, near);
}
/** ตัวฉันในช่วงทำงานที่มือว่าง : งานไม่ตรงคำสั่ง = หางานของเป้าก่อน ได้แล้วจึงปล่อยงานเดิม (คืนการจองครบ) · เป้ายังไม่มีอะไรให้ทำตอนนี้ = ทำงานปกติไปก่อน · หนีภัยอยู่ = ปล่อยงานของคำสั่ง */
function followOrder(w, p, ctx) {
  const o = w.pioneer.order, mine = p.job && onOrder(w, o, p.job), near = ctx.stay && ctx.stay(p);
  if (fleeIntent(w, p, ctx)) { if (mine) releaseJob(w, p); return; }
  if (mine) return;
  const old = p.job, site = o.kind === 'site' ? siteOf(w, o.site) : null;
  if (o.kind === 'tile' && near && !near(o.tile)) return;
  const job = o.kind === 'tile' ? gatherAt(w, p, o.mode, o.tile) : !site ? null : isBuilding(site) ? helpBuild(w, p, site, near) : helpStaff(w, p, site, near);
  if (!job) { p.job = old; return; }
  p.job = old;
  releaseJob(w, p);
  p.job = job;
  p.wanderGoal = null;
}

// ====================== ลงมือ ======================
/** ช่องที่ต้องไปยืนในขาปัจจุบันของงาน (ปลายทางหายไป = ยืนอยู่ที่เดิม) */
function legTile(w, p) {
  if (p.job.kind === 'gather') return p.job.stand ?? p.job.tile;
  if (NATURE_KINDS.includes(p.job.kind)) return natureLegTile(w, p, p.job);
  if (p.job.kind === 'scout') return p.job.tile;
  if (p.job.kind === 'guard') return guardTile(w, p, p.job);
  if (p.job.kind === 'gift' && p.job.leg === 1) return w.tribe.camp;
  const j = p.job, site = siteOf(w, j.kind === 'haul' ? (j.leg === 0 ? j.from : j.to) : j.kind === 'gift' ? j.from : j.site), stand = site ? workTile(w, site) : null;
  return stand === null ? p.at : stand;
}

function endJob(p) {
  p.job = null;
  p.task = null;
  p.state = 'stand';
}

/** นาทีแรงงานต่อ tick = นาทีต่อ tick × laborMult ของวัย × ความเร็วตามฝีมือ (skill 0..1 → 1..speedAtFull) */
export function laborPerTick(w, p, role = ROLE_BUILDER) {
  const skill = p.skill[role] ?? 0;
  return GAME_META.minutesPerTick * LIFE_STAGES[lifeStageOf(w, p)].laborMult * (1 + (LIFE.skill.speedAtFull - 1) * skill) * (p.sick ? EXPOSURE.sickWorkMult : 1) * droughtWorkMult(w);
}

const gainSkill = (p, role, spent) => { p.skill[role] = Math.min(1, (p.skill[role] ?? 0) + (LIFE.skill.gainPerWorkDay * spent) / WORK_MIN_PER_DAY); };

/** คนประจำลงมือหนึ่ง tick ที่อาคารผลิต (นาทีแรงงานคูณฝีมือของอาชีพ) · ทำต่อไม่ได้ (ของไม่ครบ ผลผลิตเต็ม งานของวันครบ) = จบงานแล้วเลือกใหม่ */
function runStaff(w, p, j) {
  const site = siteOf(w, j.site);
  if (!site || !isDone(site) || site.cancelled) return endJob(p);
  const role = j.role ?? p.role, spent = STAFF_STEP[j.kind](w, site, laborPerTick(w, p, role));   // j.role = งานที่ตัวฉันไปช่วยนอกอาชีพ
  if (spent <= 0) return endJob(p);
  p.state = 'work';
  p.task = j.kind;
  gainSkill(p, role, spent);
  return undefined;
}

/** ช่างลงมือหนึ่ง tick ที่หน้างาน · ที่เต็ม/ของไม่ครบ/งานเสร็จ = จบงาน (วนเลือกงานใหม่) */
function runBuild(w, p, j) {
  const site = siteOf(w, j.site);
  if (!site || !addWorker(w, site, p.id)) return endJob(p);
  const spent = labor(w, site, laborPerTick(w, p));
  if (spent <= 0) { removeWorker(site, p.id); return endJob(p); }
  p.state = 'work';
  p.task = site.stage === BUILD.stages[1] || site.stage === BUILD.stages[0] ? 'clear' : 'build';
  gainSkill(p, ROLE_BUILDER, spent);
  if (!isBuilding(site)) endJob(p);
  return undefined;
}

/** ถึงต้นทาง : หยิบของที่จองไว้ขึ้นบ่า (ใช้ 1 tick = HAUL.handleMin) */
function pickUp(w, p, j) {
  const src = siteOf(w, j.from), dst = siteOf(w, j.to), got = src ? take(w, src, j.res, j.n) : 0;
  if (got < j.n && dst) release(w, dst, 'coming', j.res, j.n - got);
  if (got <= 0) return endJob(p);
  p.carry = { res: j.res, n: got };
  j.n = got;
  j.leg = 1;
  return undefined;
}

/** ถึงปลายทาง : วางของลง site (ปลายทางหายไป = หาที่เก็บใหม่) */
function dropOff(w, p, j) {
  const dst = siteOf(w, j.to);
  if (!dst || dst.cancelled) return retarget(w, p, j);
  deliver(w, dst, j.res, p.carry.n);
  p.carry = null;
  return endJob(p);
}

/** คนเก็บของยืนทำงานที่ช่อง GATHER.hours (นาทีแรงงานคูณฝีมือ) · ครบแล้วเอาของออกจากธรรมชาติขึ้นบ่า แล้วเปลี่ยนเป็นงานแบกไปคลังที่จองไว้ (ได้น้อยกว่าที่จอง = คืนที่ว่างส่วนเกิน) */
function runGather(w, p, j) {
  p.state = 'work';
  p.task = 'gather';
  const spent = laborPerTick(w, p, ROLE_FORAGER);
  j.work += spent;
  gainSkill(p, ROLE_FORAGER, spent);
  if (j.work < GATHER[j.res].hours * MIN_PER_HOUR) return undefined;
  const got = (j.loose ? takeLooseWood(w, j.tile, j.n) : takeFromNature(w, j.res, j.tile, j.n)), dst = siteOf(w, j.to);
  if (dst && got < j.n) release(w, dst, 'coming', j.res, j.n - got);
  if (got <= 0) return endJob(p);
  p.carry = { res: j.res, n: got };
  p.job = { kind: 'haul', res: j.res, n: got, from: null, to: j.to, leg: 1 };
  return undefined;
}

function runJob(w, p) {
  const j = p.job;
  if (j.kind === 'gather') return runGather(w, p, j);
  if (NATURE_KINDS.includes(j.kind)) return runNature(w, p, j);
  if (j.kind === 'build') return runBuild(w, p, j);
  if (STAFF_KINDS.includes(j.kind)) return runStaff(w, p, j);
  if (j.kind === 'guard') return runGuard(p);
  if (j.kind === 'scout') return runScout(p, j);
  if (j.kind === GARDEN_KIND) return runGarden(w, p, j);
  p.state = 'stand';
  p.task = j.kind === 'gift' ? 'gift' : 'haul';
  if (j.kind === 'gift') return j.leg === 0 ? pickUp(w, p, j) : giveGift(w, p, j);
  return j.leg === 0 ? pickUp(w, p, j) : dropOff(w, p, j);
}

/** คนอาชีพป่าและน้ำลงมือ 1 tick (wildlife.js) · ฝีมือเพิ่มตามนาทีที่ทำจริง */
function runNature(w, p, j) {
  const spent = runNatureJob(w, p, j, laborPerTick(w, p, p.role));
  if (spent > 0) gainSkill(p, p.role, spent);
}

/** ปลายทางของที่แบกอยู่ใช้ไม่ได้แล้ว : ปล่อยที่ว่างเดิม แล้วจองคลังที่ใกล้และมีที่ว่าง (ไม่มี = ถือไว้รอ ลองใหม่ทุก tick) */
function retarget(w, p, j) {
  const old = siteOf(w, j.to);
  if (old) release(w, old, 'coming', j.res, j.n);
  const sink = findSink(w, j.res, p.at, j.n);
  j.to = sink && reserveRoom(sink, j.res, j.n) ? sink.id : null;
}

/** ปล่อยงานที่ถืออยู่ : ช่าง = ออกจากรายชื่อช่าง · ขนที่ยังไม่ได้รับ = ปล่อย held ที่ต้นทาง · coming ที่ปลายทางปล่อยเสมอ */
export function releaseJob(w, p) {
  const j = p.job;
  if (!j) return;
  if (j.kind === 'build') {
    const site = siteOf(w, j.site);
    if (site) removeWorker(site, p.id);
  } else if (!STAFF_KINDS.includes(j.kind) && !POST_KINDS.includes(j.kind)) {
    const src = siteOf(w, j.from), dst = siteOf(w, j.to);
    if (j.leg === 0 && src) release(w, src, 'held', j.res, j.n);
    if (dst) release(w, dst, 'coming', j.res, j.n);
  }
  endJob(p);
}

/** เอาคนออกจากโลก (ตาย) : ปล่อยงานและการจองทั้งหมด · ของที่แบกอยู่หายไป (ledger.lost) · คืน true เมื่อพบคน */
export function removePerson(w, personId, cause = null) {
  const i = w.people.findIndex((q) => q.id === personId);
  if (i < 0) return false;
  const p = w.people[i];
  releaseJob(w, p);
  if (p.carry && w.ledger[p.carry.res]) w.ledger[p.carry.res].lost += p.carry.n;
  p.carry = null;
  w.people.splice(i, 1);
  pioneerFallen(w, p, cause);
  return true;
}

/** ตรวจงานทุก tick : ผิดช่วง WORK = เลิกงาน (ยกเว้นกำลังแบกของ → ส่งให้ถึงก่อน) · site หายหรือถูกยกเลิก = เลิก/หาปลายทางใหม่ */
function syncJob(w, p, behavior) {
  const j = p.job;
  if (!j) return;
  if (j.kind === GARDEN_KIND) { if (!mayGarden(w, p, behavior, siteOf(w, j.site))) releaseJob(w, p); return; }
  if (j.kind === 'build') {
    const site = siteOf(w, j.site);
    if (behavior !== 'WORK' || !site || !isBuilding(site)) releaseJob(w, p);
    return;
  }
  if (STAFF_KINDS.includes(j.kind) || POST_KINDS.includes(j.kind)) {
    const site = siteOf(w, j.site);
    if (behavior !== 'WORK' || !site || !isDone(site) || site.cancelled) releaseJob(w, p);
    return;
  }
  if (j.kind === 'gift') return syncGift(w, p, j, behavior);
  if (NATURE_KINDS.includes(j.kind)) {   // หมดเวลางาน : แบกอยู่ = แบกกลับที่ทำงานก่อน · ยังไม่ได้ของ = เลิก
    if (behavior !== 'WORK') { if (p.carry) natureToHaul(w, p); else releaseJob(w, p); }
    return undefined;
  }
  if (j.leg === 0) {
    const dst = siteOf(w, j.to);
    if (behavior !== 'WORK' || !dst || dst.cancelled) releaseJob(w, p);
    return;
  }
  const dst = siteOf(w, j.to);
  if (!dst || dst.cancelled) retarget(w, p, j);
}

// ====================== ภัย : หนี ยาม นักสำรวจ ของกำนัล (ใบ E3 · DESIGN 8, 9) ======================
/** ค่าที่ไม่อยู่ใน gameDb (ตั้งโดย E3 · จูนใน E5) : ยามไล่ศัตรูที่หนีออกนอกรัศมีป้อมได้อีกกี่ช่อง · นักสำรวจหยุดดูรอบที่ถึงกี่ tick · ลองหาที่สำรวจที่เดินถึงได้กี่ช่อง */
const GUARD_LEASH = 3, SCOUT_PAUSE = 12, SCOUT_TRIES = 8;
const ROLE_WARRIOR = 'warrior', ROLE_SCOUT = 'scout', SHIFT_NIGHT = 'night', SHIFT_DAY = 'day', FOG_EDGE = 2;
/** งานที่ยืนประจำจุด (ไม่ใช่งานขน) : ยามที่ป้อม · นักสำรวจที่เดินไปจุดหน้าหมอก */
const POST_KINDS = Object.freeze(['guard', 'scout', 'garden']);
const tileOf = (w, idx) => w.map.tiles[idx];

/** ศัตรูที่กำลังจากไป (สัตว์ถอยกลับถิ่น โจรหนีออกแผนที่) ไม่ไล่ใคร : คนไม่ต้องวิ่งหนี */
const menacing = (a) => a.mode !== CREATURE_MODE.retreat && a.mode !== CREATURE_MODE.flee;

/** ศัตรูที่เป็นภัยตอนนี้ : สัตว์ป่า โจร และคนป่าเมื่อเป็นศัตรู */
export const foesOf = (w) => w.animals.filter((a) => a.type !== CREATURE.tribe || w.tribe.relation === 'hostile');

/** ที่หลบภัย : ป้อมยาม ป้อมหน้าด่าน และกองไฟที่ติดอยู่ (idx ช่อง) · shelters = ที่หลบที่เป็นอาคาร (เข้าไปข้างในได้ · กองไฟไม่ใช่) */
function refugeTiles(w) {
  const live = (s) => isDone(s) && !s.cancelled, shelters = new Set([...w.sites.filter((s) => live(s) && ['watchtower', 'outpost'].includes(s.type)).map((s) => s.tile)]);
  const fires = w.sites.filter((s) => live(s) && isFireSite(s) && s.lit).map((s) => s.tile);
  return { tiles: [...new Set([...shelters, ...fires])], shelters };
}

/** ศัตรูที่ใกล้ช่อง at ที่สุด : { foe, d } (ระยะเท่ากันเอา id ต่ำ) */
function nearestFoe(w, at, foes) {
  let best = { foe: null, d: Infinity };
  for (const foe of foes) {
    const d = hexDist(tileOf(w, at), tileOf(w, foe.at));
    if (d < best.d) best = { foe, d };
  }
  return best;
}

/** ก้าวเดียวที่ไกลจากศัตรูที่สุด (ช่องเดินได้ ไม่มีอาคาร) · ไม่มี = อยู่ที่เดิม */
function stepAway(w, p, foe) {
  let best = p.at, bestD = hexDist(tileOf(w, p.at), tileOf(w, foe.at));
  for (let e = 0; e < 6; e++) {
    const n = neighbor(w.map, tileOf(w, p.at), e);
    if (!n || !isWalkable(w, n) || hasSite(w, n) || !canStep(w, tileOf(w, p.at), n)) continue;
    const d = hexDist(n, tileOf(w, foe.at));
    if (d > bestD || (d === bestD && best !== p.at && n.idx < best)) { best = n.idx; bestD = d; }
  }
  return best;
}

/** คนที่ไม่ใช่นักรบเห็นศัตรูในระยะ COMBAT.fleeRadius → วิ่งไปที่หลบภัยที่ไกลจากศัตรูกว่าที่ยืนอยู่ (ใกล้ตัวที่สุด) · ถึงที่หลบแล้วอยู่ต่อ (อาคาร = เข้าไปข้างใน ศัตรูไม่ตี) · ไม่มีที่หลบ = ก้าวหนี · ไม่ต้องหนี = null */
function fleeIntent(w, p, ctx) {
  if (!ctx.foes.length || p.role === ROLE_WARRIOR || p.state === 'sleep') return null;
  const { foe, d } = nearestFoe(w, p.at, ctx.foes);
  if (d > COMBAT.fleeRadius) return null;
  if (ctx.refuges.includes(p.at)) return { tile: p.at, rest: ctx.shelters.has(p.at) ? 'inside' : 'stand', flee: true };
  const away = ctx.refuges.filter((r) => hexDist(tileOf(w, r), tileOf(w, foe.at)) > d)
    .sort((a, b) => hexDist(tileOf(w, p.at), tileOf(w, a)) - hexDist(tileOf(w, p.at), tileOf(w, b)) || a - b);
  return { tile: away.length ? away[0] : stepAway(w, p, foe), rest: 'stand', flee: true };
}

// ---------- ยามและกะ ----------
/** กะของนักรบ : เรียงตาม id คนแรกกะกลางคืน คนต่อไปสลับกะกลางวัน (UNITS.warrior.nightShift) · คนอื่น = กะกลางวัน */
function assignShifts(w) {
  for (const p of w.people) p.shift = SHIFT_DAY;
  if (!UNITS.warrior.nightShift) return;
  w.people.filter((p) => p.role === ROLE_WARRIOR).sort((a, b) => a.id - b.id).forEach((p, i) => { if (i % 2 === 0) p.shift = SHIFT_NIGHT; });
}

const guardRadiusOf = (site) => siteDef(site).guardRadius ?? UNITS.warrior.guardRadius;

/** ศัตรูที่ยามจะสู้ : เป้าเดิม (j.chase) ถ้ายังอยู่ในรัศมีป้อม + GUARD_LEASH · ไม่งั้นศัตรูที่ใกล้ป้อมที่สุดในรัศมี guardRadius · ไม่มี = null */
function guardTarget(w, j, site) {
  const post = tileOf(w, site.tile), foes = foesOf(w);
  const cur = foes.find((a) => a.id === j.chase);
  if (cur && hexDist(post, tileOf(w, cur.at)) <= guardRadiusOf(site) + GUARD_LEASH) return cur;
  const near = foes.filter((a) => hexDist(post, tileOf(w, a.at)) <= guardRadiusOf(site)).sort((a, b) => hexDist(post, tileOf(w, a.at)) - hexDist(post, tileOf(w, b.at)) || a.id - b.id);
  j.chase = near.length ? near[0].id : null;
  return near[0] || null;
}

/** ช่องที่ยามต้องไปยืน : ไม่มีศัตรู = ที่ป้อม · มีศัตรู = เข้าไปประชิด (ถึงแล้วอยู่ที่เดิม) */
function guardTile(w, p, j) {
  const site = siteOf(w, j.site);
  if (!site) return p.at;
  const foe = guardTarget(w, j, site);
  if (!foe) return site.tile;
  return hexDist(tileOf(w, p.at), tileOf(w, foe.at)) <= 1 ? p.at : foe.at;
}

/** ยามที่ป้อมของตัวเองมีศัตรูในรัศมี ต้องตื่นมาสู้ แม้ถึงเวลานอน */
function onAlert(w, p) {
  const post = p.post == null ? null : siteOf(w, p.post);
  if (!post || !isDone(post) || post.cancelled) return false;
  return foesOf(w).some((a) => hexDist(tileOf(w, post.tile), tileOf(w, a.at)) <= guardRadiusOf(post));
}

/** พฤติกรรมที่ใช้จริง : นักรบกะกลางคืนสลับ (ช่วงนอน = เข้าเวร · ช่วงทำงาน = นอน) · นักรบที่ป้อมมีศัตรูในรัศมี = เข้าเวรทันที */
function dutyBehavior(w, p, behavior) {
  if (p.role !== ROLE_WARRIOR) return behavior;
  if (onAlert(w, p)) return 'WORK';
  if (p.shift !== SHIFT_NIGHT) return behavior;
  return behavior === 'SLEEP' ? 'WORK' : behavior === 'WORK' ? 'SLEEP' : behavior;
}

/** ป้อมยามที่ยังมีที่ว่างยาม (ที่ประจำเดิม p.post ก่อน แล้วที่ใกล้สุดตามเส้นทาง) → งาน guard · ไม่มี = null */
function pickGuard(w, p) {
  const taken = new Map();
  for (const q of w.people) if (q !== p && q.job && q.job.kind === 'guard') taken.set(q.job.site, (taken.get(q.job.site) || 0) + 1);
  const posts = w.sites.filter((s) => s.type === 'watchtower' && isDone(s) && !s.cancelled && (taken.get(s.id) || 0) < siteDef(s).slots);
  const mine = posts.find((s) => s.id === p.post);
  const site = mine || posts.sort((a, b) => hexDist(tileOf(w, p.at), tileOf(w, a.tile)) - hexDist(tileOf(w, p.at), tileOf(w, b.tile)) || a.id - b.id).find((s) => findRoute(w, p.at, s.tile, p));
  if (!site) return null;
  p.post = site.id;
  p.work = site.id;
  return { kind: 'guard', site: site.id, chase: null };
}

function runGuard(p) {
  p.state = 'stand';
  p.task = 'guard';
}

// ---------- นักสำรวจ ----------
/** ช่องขอบหมอก (vis 2) ที่เดินถึงได้และใกล้คนที่สุด · ไม่มี = null */
function fogEdgeGoal(w, p) {
  const me = tileOf(w, p.at), cand = [];
  for (const t of w.map.tiles) if (w.vis[t.idx] === FOG_EDGE && isWalkable(w, t) && !hasSite(w, t)) cand.push({ idx: t.idx, d: hexDist(me, t) });
  cand.sort((a, b) => a.d - b.d || a.idx - b.idx);
  const hit = cand.slice(0, SCOUT_TRIES).find((c) => findRoute(w, p.at, c.idx, p));
  return hit ? hit.idx : null;
}

/** นักสำรวจไปที่ขอบหมอกที่ใกล้ที่สุด (ไม่มีขอบให้ไป = ยืนที่ป้อม) → งาน scout · ไม่มีป้อมหน้าด่าน = null */
function pickScout(w, p) {
  const posts = w.sites.filter((s) => s.type === 'outpost' && isDone(s) && !s.cancelled);
  if (!posts.length) return null;
  const home = posts.find((s) => s.id === p.post) || posts[0], goal = fogEdgeGoal(w, p);
  p.post = home.id;
  p.work = home.id;
  return { kind: 'scout', site: home.id, tile: goal === null ? home.tile : goal, wait: 0 };
}

/** ถึงจุดสำรวจแล้วหยุดดู SCOUT_PAUSE tick แล้วจบงาน (เลือกจุดใหม่) */
function runScout(p, j) {
  p.state = 'stand';
  p.task = 'scout';
  j.wait += 1;
  if (j.wait >= SCOUT_PAUSE) endJob(p);
}

// ---------- ของกำนัลคนป่า ----------
const giftInflight = (w, res) => w.people.reduce((n, p) => n + (p.job && p.job.kind === 'gift' && p.job.res === res ? p.job.n : 0), 0);

/** ของกำนัลที่ยังต้องส่งอีก : [[res, n]] = ที่ต้องมี − ที่ส่งถึงแล้ว − ที่คนกำลังแบกไป · ไม่มีคำสั่ง = [] */
export function giftOutstanding(w) {
  if (!w.gift) return [];
  return Object.entries(w.gift.need).map(([res, n]) => [res, n - (w.gift.given[res] || 0) - giftInflight(w, res)]).filter(([, n]) => n > 0);
}

/** รับของกำนัลจากคลังที่ใกล้ (จองไว้) ไปส่งค่ายคนป่า → งาน gift · ไม่มีคำสั่ง/ของ/ทางไป = null */
function pickGift(w, p) {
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
function giveGift(w, p, j) {
  w.gift.given[j.res] = (w.gift.given[j.res] || 0) + p.carry.n;
  ledgerAdd(w, j.res, 'used', p.carry.n);
  p.carry = null;
  endJob(p);
}

/** ส่งของกำนัลไม่ได้ (ค่ายไปไม่ถึง/คำสั่งหมดแล้ว) : เปลี่ยนเป็นงานขนกลับคลัง (ไม่มีที่ว่าง = ถือไว้รอ) */
function returnGift(w, p, j) {
  const sink = findSink(w, j.res, p.at, j.n);
  p.job = { kind: 'haul', res: j.res, n: j.n, from: null, to: sink && reserveRoom(sink, j.res, j.n) ? sink.id : null, leg: 1 };
}

function syncGift(w, p, j, behavior) {
  if (j.leg === 1) return w.gift ? undefined : returnGift(w, p, j);
  if (behavior !== 'WORK' || !w.gift || !siteOf(w, j.from)) releaseJob(w, p);
  return undefined;
}

// ====================== คบเพลิง (TORCH) ======================
/** ช่องนี้อยู่ในรัศมีกลัวไฟของกองไฟที่ติดอยู่ไหม */
const nearLitFire = (w, at) => w.sites.some((s) => isFireSite(s) && s.stage === 'done' && s.lit && hexDist(w.map.tiles[s.tile], w.map.tiles[at]) <= siteDef(s).scareWildlifeRadius);

/** ถือคบเพลิงที่จุดแล้วไหม : ช่วงมืด · ตื่นและกำลังเดิน · อยู่นอกรัศมีกองไฟที่ติดอยู่ · ไม่ใช้ทรัพยากร */
const holdsTorch = (w, p, minute) => isDark(minute) && p.state === 'walk' && !nearLitFire(w, p.at);

/** เดินคนทุกคน 1 tick (เรียงตาม w.people = ตาม id) */
export function stepAgents(w) {
  const ctx = dayContext(w);
  tendCamps(w);
  syncOrder(w);
  for (const p of [...w.people]) { stepPerson(w, p, ctx); p.torch = holdsTorch(w, p, ctx.minute); }
}
