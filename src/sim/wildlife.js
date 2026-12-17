// wildlife.js — ธรรมชาติที่มีชีวิต (H4 · GAME_BIBLE 13) : ฝูงกวาง (เดินในถิ่น หนีคน ออกลูกฤดูใบไม้ผลิ ถูกล่าหมดแล้วฝูงใหม่มาจากหมอกที่ไกลขึ้น) · จุดปลาชุมบนช่องน้ำ (ปลาเพิ่มรายวัน หมดแล้วย้ายจุด)
//   ต้นไม้ 4 ระยะ ตอ ท่อนไม้ ซากกวาง (H13) · งานของอาชีพป่าและน้ำ : คนตัดไม้ คนปลูกต้นไม้ นายพราน คนตกปลา (H5 H6 H13 · natureJobs ท้ายไฟล์)
// Pure JS : 0 DOM · ตัวเลขมาจาก WILDLIFE FORESTRY HUNT FISHING ใน gameDb.js · สัตว์และปลาสุ่มผ่าน rand(w, WILD_STREAM) · งานของคนสุ่มผ่านสายหลัก rand(w) · สถานะอยู่ใน w.wild และ w.forest (JSON ล้วน)
// w.wild = { herds: [{ id, home, anchor, mode: 'graze'|'flee', calm, anchorT, members: [{ id, at, to, moveT }] }], fish: [{ id, tile, fish, grow }], fishTarget, lost, restockIn }
// w.forest = { young: { [tile]: [วันโต] } (กล้า ต้นเล็ก ต้นรุ่น) · stumps: { [tile]: [วันที่ตัด] } · fallen: { [tile]: [{ units, tier }] } (ต้นที่ล้มแล้วยังไม่ตัดท่อน) · ground: { [tile]: { res: n } } (ท่อนไม้ ซากกวาง ยังไม่มีคนแบก) }
// กวาง ต้นไม้ และของที่นอนบนพื้นยังเป็นธรรมชาติ ไม่นับใน ledger : ledger.gathered นับตอนคนหยิบขึ้นบ่า
import { FISHING, FORESTRY, GAME_META, HUNT, LICK, NATURE, OLD_GROWTH, PROSPECT, SEASONS, START, UNITS, WILDLIFE, BUILDINGS, WORK_ZONE } from './gameDb.js';
import { canStep, cliffFace, findRoute, hasSite, hexDist, isRim, isWalkable, neighbor, reachFromStart, tilesWithin } from './map.js';
import { clockAt, clockOf, rand, randInt, siteDef } from './state.js';
import { consumeAt, isDone, ledgerAdd, natureOf, rawWanted, release, reserveRoom, roomFor } from './sites.js';
import { fieldAt } from './fields.js';
import { carryLimit } from './agents.js';
import { inTribeLand } from './hazards.js';

export const WILD_STREAM = 'rw';
const RW_SALT = 0x85ebca6b;
const DEER = WILDLIFE.deer, FISH = WILDLIFE.fish;
const MODE = Object.freeze({ graze: 'graze', flee: 'flee' });
export const DEER_POSE = Object.freeze({ graze: 'graze', walk: 'walk', flee: 'flee' });
const STREAM_TILE = 'stream';
const HUNTER_ROLE = 'hunter', NURSERY = 'nursery';
/** คนที่กวางไม่หนี (หลับ หรืออยู่ในอาคาร) */
const QUIET_STATES = ['sleep', 'inside'];
/** จุดนำของฝูงหนีไกลจากถิ่นได้ไม่เกินกี่เท่าของ homeRadius · ฝูงที่หนีขยับจุดนำทุกกี่ tick · ไม่อยู่ใน gameDb */
const FLEE_RANGE_MULT = 2, FLEE_ANCHOR_TICKS = 2;
const DIR_COUNT = 6;
/** ตัวเลือกใกล้ค่ายอย่างน้อยกี่ช่อง (น้อยกว่านี้ = ขยายไปช่องที่ใกล้ที่สุด) · ไม่อยู่ใน gameDb */
const NEAR_POOL_MIN = 10;

// ====================== ตัวช่วย ======================
const tileOf = (w, idx) => w.map.tiles[idx];
const pick = (w, list) => list[Math.floor(rand(w, WILD_STREAM) * list.length)];
const grazeOk = (w, t) => !!t && DEER.graze.includes(t.type) && isWalkable(w, t) && !hasSite(w, t);

/** เพื่อนบ้านทั้ง 6 ที่ผ่าน keep(t) เรียงตามทิศคงที่ */
function neighborsWhere(w, idx, keep) {
  const out = [], t = tileOf(w, idx);
  for (let e = 0; e < DIR_COUNT; e++) {
    const n = neighbor(w.map, t, e);
    if (n && keep(n)) out.push(n);
  }
  return out;
}

/** สร้างสถานะสัตว์ป่าให้โลกที่ยังไม่มี (โลกใหม่ + บันทึกเก่า) · ฝูงแรกและจุดปลาแรก */
export function initWildlife(w) {
  w.rw = ((w.seed ^ RW_SALT) >>> 0);
  w.wild = { herds: [], fish: [], fishTarget: 0, lost: 0, restockIn: -1 };
  placeFishSpots(w);
  for (let i = 0; i < DEER.herds; i++) spawnHerd(w, DEER.startDist);
}
const wildOf = (w) => { if (!w.wild) initWildlife(w); return w.wild; };

// ====================== จุดปลา ======================
/** ช่องน้ำที่คนยืนตกจากริมฝั่งได้ : ช่อง stream ที่ติดช่องบกที่เดินได้อย่างน้อย 1 ช่อง */
const fishTiles = (w) => w.map.tiles.filter((t) => t.type === STREAM_TILE && neighborsWhere(w, t.idx, (n) => n.type !== STREAM_TILE && isWalkable(w, n)).length > 0);
const farFromSpots = (w, t, spots) => spots.every((s) => hexDist(t, tileOf(w, s.tile)) >= FISH.gap);

function addSpot(w, tile) {
  const spot = { id: w.nextId++, tile, fish: FISH.start, grow: 0 };
  w.wild.fish.push(spot);
  return spot;
}

/** วางจุดปลาแรก : ใกล้ค่าย nearCamp.count จุดก่อน (อยู่ในหมอก คนออกสำรวจแล้วเจอเอง) แล้วสุ่มที่เหลือไปจนครบจำนวนเป้า (ห่างกัน ≥ gap · ที่ไม่พอก็ได้เท่าที่วางได้) */
function placeFishSpots(w) {
  const wild = w.wild, all = fishTiles(w), start = tileOf(w, w.map.start.idx);
  wild.fishTarget = randInt(w, FISH.spots[0], FISH.spots[1], WILD_STREAM);
  const byDist = [...all].sort((a, b) => hexDist(a, start) - hexDist(b, start) || a.idx - b.idx), reach = Math.max(FISH.nearCamp.radius, START.visionRadius);
  for (let i = 0; i < FISH.nearCamp.count; i++) {
    const free = byDist.filter((t) => farFromSpots(w, t, wild.fish)), inRange = free.filter((t) => hexDist(t, start) <= reach);
    const pool = inRange.length >= NEAR_POOL_MIN ? inRange : free.slice(0, NEAR_POOL_MIN);   // แม่น้ำไกลกว่า radius : ใช้ช่องที่ใกล้ที่สุดแทน
    if (!pool.length) continue;
    const spot = pick(w, pool);
    addSpot(w, spot.idx);
  }
  while (wild.fish.length < wild.fishTarget) {
    const cand = all.filter((t) => farFromSpots(w, t, wild.fish));
    if (!cand.length) break;
    addSpot(w, pick(w, cand).idx);
  }
}

/** จุดปลาใหม่ 1 จุดที่ห่างทุกจุดเดิม (และห่างจุดใน old ที่เพิ่งหมดวันนี้) ≥ gap · ไม่มีที่ = ไม่วาง */
function relocateSpot(w, old) {
  const spots = [...w.wild.fish, ...old];
  const cand = fishTiles(w).filter((t) => farFromSpots(w, t, spots));
  if (cand.length) addSpot(w, pick(w, cand).idx);
}

/** คนตกปลาเอาปลาจากจุด : คืนจำนวนที่ได้จริง (≤ n ≤ ปลาที่เหลือ) · จุดที่ปลาหมดจะย้ายในเช้าถัดไป */
export function takeFish(w, spotId, n) {
  const spot = wildOf(w).fish.find((s) => s.id === spotId);
  if (!spot || n <= 0) return 0;
  const got = Math.min(n, spot.fish);
  spot.fish -= got;
  return got;
}

/** ปลาโตรายวัน : ตัวคูณตามฤดู · เศษสะสมใน grow · ถึง max หยุด · จุดที่ปลาหมดย้ายไปเกิดที่อื่น · จุดที่ขาดเทียบเป้าถูกเติม */
function dailyFish(w) {
  const wild = w.wild, mult = FISH.seasonMult[clockOf(w).season], gone = [];
  for (const spot of [...wild.fish]) {
    if (spot.fish <= 0) {
      wild.fish = wild.fish.filter((s) => s !== spot);
      gone.push(spot);
      continue;
    }
    spot.grow += FISH.perDay * mult;
    const whole = Math.floor(spot.grow);
    spot.fish = Math.min(FISH.max, spot.fish + whole);
    spot.grow = spot.fish >= FISH.max ? 0 : spot.grow - whole;
  }
  while (wild.fish.length < wild.fishTarget) {
    const before = wild.fish.length;
    relocateSpot(w, gone);
    if (wild.fish.length === before) break;
  }
}

// ====================== ฝูงกวาง ======================
/** ฝูงใหม่ในระยะ [lo, hi] จากจุดเริ่ม บนช่องกินหญ้าที่ยังมองไม่เห็น (หมอก) · ไม่มีที่ในระยะ = ขยายออกไปไกลขึ้น · ไม่มีเลย = ไม่เกิด */
function spawnHerd(w, [lo, hi]) {
  const start = tileOf(w, w.map.start.idx), land = w.map.tiles.filter((t) => grazeOk(w, t) && w.vis[t.idx] !== 1);
  const dist = (t) => hexDist(t, start);
  let cand = land.filter((t) => dist(t) >= lo && dist(t) <= hi);
  if (!cand.length) cand = land.filter((t) => dist(t) >= lo);
  if (!cand.length) return null;
  const at = pick(w, cand).idx, size = randInt(w, DEER.size[0], DEER.size[1], WILD_STREAM);
  const members = Array.from({ length: size }, () => ({ id: w.nextId++, at, to: at, moveT: 0 }));
  const herd = { id: w.nextId++, home: at, anchor: at, mode: MODE.graze, calm: 0, anchorT: 0, members };
  w.wild.herds.push(herd);
  return herd;
}

/** กวางตัวหนึ่งถูกล่า/ตาย : ออกจากฝูง · ฝูงหมด = ฝูงหายและเริ่มนับวันรอฝูงใหม่ · คืน true เมื่อมีตัวนั้น */
export function removeDeer(w, deerId) {
  const wild = wildOf(w);
  for (const herd of wild.herds) {
    const i = herd.members.findIndex((m) => m.id === deerId);
    if (i < 0) continue;
    herd.members.splice(i, 1);
    if (!herd.members.length) {
      wild.herds = wild.herds.filter((h) => h !== herd);
      if (herd.lick) (wild.lickWait ||= {})[herd.lick] = DEER.restockDays;   // ฝูงของโป่ง : กลับมาที่โป่งเดิม
      else { wild.lost += 1; if (wild.restockIn < 0) wild.restockIn = DEER.restockDays; }
    }
    return true;
  }
  return false;
}

/** กวางทั้งหมด [{ id, herd, at, to, moveT }] (อ่านอย่างเดียว · นายพรานใช้เลือกเป้า) */
export const deerList = (w) => wildOf(w).herds.flatMap((h) => h.members.map((m) => ({ id: m.id, herd: h.id, at: m.at, to: m.to, moveT: m.moveT })));

/** ต้นฤดูใบไม้ผลิ : ฝูงที่ยังไม่เต็มและมีอย่างน้อย 2 ตัว ออกลูก 1 ตัวตามโอกาส breedChance */
function breedHerds(w) {
  const c = clockOf(w);
  if (c.day !== 1 || c.season !== DEER.breedSeason) return;
  for (const herd of w.wild.herds) {
    if (herd.members.length < 2 || herd.members.length >= DEER.maxSize) continue;
    if (rand(w, WILD_STREAM) < DEER.breedChance) herd.members.push({ id: w.nextId++, at: herd.anchor, to: herd.anchor, moveT: 0 });
  }
}

/** ฝูงที่ขาดเทียบเป้า : รอครบ restockDays แล้วมีฝูงใหม่จากหมอก ไกลขึ้นตามจำนวนฝูงที่ถูกล่าหมด */
function restockHerds(w) {
  const wild = w.wild;
  const wildHerds = wild.herds.filter((h) => !h.lick).length;
  if (wild.restockIn < 0 || wildHerds >= DEER.herds) { wild.restockIn = wildHerds >= DEER.herds ? -1 : wild.restockIn; return; }
  wild.restockIn -= 1;
  if (wild.restockIn > 0) return;
  const far = Math.min(DEER.restockMax, DEER.restockFar * wild.lost), [lo, hi] = DEER.startDist;
  spawnHerd(w, [lo + far, hi + far]);
  wild.restockIn = wild.herds.filter((h) => !h.lick).length >= DEER.herds ? -1 : DEER.restockDays;
}

// ====================== โป่งเกลือ ======================
const liveLick = (w, id) => w.sites.find((s) => s.id === id && s.type === LICK_TYPE && isDone(s) && !s.cancelled) || null;
const LICK_TYPE = 'salt_lick';

/** ฝูงใหม่ที่โป่ง (home = ช่องโป่ง) */
function spawnLickHerd(w, lick) {
  const at = lick.tile, size = randInt(w, DEER.size[0], DEER.size[1], WILD_STREAM);
  const members = Array.from({ length: size }, () => ({ id: w.nextId++, at, to: at, moveT: 0 }));
  w.wild.herds.push({ id: w.nextId++, home: at, anchor: at, mode: MODE.graze, calm: 0, anchorT: 0, members, lick: lick.id });
}

/** ต้นฤดู : โป่งที่เสร็จทุกแห่งกินเกลือ LICK.saltPerSeason จากกองของตัวเอง (ไม่พอ = ฤดูนี้ไม่มีฝูงใหม่) */
function feedLicks(w, lick) {
  lick.prod.salted = consumeAt(w, lick, 'salt', LICK.saltPerSeason, 'used') >= LICK.saltPerSeason;
}

/** งานเช้าของโป่ง : โป่งที่เสร็จใหม่ = ฝูงแรกทันที · ฝูงของโป่งที่เสียหายหมด/โป่งหาย = กลายเป็นฝูงป่า · ฝูงที่ถูกล่าหมดกลับมาหลัง restockDays ถ้าฤดูนี้ยังมีเกลือ */
function dailyLicks(w) {
  const wild = w.wild, newSeason = clockOf(w).day === 1;
  for (const h of wild.herds) if (h.lick && !liveLick(w, h.lick)) delete h.lick;
  wild.lickWait ||= {};
  for (const s of w.sites) {
    if (s.type !== LICK_TYPE || !isDone(s) || s.cancelled) continue;
    if (s.prod.salted === undefined || s.prod.salted === null) { s.prod.salted = true; if (!wild.herds.some((h) => h.lick === s.id)) spawnLickHerd(w, s); continue; }
    if (newSeason) feedLicks(w, s);
    const waiting = wild.lickWait[s.id];
    if (waiting === undefined || wild.herds.some((h) => h.lick === s.id)) { delete wild.lickWait[s.id]; continue; }
    wild.lickWait[s.id] = waiting - 1;
    if (wild.lickWait[s.id] > 0 || !s.prod.salted) continue;
    delete wild.lickWait[s.id];
    spawnLickHerd(w, s);
  }
}

/** งานประจำเช้า (step.js MORNING_JOBS) : ปลาโต/ย้ายจุด · กวางออกลูก · ฝูงใหม่ · โป่งเกลือ · วันแรกของเกมยังไม่ทำ */
export function dailyWildlife(w) {
  if (w.tick < GAME_META.ticksPerDay) return;
  wildOf(w);
  dailyFish(w);
  breedHerds(w);
  restockHerds(w);
  dailyLicks(w);
}

// ====================== เดินทุก tick ======================
/** คนที่กวางหนี : ผู้ใหญ่/เด็กที่ตื่นและอยู่นอกอาคาร · นายพราน (role 'hunter') เข้าใกล้ได้ถึง sneakRadius */
const awake = (w) => w.people.filter((p) => !QUIET_STATES.includes(p.state));
const scareRadius = (p) => (p.role === HUNTER_ROLE ? DEER.sneakRadius : DEER.fleeRadius);

/** คนที่ทำให้ฝูงตกใจ (ใกล้ตัวไหนของฝูงเกินรัศมีตัวเอง) : ใกล้ที่สุด · ไม่มี = null */
function scarerOf(w, herd, people) {
  let best = null, bestD = Infinity;
  for (const p of people) {
    const pt = tileOf(w, p.at), r = scareRadius(p);
    for (const m of herd.members) {
      const d = hexDist(tileOf(w, m.at), pt);
      if (d <= r && d < bestD) { best = p; bestD = d; }
    }
  }
  return best;
}

/** จุดนำของฝูงก้าวไป 1 ช่อง : หนี = ห่างจากคนมากที่สุด (ไม่ไกลถิ่นเกิน FLEE_RANGE_MULT) · กินหญ้า = สุ่มในถิ่น (ออกนอกถิ่นแล้วเดินกลับ) */
function moveAnchor(w, herd, from) {
  const home = tileOf(w, herd.home), flee = herd.mode === MODE.flee, range = DEER.homeRadius * (flee ? FLEE_RANGE_MULT : 1);
  const opts = neighborsWhere(w, herd.anchor, (n) => canStep(w, tileOf(w, herd.anchor), n) && grazeOk(w, n) && hexDist(n, home) <= range);
  if (!opts.length) return;
  if (flee && from !== null) {
    const away = (n) => hexDist(n, tileOf(w, from));
    const best = opts.reduce((a, b) => (away(b) > away(a) ? b : a));
    if (away(best) > hexDist(tileOf(w, herd.anchor), tileOf(w, from))) herd.anchor = best.idx;
    return;
  }
  const back = hexDist(tileOf(w, herd.anchor), home) >= DEER.homeRadius;
  herd.anchor = (back ? opts.reduce((a, b) => (hexDist(b, home) < hexDist(a, home) ? b : a)) : pick(w, opts)).idx;
}

/** ตัวในฝูงหนึ่งตัว : ถ้ากำลังเดินก็เดินต่อ · ไม่งั้นตามจุดนำถ้าห่างเกิน (หนี = ติดจุดนำ) หรือขยับเล่นตามโอกาส idleChance */
function stepMember(w, herd, m) {
  const flee = herd.mode === MODE.flee, speed = flee ? DEER.fleeSpeed : DEER.walkSpeed;
  if (m.to !== m.at) {
    m.moveT += speed;
    if (m.moveT >= 1) { m.at = m.to; m.moveT = 0; }
    return;
  }
  const anchor = tileOf(w, herd.anchor), limit = flee ? 1 : DEER.spread, here = tileOf(w, m.at);
  const opts = neighborsWhere(w, m.at, (n) => canStep(w, tileOf(w, m.at), n) && grazeOk(w, n) && hexDist(n, anchor) <= Math.max(limit, 1));
  if (!opts.length) return;
  if (hexDist(here, anchor) > limit) m.to = opts.reduce((a, b) => (hexDist(b, anchor) < hexDist(a, anchor) ? b : a)).idx;
  else if (rand(w, WILD_STREAM) < DEER.idleChance) m.to = pick(w, opts).idx;
}

function stepHerd(w, herd, people) {
  const scarer = scarerOf(w, herd, people);
  if (scarer) { herd.mode = MODE.flee; herd.calm = DEER.calmTicks; herd.from = scarer.at; }
  else if (herd.mode === MODE.flee && --herd.calm <= 0) { herd.mode = MODE.graze; delete herd.from; }
  const every = herd.mode === MODE.flee ? FLEE_ANCHOR_TICKS : DEER.anchorEveryTicks;
  if (++herd.anchorT >= every) { herd.anchorT = 0; moveAnchor(w, herd, herd.mode === MODE.flee ? herd.from ?? null : null); }
  for (const m of herd.members) stepMember(w, herd, m);
}

/** เดินสัตว์ป่า 1 tick (เรียกใน stepTick หลังคนเดิน) */
export function stepWildlife(w) {
  const wild = wildOf(w), people = awake(w);
  for (const herd of wild.herds) stepHerd(w, herd, people);
}

// ====================== ให้ summary.js ======================
/** สัตว์ป่าเล็กที่ภาพวาดเห็นได้ (อยู่ในช่องที่ไม่มีหมอก) : { deer: [{ id, herd, at, to, t, pose }], fish: [{ id, tile, fish, level }] } · level = ปลา ÷ เพดาน (ยิ่งเยอะภาพยิ่งกระโดดถี่) */
export function wildlifeSnapshot(w) {
  if (!w.wild) return { deer: [], fish: [] };
  const seen = (i) => w.vis[i] === 1, deer = [];   // จุดปลาก็เหมือนกวาง : ต้องสำรวจเปิดหมอกก่อนถึงจะเห็น
  for (const h of w.wild.herds) {
    for (const m of h.members) {
      if (!seen(m.at) && !seen(m.to)) continue;
      const pose = h.mode === MODE.flee ? DEER_POSE.flee : m.to !== m.at ? DEER_POSE.walk : DEER_POSE.graze;
      deer.push({ id: m.id, herd: h.id, at: m.at, to: m.to, t: m.moveT, pose, lick: h.lick ?? null });   // lick = id โป่งเกลือของฝูง (ไม่ใช่ฝูงของโป่ง = null)
    }
  }
  const fish = w.wild.fish.filter((s) => seen(s.tile)).map((s) => ({ id: s.id, tile: s.tile, fish: s.fish, level: s.fish / FISH.max }));
  return { deer, fish };
}

// ====================== ป่าไม้ (H13) ======================
const MIN_PER_HOUR = 60, COVER_GRASS = 0, TREE_STAGES = 3, WOOD = 'wood', FOOD = 'food', HIDE = 'hide';
/** สถานะป่า (สร้างเมื่อใช้ครั้งแรก · บันทึกเก่าไม่มีก็สร้างใหม่) */
export function forestOf(w) {
  if (!w.forest) w.forest = { young: {}, stumps: {}, fallen: {}, ground: {} };
  return w.forest;
}
const lenAt = (map, tile) => (map[tile] ? map[tile].length : 0);
const pushAt = (map, tile, v) => { (map[tile] ||= []).push(v); };
const dropEmpty = (map, tile) => { if (map[tile] && !map[tile].length) delete map[tile]; };
const today = (w) => clockOf(w).dayIndex;

/** ที่ว่างให้ปลูกบนช่อง : treesPerForestTile − ต้นโต − กล้า − ตอ − ต้นที่ล้มอยู่ */
const plantRoom = (w, tile) => { const f = forestOf(w); return NATURE.treesPerForestTile - w.trees[tile] - lenAt(f.young, tile) - lenAt(f.stumps, tile) - lenAt(f.fallen, tile); };

/** ชั้นของต้นที่ยืนอยู่บนสุด (ดัชนี trees-1 · ต้นที่คนจะตัดก่อน) : ต้นดั้งเดิม = oldTier · ต้นปลูก = 0 */
export const topTier = (w, tile) => (w.trees[tile] <= w.oldTrees[tile] ? w.oldTier[tile] : 0);
/** เอาต้นบนสุดออก 1 ต้น (ทุกทางที่ต้นหาย) · ถ้าเป็นต้นดั้งเดิม oldTrees ลดตาม · คืนชั้นของต้นนั้น */
export function dropTree(w, tile) {
  const tier = topTier(w, tile);
  if (w.trees[tile] <= w.oldTrees[tile]) w.oldTrees[tile] -= 1;
  w.trees[tile] -= 1;
  return tier;
}
/** ต้นที่ล้มนอนอยู่ : { units, tier } (บันทึกเก่าเก็บเป็นเลขหน่วยไม้ล้วน = ชั้น 0) */
const logOf = (e) => (typeof e === 'number' ? { units: e, tier: 0 } : e);

/** ต้นไม้ต้นหนึ่งถูกตัดหมด (คนเก็บของป่า · sites.js takeFromNature) หรือล้ม (คนตัดไม้) : เหลือตอที่ช่องจนผุ */
export function addStump(w, tile) {
  pushAt(forestOf(w).stumps, tile, today(w));
  natureOf(w).regrow[tile] = today(w);   // บันทึกการตัดของวันนี้ (คนป่าดูว่ามีคนตัดในถิ่นไหม · hazards.js)
}

/** ของที่นอนอยู่บนพื้นที่ช่อง (ท่อนไม้ ซาก) : เพิ่ม n (ลบได้) · หมดแล้วลบช่องทิ้ง */
function groundAdd(w, tile, res, n) {
  const g = forestOf(w).ground, pile = (g[tile] ||= {});
  pile[res] = (pile[res] || 0) + n;
  if (pile[res] <= 0) delete pile[res];
  if (!Object.keys(pile).length) delete g[tile];
  w.rev.nature += 1;
}
const groundOf = (w, tile, res) => (forestOf(w).ground[tile] || {})[res] || 0;

/** กล้าโตของเมื่อวาน (× seasonMult · หนาวหยุด) ครบ growDays = ต้นโตเต็ม 1 ต้น · กล้าบนช่องที่มีอาคารหรือถูกถางหาย */
function growYoung(w, mult) {
  const f = forestOf(w);
  for (const key of Object.keys(f.young)) {
    const tile = Number(key);
    if (hasSite(w, w.map.tiles[tile]) || w.cover[tile] !== COVER_GRASS) { delete f.young[key]; w.rev.nature += 1; continue; }
    const grown = f.young[key].map((g) => g + mult), mature = grown.filter((g) => g >= FORESTRY.growDays).length;
    f.young[key] = grown.filter((g) => g < FORESTRY.growDays);
    w.trees[tile] = Math.min(NATURE.treesPerForestTile, w.trees[tile] + mature);
    dropEmpty(f.young, key);
    if (mult > 0) w.rev.nature += 1;
  }
}

/** ตอที่ครบ stumpRotDays ผุหาย · บันทึกการตัดเก่ากว่าวันนี้ลบทิ้ง (ต้นไม้ไม่งอกเอง) */
function rotStumps(w) {
  const f = forestOf(w), day = today(w), cuts = natureOf(w).regrow;
  for (const key of Object.keys(f.stumps)) {
    const keep = f.stumps[key].filter((d) => day - d < FORESTRY.stumpRotDays);
    if (keep.length !== f.stumps[key].length) w.rev.nature += 1;
    f.stumps[key] = keep;
    dropEmpty(f.stumps, key);
  }
  for (const key of Object.keys(cuts)) if (cuts[key] < day) delete cuts[key];
}

/** งานประจำเช้า : กล้าโต (ตามฤดูของเมื่อวาน) · ตอผุ · วันแรกของเกมยังไม่ทำ */
export function dailyForest(w) {
  if (w.tick < GAME_META.ticksPerDay) return;
  growYoung(w, FORESTRY.seasonMult[clockAt(w, w.tick - GAME_META.ticksPerDay).season]);
  rotStumps(w);
}

/** ป่าที่ภาพวาดต้องรู้ (เฉพาะช่องที่เห็น) : [{ tile, young: [ระยะโต 0..1], stumps, fallen, pile: { wood, food, hide } }]
 *  ระยะของกล้า : < 1/3 กล้า · < 2/3 ต้นเล็ก · < 1 ต้นรุ่น (ต้นโตเต็มอยู่ใน snapshot.trees) · fallen = ต้นที่ล้มนอนอยู่ (ยังไม่ตัดท่อน) · pile = ท่อนไม้/ซากกวางที่รอคนแบก */
export function forestSnapshot(w) {
  const f = forestOf(w), tiles = new Set([f.young, f.stumps, f.fallen, f.ground].flatMap((m) => Object.keys(m).map(Number)));
  return [...tiles].filter((t) => w.vis[t] === 1).sort((a, b) => a - b).map((tile) => ({
    tile, young: (f.young[tile] || []).map((g) => Math.round((g / FORESTRY.growDays) * 1000) / 1000),
    stage: (f.young[tile] || []).map((g) => Math.min(TREE_STAGES - 1, Math.floor((g / FORESTRY.growDays) * TREE_STAGES))),
    stumps: lenAt(f.stumps, tile), fallen: lenAt(f.fallen, tile), fallenTier: (f.fallen[tile] || []).map((e) => logOf(e).tier), pile: { ...(f.ground[tile] || {}) },
  }));
}

// ====================== งานของอาชีพป่าและน้ำ (H5 H6 H13) ======================
/** ชนิดงาน : fell (คนตัดไม้) · plant (คนปลูกต้นไม้) · hunt (นายพราน) · fish (คนตกปลา) · prospect (นักหาแร่ เคาะหาสายแร่) */
export const NATURE_KINDS = Object.freeze(['fell', 'plant', 'hunt', 'fish', 'prospect']);
const ROLE_KIND = Object.freeze({ woodcutter: 'fell', forester: 'plant', hunter: 'hunt', fisher: 'fish', prospector: 'prospect' });
export const isNatureRole = (role) => role in ROLE_KIND;
const FELL_STEPS = Object.keys(FORESTRY.fell), CARRY = 'carry';
/** ค้นเส้นทางจริงกี่ตัวเลือก (เรียงตามระยะเส้นตรง) ตอนเลือกที่ทำงาน · ไม่อยู่ใน gameDb */
const ROUTE_TRIES = 3;

const siteById = (w, id) => w.sites.find((s) => s.id === id) || null;
const live = (s) => !!s && isDone(s) && !s.cancelled;
const endJob = (p) => { p.job = null; p.task = null; p.state = 'stand'; };
const work = (p, task) => { p.state = 'work'; p.task = task; };
const capOf = (p) => (UNITS[p.role] || UNITS.carrier).carryCap;

/** ที่ทำงานของคนนี้ : ที่เดิม (p.work) ถ้ายังใช้ได้ · ไม่งั้นอาคารของอาชีพนี้ที่คนประจำน้อยสุดและยังไม่เต็ม slots (เสมอกันใกล้สุด)
 *  กระท่อมนักหาแร่ที่ไม่มีช่องให้เคาะหรือตีนผาให้ส่องเหลือ = ใช้ไม่ได้ (คนย้ายไปหลังที่ยังมีงาน ไม่ยืนรอที่หลังเดิม) */
function workplaceOf(w, p) {
  const mine = siteById(w, p.work), usable = (s) => live(s) && BUILDINGS[s.type].role === p.role && (!BUILDINGS[s.type].prospects || prospectWanted(w, s));
  if (usable(mine)) return mine;
  const crew = (s) => w.people.filter((q) => q !== p && q.role === p.role && q.work === s.id).length;
  const here = w.map.tiles[p.at];
  const pick = w.sites.filter((s) => usable(s) && crew(s) < BUILDINGS[s.type].slots)
    .sort((a, b) => crew(a) - crew(b) || hexDist(here, w.map.tiles[a.tile]) - hexDist(here, w.map.tiles[b.tile]) || a.id - b.id)[0] || null;
  p.work = pick ? pick.id : null;
  return pick;
}

/** ช่องใน cands (idx) ที่ใกล้คนที่สุดตามเส้นทางเดิน (ลองเส้นทางจริงไม่เกิน ROUTE_TRIES ช่อง) · ไม่มี = null */
function nearestReachable(w, p, cands) {
  const here = w.map.tiles[p.at], ranked = cands.map((idx) => ({ idx, d: hexDist(here, w.map.tiles[idx]) })).sort((a, b) => a.d - b.d || a.idx - b.idx);
  for (const { idx } of ranked.slice(0, ROUTE_TRIES)) if (findRoute(w, p.at, idx, p)) return idx;
  return null;
}

/** ช่อง idx อยู่ในเขตทำงานของอาคาร site ไหม : ยังไม่กำหนดเขต (ว่าง) = ทุกช่องในรัศมี */
const inZone = (site, idx) => !(site.zone && site.zone.length) || site.zone.includes(idx);

/** ช่องในรัศมีงานของอาคาร (เห็นแล้ว · ผ่าน keep) · zoned = ตัดช่องนอกเขตทำงานของอาคารออก (inZone) */
function tilesAround(w, site, keep, zoned = false) {
  const near = tilesWithin(w.map, w.map.tiles[site.tile], BUILDINGS[site.type].workRadius);
  return near.filter((t) => w.vis[t.idx] === 1 && (!zoned || inZone(site, t.idx)) && keep(t)).map((t) => t.idx);
}

/** ต้นไม้โตเต็มและกล้าในรัศมีงานของอาคาร s (นับทุกช่อง ไม่ดูหมอก) */
export function treesNear(w, s) {
  const young = forestOf(w).young;
  return tilesWithin(w.map, w.map.tiles[s.tile], BUILDINGS[s.type].workRadius).reduce((n, t) => n + (w.trees[t.idx] || 0) + lenAt(young, t.idx), 0);
}

/** คนของกระท่อม hut ยังมีไม้ให้ทำไหม (เดินถึงได้ · เงื่อนไขช่องเดียวกับ pickFell) : ท่อนไม้หรือต้นที่ล้มในรัศมี หรือต้นโตเต็มในเขต · กล้าไม่นับ */
export function woodNear(w, hut) {
  const f = forestOf(w), reach = reachFromStart(w);
  const standing = (t) => w.trees[t.idx] > 0 && inZone(hut, t.idx) && !hasSite(w, t) && !inTribeLand(w, t.idx);
  return tilesAround(w, hut, (t) => reach[t.idx] === 1 && (groundOf(w, t.idx, WOOD) > 0 || lenAt(f.fallen, t.idx) > 0 || standing(t))).length > 0;
}
/** ไม้ที่นอนอยู่ที่ช่อง (ท่อนไม้ + ต้นที่ล้มแล้ว) กี่หน่วย */
export const looseWood = (w, tile) => groundOf(w, tile, WOOD) + (forestOf(w).fallen[tile] || []).reduce((n, e) => n + logOf(e).units, 0);
/** หยิบไม้ที่นอนอยู่ขึ้นบ่าไม่เกิน n หน่วย (ledger.gathered) · ท่อนบนพื้นไม่พอ = ตัดท่อนจากต้นที่ล้มต้นสุดท้าย · คืนจำนวนที่ได้ */
export function takeLooseWood(w, tile, n) {
  const f = forestOf(w), want = Math.min(n, looseWood(w, tile));
  while (groundOf(w, tile, WOOD) < want) groundAdd(w, tile, WOOD, logOf(f.fallen[tile].pop()).units);
  dropEmpty(f.fallen, tile);
  if (want > 0) { groundAdd(w, tile, WOOD, -want); ledgerAdd(w, WOOD, 'gathered', want); }
  return want;
}

/** จำนวนงานของคนอื่นที่จองช่องนี้อยู่ (ชนิด kind · step ตาม filter) */
const claimsAt = (w, p, kind, tile, keep = () => true) => w.people.filter((q) => q !== p && q.job && q.job.kind === kind && q.job.tile === tile && keep(q.job)).length;

/** หยิบของจากพื้นขึ้นบ่า (ledger.gathered) แล้วเปลี่ยนเป็นงานแบกไปวางที่ทำงาน (จองที่ว่างแล้ว) · ไม่มีของ/ไม่มีที่วาง = จบงาน */
function loadFromGround(w, p, j, res) {
  const site = siteById(w, j.site), n = site ? Math.min(groundOf(w, j.tile, res), carryLimit(res, capOf(p)), roomFor(site, res)) : 0;
  if (n <= 0 || !reserveRoom(site, res, n)) return endJob(p);
  groundAdd(w, j.tile, res, -n);
  ledgerAdd(w, res, 'gathered', n);
  p.carry = { res, n };
  p.job = { kind: 'haul', res, n, from: null, to: site.id, leg: 1 };
  return undefined;
}

// ---------- คนตัดไม้ ----------
/** งานตัดไม้ : ท่อนไม้ที่นอนรอบนพื้นก่อน → ต้นที่ล้มอยู่ (ทำต่อจากขั้นลิดกิ่ง) → ต้นโตเต็มที่ยังไม่มีใครจอง · ที่วางที่กระท่อมเต็ม หรือหมู่บ้านไม่ต้องการไม้แล้ว = ไม่ตัดต้นใหม่ */
function pickFell(w, p, hut) {
  if (roomFor(hut, WOOD) <= 0) return null;
  const f = forestOf(w), notMe = (step) => (j) => (step === CARRY ? j.step === CARRY : j.step !== CARRY);
  const logs = tilesAround(w, hut, (t) => groundOf(w, t.idx, WOOD) > claimsAt(w, p, 'fell', t.idx, notMe(CARRY)) * carryLimit(WOOD, capOf(p)));
  let tile = nearestReachable(w, p, logs);
  if (tile !== null) return { kind: 'fell', site: hut.id, tile, step: CARRY, work: 0 };
  if (rawWanted(w, WOOD) <= 0) return null;
  const fallen = tilesAround(w, hut, (t) => lenAt(f.fallen, t.idx) > claimsAt(w, p, 'fell', t.idx, notMe('limb')));
  tile = nearestReachable(w, p, fallen);
  if (tile !== null) return { kind: 'fell', site: hut.id, tile, step: FELL_STEPS[2], work: 0 };
  const standing = tilesAround(w, hut, (t) => !hasSite(w, t) && !inTribeLand(w, t.idx) && w.trees[t.idx] > claimsAt(w, p, 'fell', t.idx, notMe('chop')), true);
  tile = nearestReachable(w, p, standing);
  return tile === null ? null : { kind: 'fell', site: hut.id, tile, step: FELL_STEPS[0], work: 0 };
}

/** ขั้นตัดไม้จบ : ล้ม = ต้นออกจาก w.trees เหลือตอ ต้นนอนอยู่ที่ช่อง · ตัดท่อน = ท่อนไม้นอนบนพื้นรอแบก */
function fellDone(w, j) {
  const f = forestOf(w), nat = natureOf(w);
  if (j.step === 'fall') {
    const tier = dropTree(w, j.tile), units = nat.woodLeft[j.tile] ?? Math.round(NATURE.woodPerTree * OLD_GROWTH.wood[tier]);
    delete nat.woodLeft[j.tile];
    pushAt(f.fallen, j.tile, { units, tier });
    addStump(w, j.tile);
    w.rev.nature += 1;
  } else if (j.step === 'buck') {
    const units = logOf(f.fallen[j.tile].pop()).units;
    dropEmpty(f.fallen, j.tile);
    groundAdd(w, j.tile, WOOD, units);
  }
  j.step = FELL_STEPS[FELL_STEPS.indexOf(j.step) + 1] || CARRY;
  j.work = 0;
}

/** ชั้นของต้นที่กำลังทำงานอยู่ : ยังยืน (ฟัน ล้ม) = ต้นบนสุด · ล้มแล้ว (ลิดกิ่ง ตัดท่อน) = ชั้นของท่อนที่จะถูกตัด (ต้นสุดท้ายในรายการ) */
const stepTier = (w, j, standing) => (standing ? topTier(w, j.tile) : logOf(forestOf(w).fallen[j.tile].at(-1)).tier);

/** คนตัดไม้ลงมือ 1 tick : ฟัน → ล้ม → ลิดกิ่ง → ตัดท่อน (ชั่วโมงตาม FORESTRY.fell) → แบกท่อนกลับกระท่อม · ต้นหาย (คนอื่นตัดไปแล้ว) = จบงาน */
function runFell(w, p, j, minutes) {
  if (j.step === CARRY) return loadFromGround(w, p, j, WOOD), 0;
  const standing = FELL_STEPS.indexOf(j.step) < 2, f = forestOf(w);
  if (standing ? w.trees[j.tile] <= 0 : lenAt(f.fallen, j.tile) <= 0) return endJob(p), 0;
  work(p, `fell_${j.step}`);
  j.work += minutes;
  if (j.work >= FORESTRY.fell[j.step] * OLD_GROWTH.hours[stepTier(w, j, standing)] * MIN_PER_HOUR) fellDone(w, j);
  return minutes;
}

// ---------- คนปลูกต้นไม้ ----------
/** ช่องที่ปลูกได้ : เดินได้ ไม่มีอาคาร ไม่ถูกถาง ยังมีที่ปลูกเกิน `taken` (ที่คนอื่นจองไว้) */
const plantable = (w, t, taken = 0) => isWalkable(w, t) && !hasSite(w, t) && w.cover[t.idx] === COVER_GRASS && plantRoom(w, t.idx) > taken;
/** ช่องในเขตปลูกป่าของเรือน (nursery.zone) ในรัศมี FORESTRY.zoneRadius จากเรือน ที่ปลูกได้ (ไม่ดูหมอก · ผู้เล่นระบายเฉพาะช่องที่เห็น) */
const zoneTilesFor = (w, nursery, taken = () => 0) => (nursery.zone || []).filter((idx) => hexDist(w.map.tiles[idx], w.map.tiles[nursery.tile]) <= FORESTRY.zoneRadius && plantable(w, w.map.tiles[idx], taken(idx)));
/** เรือนนี้ยังมีช่องในเขตให้ปลูกไหม (ใช้ตัดสินว่าต้องมีคนปลูกป่าประจำ) */
export const zoneRoom = (w, nursery) => zoneTilesFor(w, nursery).length > 0;

/** งานปลูก : ช่องในเขตปลูกป่าก่อน แล้วช่องป่าว่างในรัศมีเรือนเพาะกล้า ที่ใกล้ที่สุด · ไม่มี = null */
function pickPlant(w, p, nursery) {
  const taken = (idx) => claimsAt(w, p, 'plant', idx);
  let tile = nearestReachable(w, p, zoneTilesFor(w, nursery, taken));
  if (tile === null) tile = nearestReachable(w, p, tilesAround(w, nursery, (t) => FORESTRY.plantTiles.includes(t.type) && plantable(w, t, taken(t.idx)), true));
  return tile === null ? null : { kind: 'plant', site: nursery.id, tile, work: 0 };
}

/** ช่องที่อาคาร site รับเข้าเขตทำงานได้ (WORK_ZONE) : เห็นแล้ว · ชนิดตามตาราง · ในรัศมี (radius หรือ workRadius) · walk = เดินได้และไม่มีอาคาร */
export function zoneAccepts(w, site, idx) {
  const Z = WORK_ZONE[site.type], t = Number.isInteger(idx) ? w.map.tiles[idx] : null;
  if (!Z || !t || w.vis[idx] !== 1 || !Z.tiles.includes(t.type)) return false;
  if (hexDist(t, w.map.tiles[site.tile]) > (Z.radius ?? BUILDINGS[site.type].workRadius)) return false;
  return !Z.walk || (isWalkable(w, t) && (!hasSite(w, t) || fieldAt(w, site, idx) !== null));
}

/** อาคารที่มีเขตทำงาน (WORK_ZONE) สร้างเสร็จและยังไม่ยกเลิก ตาม id · ไม่ใช่ = null */
const doneZoneSite = (w, id) => w.sites.find((s) => s.id === id && WORK_ZONE[s.type] && isDone(s) && !s.cancelled) || null;

/** มาสก์ช่องที่คำสั่ง work_zone ของอาคารนี้จะรับ (UI ใช้ไฮไลต์) : 1 = รับ · ไซต์ผิด = null */
export function zoneMask(w, siteId) {
  const site = doneZoneSite(w, siteId);
  if (!site) return null;
  const mask = new Uint8Array(w.map.tiles.length);
  for (const t of w.map.tiles) if (zoneAccepts(w, site, t.idx)) mask[t.idx] = 1;
  return mask;
}

/** คำสั่ง work_zone { site, tiles: [idx] } (ชื่อเดิม plant_zone ยังรับ) : แทนที่เขตทำงานของอาคาร site ทั้งรายการ · ช่องที่ไม่รับ (zoneAccepts) ถูกข้ามและนับ · ซ้ำตัดทิ้ง · [] = ล้างเขต (กลับไปทำงานทั่วรัศมี) */
export function setWorkZone(w, cmd) {
  if (!Array.isArray(cmd.tiles)) return { ok: false, reason: 'bad_command' };
  const site = doneZoneSite(w, cmd.site);
  if (!site) return { ok: false, reason: 'bad_site' };
  const cap = siteDef(site).fields?.max ?? Infinity, near = (idx) => hexDist(w.map.tiles[idx], w.map.tiles[site.tile]);
  const keep = [...new Set(cmd.tiles.filter((idx) => zoneAccepts(w, site, idx)))].sort((a, b) => near(a) - near(b) || a - b).slice(0, cap);
  const zone = keep.sort((a, b) => a - b), old = site.zone || [];
  if (zone.length !== old.length || zone.some((v, i) => v !== old[i])) { site.zone = zone; w.rev.nature += 1; }
  return { ok: true, kept: zone.length, skipped: new Set(cmd.tiles).size - zone.length };
}

/** บันทึกเก่า (v2.7 ลงไป) : w.plantZones ทั้งโลก → แจกเข้า zone ของเรือนเสร็จที่ใกล้สุดในรัศมี (เท่ากัน = id น้อยกว่า) · ช่องไร้เรือนทิ้ง · แล้วลบ w.plantZones · ทำครั้งเดียว (lazy ต้น stepTick/command) */
export function migratePlantZones(w) {
  if (!('plantZones' in w)) return;
  const nurseries = w.sites.filter((s) => s.type === NURSERY && isDone(s) && !s.cancelled).sort((a, b) => a.id - b.id), mine = new Map();
  for (const idx of w.plantZones || []) {
    const t = w.map.tiles[idx];
    let best = null, bestD = Infinity;
    for (const n of nurseries) {
      const d = hexDist(t, w.map.tiles[n.tile]);
      if (d <= FORESTRY.zoneRadius && d < bestD) { best = n; bestD = d; }
    }
    if (best) mine.set(best, [...(mine.get(best) || []), idx]);
  }
  for (const [n, list] of mine) n.zone = list.sort((a, b) => a - b);
  delete w.plantZones;
  w.rev.nature += 1;
}

/** วางอาคารทับช่อง tile : ช่องหลุดจากเขตของเรือนทุกหลัง */
export function dropFromZones(w, tile, keep = null) {
  for (const s of w.sites) if (s.id !== keep && s.zone && s.zone.includes(tile)) s.zone = s.zone.filter((i) => i !== tile);
}

/** เขตทำงานของทุกอาคาร [{ site, tiles }] (เฉพาะช่องที่เห็น · อาคารที่ไม่มีเขตไม่ส่ง) */
export function zoneList(w) {
  return w.sites.filter((s) => s.zone && s.zone.length && !s.cancelled).map((s) => ({ site: s.id, tiles: s.zone.filter((i) => w.vis[i] === 1) })).filter((z) => z.tiles.length);
}

function runPlant(w, p, j, minutes) {
  work(p, 'plant');
  j.work += minutes;
  if (j.work < FORESTRY.plantHours * MIN_PER_HOUR) return minutes;
  if (plantRoom(w, j.tile) > 0 && !hasSite(w, w.map.tiles[j.tile])) { pushAt(forestOf(w).young, j.tile, 0); w.rev.nature += 1; }
  endJob(p);
  return minutes;
}

// ---------- นายพราน ----------
const herdOf = (w, id) => wildOf(w).herds.find((h) => h.id === id) || null;
/** ตัวในฝูงที่ใกล้ช่อง at ที่สุด : { m, d } · ฝูงหาย = null */
function nearestMember(w, herd, at) {
  if (!herd || !herd.members.length) return null;
  const here = tileOf(w, at);
  return herd.members.map((m) => ({ m, d: hexDist(here, tileOf(w, m.at)) })).sort((a, b) => a.d - b.d || a.m.id - b.m.id)[0];
}
/** ฝูงตกใจ (ยิงพลาดหรือโดน) : หนีจากช่อง from */
function scareHerd(herd, from) {
  if (!herd) return;
  herd.mode = MODE.flee;
  herd.calm = DEER.calmTicks;
  herd.from = from;
}

/** งานล่า : ซากที่ยังไม่ได้แบกก่อน · ไม่งั้นฝูงกวางในรัศมีกระท่อมที่ยังไม่มีนายพรานคนอื่นตามอยู่ (ใกล้ตัวที่สุด) · ที่วางเต็ม = null */
function pickHunt(w, p, hut) {
  if (roomFor(hut, FOOD) <= 0) return null;
  const late = clockOf(w).minute >= HUNT.lastStartMin;   // ไม่ออกตามฝูงใหม่ตอนใกล้ค่ำ (ฝูงอยู่ไกล กลับมืดสัตว์ป่าเล็ง)
  const carcass = tilesAround(w, hut, (t) => groundOf(w, t.idx, FOOD) + groundOf(w, t.idx, HIDE) > 0 && !claimsAt(w, p, 'hunt', t.idx, (j) => j.step === CARRY || j.step === 'dress'));
  const tile = nearestReachable(w, p, carcass);
  if (tile !== null) return { kind: 'hunt', site: hut.id, tile, step: CARRY, work: 0 };
  const taken = new Set(w.people.filter((q) => q !== p && q.job && q.job.kind === 'hunt' && q.job.herd != null).map((q) => q.job.herd));
  const home = tileOf(w, hut.tile);
  const herds = wildOf(w).herds.filter((h) => !taken.has(h.id) && h.members.some((m) => hexDist(home, tileOf(w, m.at)) <= BUILDINGS[hut.type].workRadius && inZone(hut, m.at)));
  if (late) return null;
  const best = herds.map((h) => ({ h, d: nearestMember(w, h, p.at).d })).sort((a, b) => a.d - b.d || a.h.id - b.h.id).find(({ h }) => findRoute(w, p.at, h.anchor, p));
  return best ? { kind: 'hunt', site: hut.id, herd: best.h.id, step: 'track', work: 0, aim: null } : null;
}

const HUNT_STEPS = Object.freeze(['track', 'sneak', 'draw']);
const HUNT_MIN = { track: HUNT.trackMin, sneak: HUNT.sneakMin, draw: HUNT.drawMin };

/** ยิง : โอกาสโดน = hit[0] + hit[1] × ฝีมือ · โดน = กวางตัวนั้นตาย ซากนอนที่ช่อง (HUNT.carcass) · ฝูงหนีทั้งสองกรณี · ค้างท่าโดน/พลาด showTicks */
function shoot(w, p, j, herd) {
  const near = nearestMember(w, herd, p.at), hit = rand(w) < HUNT.hit[0] + HUNT.hit[1] * (p.skill.hunter ?? 0);
  j.aim = near.m.at;
  if (hit) {
    removeDeer(w, near.m.id);
    for (const [res, n] of Object.entries(HUNT.carcass)) groundAdd(w, near.m.at, res, n);
    j.tile = near.m.at;
  }
  scareHerd(herd, p.at);
  j.step = hit ? 'hit' : 'miss';
  j.show = HUNT.showTicks;
}

/** นายพรานลงมือ 1 tick (ถึงระยะยิงแล้ว · legTile พาเดินตามฝูง) : ตามรอย → ย่อง → ง้าง → ยิง → โดน : ชำแหละที่ซาก แบกกลับ · พลาด : ฝูงหนี จบงาน */
function runHunt(w, p, j, minutes) {
  if (j.step === CARRY) return loadFromGround(w, p, j, groundOf(w, j.tile, FOOD) > 0 ? FOOD : HIDE), 0;
  if (j.step === 'hit' || j.step === 'miss') {
    work(p, `hunt_${j.step}`);
    if (--j.show > 0) return 0;
    if (j.step === 'miss') return endJob(p), 0;
    j.step = 'dress';
    j.herd = null;
    return 0;
  }
  if (j.step === 'dress') {
    work(p, 'hunt_dress');
    j.work += minutes;
    if (j.work >= HUNT.dressMin) { j.step = CARRY; j.work = 0; }
    return minutes;
  }
  const herd = herdOf(w, j.herd), near = nearestMember(w, herd, p.at);
  if (!near || near.d > HUNT.shootRange) return endJob(p), 0;
  work(p, `hunt_${j.step}`);
  j.aim = near.m.at;
  j.work += minutes;
  if (j.work < HUNT_MIN[j.step]) return minutes;
  j.work = 0;
  const next = HUNT_STEPS[HUNT_STEPS.indexOf(j.step) + 1];
  if (next) j.step = next; else shoot(w, p, j, herd);
  return minutes;
}

/** ช่องที่นายพรานต้องไป : ซาก = ช่องซาก · ตามฝูง = ยืนที่เดิมเมื่อตัวที่ใกล้สุดอยู่ในระยะยิง ไม่งั้นเดินเข้าหาตัวนั้น */
function huntTile(w, p, j) {
  if (j.step === 'hit' || j.step === 'miss') return p.at;
  if (j.step === CARRY || j.step === 'dress') return j.tile;
  const near = nearestMember(w, herdOf(w, j.herd), p.at);
  return !near || near.d <= HUNT.shootRange ? p.at : near.m.at;
}

// ---------- คนตกปลา ----------
const seasonHazard = (w) => SEASONS.find((x) => x.id === clockOf(w).season).hazard;
/** ช่องบกที่ยืนตกได้รอบจุดปลา (เดินได้ ไม่มีอาคาร) */
const shoreOf = (w, spot) => neighborsWhere(w, spot.tile, (n) => n.type !== STREAM_TILE && isWalkable(w, n) && !hasSite(w, n)).map((n) => n.idx);

/** งานตกปลา : จุดปลาที่สำรวจเจอแล้ว (ไม่มีหมอก) ในรัศมีเพิง มีปลา และยังไม่มีคนตกจุดนั้น · จองที่วางที่เพิงเท่าตะกร้า · ฤดูน้ำหลาก / เพิงเต็ม = null */
function pickFish(w, p, shed) {
  if (seasonHazard(w) === FISHING.stopHazard) return null;
  const n = Math.min(carryLimit(FOOD, capOf(p)), roomFor(shed, FOOD)), home = tileOf(w, shed.tile);
  if (n <= 0) return null;
  const busy = new Set(w.people.filter((q) => q !== p && q.job && q.job.kind === 'fish').map((q) => q.job.spot));
  const spots = wildOf(w).fish.filter((s) => w.vis[s.tile] === 1 && s.fish > 0 && !busy.has(s.id) && inZone(shed, s.tile) && hexDist(home, tileOf(w, s.tile)) <= BUILDINGS[shed.type].workRadius);
  const stands = spots.flatMap((s) => shoreOf(w, s).map((idx) => ({ s, idx })));
  const tile = nearestReachable(w, p, [...new Set(stands.map((x) => x.idx))]);
  if (tile === null || !reserveRoom(shed, FOOD, n)) return null;
  const spot = stands.find((x) => x.idx === tile).s;
  return { kind: 'fish', site: shed.id, spot: spot.id, tile, aim: spot.tile, step: 'cast', work: 0, wait: 0, res: FOOD, n, to: shed.id };
}

/** ตะกร้าปลา → งานแบกกลับเพิง (ที่จองไว้เกินที่ได้คืนให้เพิง) · ยังไม่ได้ปลาเลย = ปล่อยที่จองแล้วจบงาน */
export function natureToHaul(w, p) {
  const j = p.job, site = siteById(w, j.to);
  const got = p.carry ? p.carry.n : 0;
  if (site && j.n > got) release(w, site, 'coming', j.res, j.n - got);
  if (!got) return endJob(p);
  p.job = { kind: 'haul', res: p.carry.res, n: got, from: null, to: site ? site.id : null, leg: 1 };
  return undefined;
}

/** ปลากินเบ็ด : โอกาสได้ = hit[0] + hit[1] × ฝีมือ · ได้ = ปลาจากจุดขึ้นตะกร้า (ledger.gathered) · ตะกร้าเต็ม = แบกกลับ */
function pull(w, p, j, spot) {
  const got = rand(w) < FISHING.hit[0] + FISHING.hit[1] * (p.skill.fisher ?? 0) ? takeFish(w, spot.id, 1) : 0;
  if (got) {
    p.carry = { res: FOOD, n: (p.carry ? p.carry.n : 0) + got };
    ledgerAdd(w, FOOD, 'gathered', got);
  }
  j.step = got ? 'got' : 'lost';
  j.show = FISHING.showTicks;
}

/** คนตกปลาลงมือ 1 tick : เหวี่ยงเบ็ด → รอ (สุ่ม waitMin) → ดึง → ได้ / หลุด · ตะกร้าเต็มหรือปลาหมดจุด = แบกกลับเพิง */
function runFish(w, p, j, minutes) {
  const spot = wildOf(w).fish.find((s) => s.id === j.spot);
  const full = p.carry && p.carry.n >= j.n;
  if (!spot || spot.fish <= 0 || full || seasonHazard(w) === FISHING.stopHazard) return natureToHaul(w, p), 0;
  if (j.step === 'got' || j.step === 'lost') {
    work(p, `fish_${j.step}`);
    if (--j.show <= 0) j.step = 'cast';
    return 0;
  }
  if (j.step === 'wait' && !j.wait) j.wait = randInt(w, FISHING.waitMin[0], FISHING.waitMin[1]);
  work(p, `fish_${j.step}`);
  j.work += minutes;
  const need = j.step === 'cast' ? FISHING.castMin : j.step === 'wait' ? j.wait : FISHING.pullMin;
  if (j.work < need) return minutes;
  j.work = 0;
  if (j.step === 'cast') j.step = 'wait';
  else if (j.step === 'wait') { j.step = 'pull'; j.wait = 0; } else pull(w, p, j, spot);
  return minutes;
}

// ---------- นักหาแร่ ----------
/** ชนิดแร่ที่ยังต้องหา : ยังไม่มีสายที่เจอและเหลือแร่ แต่ยังมีสายที่ซ่อนอยู่ (w.ore · บันทึกเก่าไม่มี = ว่าง) */
export function oreToFind(w) {
  const ore = w.ore || [];
  return Object.keys(PROSPECT.oreTiles).filter((res) => !ore.some((v) => v.res === res && v.found && v.left > 0) && ore.some((v) => v.res === res && !v.found));
}

/** ช่องในรัศมีกระท่อมที่ควรเคาะ : ชนิดช่องของแร่ที่ยังต้องหา · ยังไม่เคยเคาะ (หรือเคาะแล้วแต่เซฟเก่ามีแร่ที่ต้องหาซ้อนอยู่ช่องเดียวกันและยังไม่เจอ) · เดินได้ · ไม่มีอาคาร */
function prospectTiles(w, hut) {
  const need = oreToFind(w), types = new Set(need.flatMap((res) => PROSPECT.oreTiles[res])), done = new Set(w.oreChecked || []);
  for (const v of w.ore || []) if (!v.found && need.includes(v.res)) done.delete(v.tile);
  const reach = reachFromStart(w);
  return types.size ? tilesAround(w, hut, (t) => reach[t.idx] === 1 && types.has(t.type) && !done.has(t.idx) && isWalkable(w, t) && !hasSite(w, t), true) : [];
}
/** ตีนผาในรัศมีกระท่อมที่ควรไปส่องประเมินแร่ชั้นบน : เดินถึง · ช่องบน (cliffFace) เดินได้แต่ยังเดินไม่ถึง · ตั้งนั่งร้านได้ (ไม่ใช่ขอบลาด ไม่มีอาคาร) · ยังไม่มีป้ายในระยะ PROSPECT.surveyRadius */
function surveyFeet(w, hut) {
  const reach = reachFromStart(w), signs = w.oreSigns || [];
  const up = (t) => { const f = cliffFace(w.map, t); return f < 0 ? null : neighbor(w.map, t, f); };
  const open = (t) => { const n = up(t); return !!n && !reach[n.idx] && isWalkable(w, n) && (inZone(hut, t.idx) || inZone(hut, n.idx)); };
  return oreToFind(w).length ? tilesAround(w, hut, (t) => reach[t.idx] === 1 && isWalkable(w, t) && !hasSite(w, t) && !isRim(w.map, t) && open(t) && !signs.some((s) => hexDist(w.map.tiles[s.tile], t) <= PROSPECT.surveyRadius)) : [];
}
/** กระท่อมนักหาแร่ต้องมีคนประจำไหม : ยังมีแร่ที่ต้องหา และมีช่องให้เคาะหรือตีนผาให้ส่องประเมินในรัศมี */
export const prospectWanted = (w, hut) => prospectTiles(w, hut).length > 0 || surveyFeet(w, hut).length > 0;

/** งานของนักหาแร่ : ส่องประเมินชั้นบนที่ตีนผาก่อน (survey · aim = ช่องบน · ปักป้ายขอนั่งร้านไว้แต่เนิ่น) แล้วจึงเคาะช่องที่ยังไม่เคาะและไม่มีนักหาแร่คนอื่นจองอยู่ ใกล้สุดตามเส้นทาง (aim = ช่องที่เคาะ) */
function pickProspect(w, p, hut) {
  const free = (list) => nearestReachable(w, p, list.filter((idx) => !claimsAt(w, p, 'prospect', idx)));
  const foot = free(surveyFeet(w, hut));
  if (foot !== null) return { kind: 'prospect', site: hut.id, tile: foot, aim: neighbor(w.map, w.map.tiles[foot], cliffFace(w.map, w.map.tiles[foot])).idx, work: 0, survey: true };
  const tile = free(prospectTiles(w, hut));
  return tile === null ? null : { kind: 'prospect', site: hut.id, tile, aim: tile, work: 0 };
}

/** เคาะช่องเสร็จ : จดว่าเคาะแล้ว · สายแร่ทุกสายที่ช่องนั้น = เจอ (found) จดลง history */
function tapTile(w, tile) {
  w.oreChecked ||= [];
  if (!w.oreChecked.includes(tile)) w.oreChecked.push(tile);
  for (const vein of (w.ore || []).filter((v) => v.tile === tile && !v.found)) {
    vein.found = true;
    w.history.push({ tick: w.tick, type: 'ore_found', res: vein.res, tile });
    w.rev.nature += 1;
  }
}

/** ส่องประเมินจากตีนผา foot เสร็จ : ปักป้าย w.oreSigns { tile, res } = ชนิดแร่ (เรียงตามชื่อ) ของสายที่ยังไม่เจอ บนช่องที่ยังเดินไม่ถึง ในระยะ PROSPECT.surveyRadius · res ว่าง = ไม่มีแร่ข้างบน
 *  ป้ายที่มีแร่คือคำขอให้ช่างตั้งนั่งร้านที่ช่องนี้ (planScaffold ใน sites.js) · สายยังไม่ found จนกว่าจะขึ้นไปเคาะ */
function surveyAt(w, foot) {
  const reach = reachFromStart(w), at = w.map.tiles[foot];
  const res = [...new Set((w.ore || []).filter((v) => !v.found && !reach[v.tile] && hexDist(w.map.tiles[v.tile], at) <= PROSPECT.surveyRadius).map((v) => v.res))].sort();
  (w.oreSigns ||= []).push({ tile: foot, res });
  if (res.length) w.history.push({ tick: w.tick, type: 'ore_sign', res, tile: foot });
  w.rev.nature += 1;
}

function runProspect(w, p, j, minutes) {
  work(p, 'prospect');
  j.work += minutes;
  if (j.work < (j.survey ? PROSPECT.surveyHours : PROSPECT.tapHours) * MIN_PER_HOUR) return minutes;
  if (j.survey) surveyAt(w, j.tile); else tapTile(w, j.tile);
  endJob(p);
  return minutes;
}

// ---------- เหมืองแร่ และอาคารหันหน้าเข้าผนัง (BUILDINGS[].faces) ----------
/** สายแร่ชนิด res (ไม่ระบุ = ทุกชนิด) ที่เคาะเจอแล้วและยังเหลือแร่ (w.ore · บันทึกเก่าที่ไม่มีสายแร่ = ว่าง) */
export const foundVeins = (w, res = null) => (w.ore || []).filter((v) => (res === null || v.res === res) && v.found && v.left > 0);
const veinAt = (w, idx) => foundVeins(w).find((v) => v.tile === idx) || null;

/** ช่อง t ที่อาคาร def (faces) หันเข้าผนังได้ : { face } ได้ · { reason } ไม่ได้ (no_rise = ไม่มีผนังต่างระดับชนิดที่ใช้ได้ · no_vein = เหมืองที่ผนังที่หันเข้าไม่มีสายแร่ที่เจอแล้ว)
 *  เลือกทิศ : เหมืองเอาทิศที่มีสายแร่ก่อน · ต่อด้วยต่างระดับมากสุด · เสมอกันเอา d ต่ำ · เหมืองปล่อง (faces.shaft) = ไม่มีผนังที่มีสาย แต่ช่องนี้เองมีสายที่เจอแล้ว (face = null) */
export function faceFor(w, def, t) {
  const rises = [];
  for (let d = 0; d < 6; d++) {
    const n = neighbor(w.map, t, d);
    if (n && n.h > t.h && def.faces.types.includes(n.type)) rises.push({ d, rise: n.h - t.h, vein: veinAt(w, n.idx) });
  }
  const fit = (def.faces.needsVein ? rises.filter((r) => r.vein) : rises).sort((a, b) => b.rise - a.rise || a.d - b.d);
  if (fit.length) return { face: fit[0].d };
  if (def.faces.shaft && veinAt(w, t.idx)) return { face: null };
  return { reason: rises.length && def.faces.needsVein ? 'no_vein' : 'no_rise' };
}

/** สายแร่ที่เหมืองนี้ขุด : ช่องผนังที่หันเข้า (face) หรือช่องของเหมืองเองถ้าเป็นเหมืองปล่อง (face = null) · ไม่มีหรือหมด = null · เซฟเก่าที่มีสองสายซ้อนช่องเดียว = สายที่หมู่บ้านยังขาดมากกว่า */
export function mineVein(w, s) {
  const idx = s.face === null ? s.tile : neighbor(w.map, w.map.tiles[s.tile], s.face)?.idx, veins = foundVeins(w).filter((v) => v.tile === idx);
  return (veins.length > 1 ? veins.sort((a, b) => rawWanted(w, b.res) - rawWanted(w, a.res)) : veins)[0] || null;
}
/** เหมืองนี้ไม่มีแร่ให้ขุดอีกแล้ว (สายหมด) */
export const mineExhausted = (w, s) => mineVein(w, s) === null;
/** ส่วนของ snapshot เหมือง : { vein: { res, left } | null, exhausted } (อาคารอื่น = ว่าง) · สายหมด = left 0 และ exhausted */
export function mineView(w, s) {
  if (!BUILDINGS[s.type].mines) return {};
  const idx = s.face === null ? s.tile : neighbor(w.map, w.map.tiles[s.tile], s.face)?.idx;
  const v = mineVein(w, s) || (w.ore || []).find((x) => x.tile === idx && x.found) || null;
  return { vein: v ? { res: v.res, left: v.left } : null, exhausted: !v || v.left <= 0 };
}
/** เหมืองขุดแร่ได้ 1 หน่วยตอนจบรอบ : หักจาก left ของสาย · แร่เข้ากองของเหมือง (ledger.gathered) */
export function mineCycle(w, s) {
  const v = mineVein(w, s);
  if (!v) return;
  v.left -= 1;
  s.stock[v.res] = (s.stock[v.res] || 0) + 1;
  ledgerAdd(w, v.res, 'gathered', 1);
  w.rev.nature += 1;
}

// ---------- ทางเข้าจาก agents.js ----------
const PICK = { fell: pickFell, plant: pickPlant, hunt: pickHunt, fish: pickFish, prospect: pickProspect };
const RUN = { fell: runFell, plant: runPlant, hunt: runHunt, fish: runFish, prospect: runProspect };

/** งานใหม่ของคนอาชีพป่าและน้ำ (ที่ทำงานตาม workplaceOf) · ไม่มีอาคาร/ไม่มีงาน = null */
export function pickNatureJob(w, p) {
  const kind = ROLE_KIND[p.role], site = kind ? workplaceOf(w, p) : null;
  return site ? PICK[kind](w, p, site) : null;
}

/** ลงมือ 1 tick ตามชนิดงาน · คืนนาทีแรงงานที่ใช้ (agents.js เพิ่มฝีมือตามนี้) · ที่ทำงานหายแล้ว = จบงาน (แบกอยู่ = แบกกลับ) */
export function runNatureJob(w, p, j, minutes) {
  if (!live(siteById(w, j.site))) return p.carry ? natureToHaul(w, p) : endJob(p), 0;
  return RUN[j.kind](w, p, j, minutes);
}

/** ช่องที่ต้องไปยืนในงานป่าและน้ำ */
export const natureLegTile = (w, p, j) => (j.kind === 'hunt' ? huntTile(w, p, j) : j.tile);
