// state.js — โลกของเกม : createWorld · rand · นาฬิกา · serialize/deserialize · hashWorld
// Pure JS : 0 DOM · ตัวเลขและชื่อทั้งหมดมาจาก gameDb.js (โครงข้อมูลอธิบายใน docs/settlers/DESIGN.md หัวข้อ 3 และ 6)
import {
  GAME_META, DAILY_PHASES, DAY_RULES, LIFE_STAGES, LIFE, START, NATURE, RESOURCES, BUILDINGS, POLICIES, STAGES, SEASONS, UNITS, BIOME_TILES,
  HUB, OLD_GROWTH, TORCH,
} from './gameDb.js';
import { FOG_FRINGE, MAP, buildMap, clearRouteCache, forestDepths, findRoute, hexDist, isWalkable, moveStart, pickOreVeins, tileHash } from './map.js';
import { initWildlife } from './wildlife.js';

export const TICKS_PER_YEAR = GAME_META.ticksPerDay * GAME_META.daysPerSeason * GAME_META.seasonsPerYear;
/** รุ่นของสูตรอายุใน w.ageV (1 = เด็กโตเร็วตาม LIFE.growth) · ไม่มี = เซฟเก่า deserialize แปลง born ให้ */
const AGE_VERSION = 1;
/** ช่วงที่คนตื่น (behavior HOME) : นาทีเริ่มของมันคือจุดเริ่มเกมและจุดเรียกงานประจำเช้า */
const WAKE = DAILY_PHASES.find((p) => p.behavior === 'HOME');
export const WAKE_MINUTE = WAKE.from;
const LOOK_SPACE = 65536;
/** โอกาสที่ช่องที่ดินว่างมีก้อนหินประกอบฉาก (ค่าเดียวกับ SCATTER.rockChance ของ render เดิม · ไม่อยู่ใน gameDb) */
const ROCK_CHANCE = 0.07;
const ROCK_SALT = 40;
const ROCK_TILES = ['plain', 'lowland', 'upland'];
/** ถิ่นคนป่า (ไม่อยู่ใน gameDb · จูนใน E5) : ระยะที่ค่ายอยากอยู่ห่างถ้ำ (ช่อง) · จำนวนคนป่าในค่าย */
const TRIBE_DIST = 14, TRIBE_SIZE = 3;
const TRIBE_ID = 'wild_tribe';
/** ชนิดสัตว์ป่า คนป่า โจร ใน w.animals (render และ hazards อ้างชื่อเหล่านี้) */
export const CREATURE = Object.freeze({ wolf: 'wolf', boar: 'boar', tribe: 'tribe', bandit: 'bandit' });

// ====================== สุ่ม ======================
/** สายสุ่ม : rs = สายหลัก (ชีวิต การเดิน) · THREAT_STREAM = สายของภัย (สัตว์ป่า คนป่า โจร) แยกไว้เพื่อไม่ให้การสุ่มของภัยทุก tick ทำให้ผลของสายหลักเปลี่ยน */
export const THREAT_STREAM = 'rt';
const RT_SALT = 0x9e3779b9;

/** mulberry32 : สถานะเก็บใน w[stream] (uint32 · ค่าตั้งต้น w.rs) เพื่อให้บันทึกและทวนซ้ำได้ · sim สุ่มผ่านฟังก์ชันนี้เท่านั้น */
export function rand(w, stream = 'rs') {
  w[stream] = (w[stream] + 0x6d2b79f5) >>> 0;
  let t = w[stream];
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const randInt = (w, lo, hi, stream = 'rs') => lo + Math.floor(rand(w, stream) * (hi - lo + 1));

// ====================== นาฬิกา ======================
const NIGHT_FROM = DAILY_PHASES.find((p) => p.behavior === 'SLEEP').from;
const phaseAt = (minute) => DAILY_PHASES.find((p) => (p.from < p.to ? minute >= p.from && minute < p.to : minute >= p.from || minute < p.to));

/** แสง 0..1 : กลางคืน (SLEEP) = 0 · ช่วงตื่น (HOME) ไล่ขึ้น · ช่วงเย็นก่อนนอน duskMin ไล่ลง · นอกนั้น = 1 */
function lightAt(minute, phase) {
  const f = (minute - phase.from) / (phase.to - phase.from);
  if (phase.behavior === 'SLEEP') return 0;
  if (phase.behavior === 'HOME') return f;
  const toNight = phase.to - minute;
  if (phase.to === NIGHT_FROM && toNight < DAY_RULES.duskMin) return toNight / DAY_RULES.duskMin;   // ไล่ลงก่อนเข้านอน
  return 1;
}

/** นาฬิกาจาก tick (รับโลกหรือตัวเลข tick) · year และ day นับจาก 1 · day = วันที่ในฤดู */
export function clockOf(wOrTick) {
  const tick = typeof wOrTick === 'number' ? wOrTick : wOrTick.tick;
  const dayIndex = Math.floor(tick / GAME_META.ticksPerDay);
  const minute = (tick % GAME_META.ticksPerDay) * GAME_META.minutesPerTick;
  const seasonCount = Math.floor(dayIndex / GAME_META.daysPerSeason);
  const phase = phaseAt(minute), seasonIndex = seasonCount % GAME_META.seasonsPerYear;
  return {
    tick, dayIndex, minute, phase: phase.id, light: lightAt(minute, phase),
    day: (dayIndex % GAME_META.daysPerSeason) + 1,
    seasonIndex, season: SEASONS[seasonIndex].id,
    year: Math.floor(seasonCount / GAME_META.seasonsPerYear) + 1,
  };
}
/** tick แรกของช่วงตื่น = ตอนที่งานประจำเช้าทำงาน */
export const isDawn = (w) => clockOf(w).minute === WAKE_MINUTE;
/** ช่วงมืด (นาทีของวัน) : คนถือคบเพลิง กองไฟติด */
export const isDark = (minute) => minute >= TORCH.fromMin || minute < TORCH.toMin;
export const tickOfMinute = (minute) => minute / GAME_META.minutesPerTick;

// ====================== คน ======================
/** ปีเกมที่ใช้โตจาก 0 ถึง LIFE.growth.untilAge (ช่วงโตเร็ว) */
const fastYears = () => LIFE.growth.untilAge / LIFE.growth.perYear;
/** อายุ (ปี) จากปีเกมที่ผ่านไปตั้งแต่เกิด : ช่วงโตเร็ว perYear ขวบต่อปีเกม แล้วปีละ 1 */
const ageAfter = (years) => (years < fastYears() ? years * LIFE.growth.perYear : LIFE.growth.untilAge + (years - fastYears()));
/** ปีเกมที่ต้องผ่านไปจากเกิดจนอายุ age (ฟังก์ชันผกผันของ ageAfter) */
const yearsToAge = (age) => (age < LIFE.growth.untilAge ? age / LIFE.growth.perYear : fastYears() + (age - LIFE.growth.untilAge));
/** อายุของคน (ปี ทศนิยม) : ที่เดียวที่แปลง born → อายุ */
export const ageOf = (w, p) => ageAfter((w.tick - p.born) / TICKS_PER_YEAR);
/** tick เกิดของคนที่อายุ age ปีในตอนนี้ (ใช้สร้างคนและตั้งฉากเทส) */
export const bornForAge = (w, age) => Math.round(w.tick - yearsToAge(age) * TICKS_PER_YEAR);
/** วัยของคน : 'child' | 'adult' | 'elder' ตาม LIFE_STAGES.ageRange */
export function lifeStageOf(w, p) {
  const age = ageOf(w, p);
  return age < LIFE_STAGES.adult.ageRange[0] ? 'child' : age >= LIFE_STAGES.elder.ageRange[0] ? 'elder' : 'adult';
}

/** สร้างคน 1 คนในวัย stage ที่ช่อง at · age (ปี) ไม่ระบุ = สุ่มในช่วงอายุของวัย (ทารก = ส่ง 0) · lifeStage = วัยล่าสุดที่ sim เห็น (hazards.js ใช้จับการเปลี่ยนวัย) · taught = เคยนั่งกองไฟกับผู้สูงอายุแล้วหรือยัง */
export function makePerson(w, stage, at, ageYears, sex = null) {
  const def = LIFE_STAGES[stage], age = ageYears ?? def.ageRange[0] + rand(w) * (def.ageRange[1] - def.ageRange[0]);
  const skill = Object.fromEntries(def.canWorkRoles.map((r) => [r, LIFE.skill.start]));
  return {
    id: w.nextId++, look: Math.floor(rand(w) * LOOK_SPACE), sex: sex || (rand(w) < 0.5 ? 'f' : 'm'),
    born: bornForAge(w, age),
    home: null, work: null, role: null, skill, family: 0,
    at, to: at, moveT: 0, route: [], routeI: 0,
    state: 'idle', task: null, job: null, carry: null,
    hp: def.hp, fedDay: -1, hungryDays: 0, shift: 'day',
    lifeStage: stage, taught: false, camp: null, torch: false,   // camp = id แคมป์ที่นอนคืนนี้ (agents.js) · torch = ถือคบเพลิงอยู่ (ช่วงมืด เดินนอกรัศมีกองไฟ)
    exposure: 0, sick: false,   // นอนนอกบ้าน (hazards.js stepExposure) : คะแนนสะสมจากคืนที่ไม่มีเตียง · ป่วยเมื่อถึง EXPOSURE.sickAt · outLast = คืนที่แล้วนอนนอกบ้าน (วันนี้ไม่ฟื้น hp)
    outLast: false,
    mealDebt: 0, mealDay: -1, mealDue: 0,   // มื้อเย็น (hazards.js) : เศษมื้อที่ค้าง · วันที่เริ่มคิดมื้อล่าสุด · หน่วยอาหารที่ต้องจ่ายของวันนั้น
  };
}

/** สร้างสัตว์ป่า/คนป่า/โจรหนึ่งตัวที่ช่อง at (ยังไม่ใส่ลง w.animals) · type : wolf | boar | tribe | bandit · def = แถวใน UNITS · look ใช้เลือกแถวภาพของคนนอก (ไม่สุ่ม ใช้เลข id) */
export function makeCreature(w, type, at, def) {
  const id = w.nextId++;
  return {
    id, type, look: Math.imul(id, 2654435761) >>> 16, at, to: at, moveT: 0, route: [], routeI: 0, goal: null,
    hp: UNITS[def].hp, state: 'stand', mode: 'idle', target: null, home: at, carry: null, wait: 0,
  };
}

/** จับเป็นครอบครัว : ผู้ใหญ่จับคู่ตามลำดับ (เหลือ 1 คนอยู่เดี่ยว) · เด็กและผู้สูงอายุเข้าครอบครัวที่คนน้อยสุด (เสมอกันเอาครอบครัวแรก) */
function groupFamilies(adults, children, elders) {
  const families = [];
  for (let i = 0; i < adults.length; i += 2) families.push(adults.slice(i, i + 2));
  for (const p of [...children, ...elders]) {
    const smallest = families.reduce((best, f) => (f.length < best.length ? f : best), families[0]);
    smallest.push(p);
  }
  families.forEach((f, i) => f.forEach((p) => { p.family = i + 1; }));
}

function startPeople(w, at) {
  const make = (n, stage) => Array.from({ length: n }, () => makePerson(w, stage, at));
  const [lo, hi] = START.coupleAge, adults = [];
  for (let i = 0; i < START.couples; i++) {   // คู่สามีภรรยา : ชายแล้วหญิง ติดกัน (groupFamilies จับคู่ตามลำดับ)
    for (const sex of ['m', 'f']) adults.push(makePerson(w, 'adult', at, lo + rand(w) * (hi - lo), sex));
  }
  const children = make(START.children, 'child'), elders = make(START.elders, 'elder');
  groupFamilies(adults, children, elders);
  return [...adults, ...children, ...elders].sort((a, b) => a.id - b.id);   // ไม่มีเตียงตอนเริ่ม (home = null) : ต้องสร้างกระโจมเอง
}

// ====================== ตัวโลก ======================
export function makeSite(w, type, tile, stage = 'planned') {
  const def = BUILDINGS[type];
  return {
    id: w.nextId++, type, tile, stage, progress: 0,
    need: { ...def.cost }, stock: {}, held: {}, coming: {}, workers: [],
    hp: def.hp ?? null, face: null, lit: false, crop: type === 'farm' ? 0 : null, herd: 0, blankets: 0,
    // prod : สถานะงานผลิต (sites.js) · cycle = นาทีแรงงานของรอบ/หว่าน/เกี่ยว · craft = นาทีของการประดิษฐ์ · growth = วันโตของแปลง · tended = นาทีดูแลวันนี้ · tendDays = วันที่ดูแลครบในฤดูนี้
    //        feedDebt = อาหารสัตว์ที่ค้างจ่ายเป็นเศษ · fed = วันก่อนสัตว์ได้กินครบ · burn = เศษของฟืนท่อนที่กำลังไหม้ (1→0) · order = { recipe, n } คำสั่งประดิษฐ์ · meal = อาหารที่กองไฟควรมีไว้กินมื้อเย็น (ตั้งทุกเช้าโดย hazards.js)
    prod: { cycle: 0, craft: 0, growth: 0, tended: 0, tendDays: 0, feedDebt: 0, fed: true, burn: 0, order: null, meal: 0 },
    clear: null, cancelled: false,   // clear = แผนถางที่ (sites.js ใส่ตอนเข้าขั้น clearing) · cancelled = ยกเลิกแล้วรอขนของกลับ
  };
}

function natureArrays(map) {
  const n = map.tiles.length, trees = new Uint8Array(n), rocks = new Uint8Array(n), oldTier = new Uint8Array(n), depth = forestDepths(map);
  const trail = new Set((map.trails || []).flatMap((tr) => tr.tiles));   // ทางธรรมชาติขึ้นเขาโล่ง ไม่มีต้นไม้หรือก้อนหิน
  for (const t of map.tiles) {
    if (trail.has(t.idx)) continue;
    if (t.type === 'forest') { trees[t.idx] = NATURE.treesPerForestTile; oldTier[t.idx] = Math.min(OLD_GROWTH.wood.length - 1, depth[t.idx] - 1); }
    else if (ROCK_TILES.includes(t.type) && tileHash(t.x, t.y, ROCK_SALT) < ROCK_CHANCE) rocks[t.idx] = 1;
  }
  return { trees, rocks, oldTier, oldTrees: Uint8Array.from(trees) };   // oldTrees = ต้นดั้งเดิมที่ยังยืนอยู่ (ดัชนี 0..oldTrees-1 · ต้นปลูกอยู่หลังจากนั้น)
}

/** หมอก : รัศมี START.visionRadius รอบจุดเริ่ม = 1 (เห็น) · วงถัดไป = 2 (ขอบหมอก) · นอกนั้น 0 */
function startVision(map) {
  const vis = new Uint8Array(map.tiles.length);
  for (const t of map.tiles) {
    const d = hexDist(t, map.start);
    vis[t.idx] = d <= START.visionRadius ? 1 : d <= START.visionRadius + FOG_FRINGE ? 2 : 0;
  }
  return vis;
}

/** ช่องค่ายคนป่า : ช่อง forest/upland ที่เดินได้และเดินจากจุดเริ่มไปถึง ระยะใกล้ TRIBE_DIST ที่สุด (เสมอกัน idx ต่ำ) · ไม่มี = null · ไม่สุ่ม */
function pickTribeCamp(w) {
  const types = new Set(UNITS[TRIBE_ID].spawnBiomes.flatMap((b) => BIOME_TILES[b] || []));
  const trail = new Set((w.map.trails || []).flatMap((tr) => tr.tiles));   // ไม่ตั้งค่ายบนทางธรรมชาติขึ้นเขา
  const cand = w.map.tiles.filter((t) => types.has(t.type) && isWalkable(w, t) && w.vis[t.idx] === 0 && !trail.has(t.idx))
    .sort((a, b) => Math.abs(hexDist(a, w.map.start) - TRIBE_DIST) - Math.abs(hexDist(b, w.map.start) - TRIBE_DIST) || a.idx - b.idx);
  const hit = cand.slice(0, 40).find((t) => findRoute(w, w.map.start.idx, t.idx, {}));
  return hit ? hit.idx : null;
}

/** ตั้งค่ายคนป่า (ถ้ามีที่) พร้อมคนป่า TRIBE_SIZE คนที่ค่าย */
function placeTribe(w) {
  w.tribe.camp = pickTribeCamp(w);
  if (w.tribe.camp === null) return;
  for (let i = 0; i < TRIBE_SIZE; i++) w.animals.push(makeCreature(w, CREATURE.tribe, w.tribe.camp, TRIBE_ID));
}

/** โลกใหม่ : mapV 1 = หุบเขาเดิม · 2 = หุบเขาใหญ่ (size ช่องต่อด้าน) · pickStart (เฉพาะ mapV 2) = รอผู้เล่นเลือกจุดตั้งแคมป์ : ยังไม่มีคน ของ หรือสัตว์ หมอกทั้งแผนที่ เวลาไม่เดินจนคำสั่ง settle_camp */
export function createWorld(seed, { mapV = 1, size, pickStart = false } = {}) {
  const map = buildMap(seed, { mapV, size }), n = map.tiles.length;
  const w = {
    seed, rs: seed >>> 0, rt: (seed ^ RT_SALT) >>> 0, tick: tickOfMinute(WAKE_MINUTE), version: GAME_META.version, map,
    ...natureArrays(map), cover: new Uint8Array(n), wear: new Float32Array(n * 3), steps: new Uint16Array(n * 3), vis: new Uint8Array(n),
    people: [], sites: [], animals: [], gift: null,
    camps: [],        // แคมป์กลางคืน [{ id, tile, members: [id คน] }] (agents.js)
    ore: pickOreVeins(map, seed), oreChecked: [], oreSigns: [],   // สายแร่ที่ซ่อนอยู่ (map.js) · ช่องที่นักหาแร่เคาะแล้ว (รายการ idx เรียงตามเวลาเคาะ)
    tribe: { camp: null, relation: 'unknown' }, policy: Object.keys(POLICIES)[0], stage: STAGES[0].id, stageSince: 0,
    ledger: Object.fromEntries(Object.keys(RESOURCES).map((r) => [r, { gathered: 0, made: 0, eaten: 0, used: 0, lost: 0 }])),
    weather: { flooded: [] },   // ช่องที่ท่วมอยู่ (hazards.js dailyWeather · เฉพาะฤดูฝน)
    rev: { wear: 0, nature: 0, vis: 0 }, history: [], nextId: 1, fieldsV: 1, ageV: AGE_VERSION,
    mapV: map.mapV, mapSize: map.w, pickingCamp: map.mapV >= 2 && !!pickStart,
  };
  if (!w.pickingCamp) foundCamp(w, map.start.idx);
  return w;
}

/** ตั้งหมู่บ้านที่ช่อง tile : จุดเริ่มของแผนที่ กองของติดตัว คน หมอก ค่ายคนป่า สัตว์ป่า · คืนกองของ · createWorld เรียกเอง หรือคำสั่ง settle_camp เรียกเมื่อผู้เล่นเลือกจุด */
export function foundCamp(w, tile) {
  if (tile !== w.map.start.idx) moveStart(w.map, tile);
  w.pickingCamp = false;
  clearRouteCache(w);   // reachFromStart คิดจากจุดเริ่มเดิม
  w.vis = startVision(w.map);
  const pile = makeSite(w, START.hub, tile, 'done');
  pile.need = {};
  pile.stock = { ...START.stock };
  w.sites.push(pile);
  w.people = startPeople(w, tile);
  w.stageSince = w.tick;
  placeTribe(w);
  initWildlife(w);   // ท้ายสุด : เลข id และสายสุ่มของสัตว์ป่าไม่ไปรบกวนของเดิม
  return pile;
}

// ====================== บันทึกและ hash ======================
const TYPED = { trees: Uint8Array, oldTier: Uint8Array, oldTrees: Uint8Array, rocks: Uint8Array, cover: Uint8Array, wear: Float32Array, steps: Uint16Array, vis: Uint8Array };

/** JSON ล้วน (ไม่รวมแผนที่ เพราะสร้างซ้ำจาก seed + mapV + mapSize ได้ · จุดเริ่มที่ผู้เล่นเลือกเก็บเป็น startTile) · typed array → array · ลำดับคีย์คงที่ */
export function serialize(w) {
  const { map, ...rest } = w;
  const out = {};
  for (const [k, v] of Object.entries(rest)) out[k] = k in TYPED ? Array.from(v) : v;
  if (w.mapV >= 2) out.startTile = map.start.idx;
  return JSON.parse(JSON.stringify(out));
}

/** เซฟก่อนเด็กโตเร็ว (ไม่มี w.ageV) : born แปลตรงเป็นปีเกม · ตั้ง born ใหม่ให้อายุทุกคนเท่าเดิม (ผู้ใหญ่ไม่กระโดด · เด็กโตเร็วขึ้นจากอายุเดิม)
 *  ผู้ใหญ่ที่อายุต่ำกว่าเกณฑ์ผู้ใหญ่ใหม่ (เดิมเริ่ม 14) ตั้งเป็นอายุเกณฑ์ เพื่อไม่ย้อนกลับเป็นเด็ก */
function migrateAges(w) {
  if (w.ageV === AGE_VERSION) return;
  const adultAt = LIFE_STAGES.adult.ageRange[0];
  for (const p of w.people) {
    const old = (w.tick - p.born) / TICKS_PER_YEAR;
    const grown = p.lifeStage === 'adult' || p.lifeStage === 'elder';
    p.born = bornForAge(w, grown && old < adultAt ? adultAt : old);
  }
  w.ageV = AGE_VERSION;
}

/** คืนโลกจากผล serialize (รับวัตถุหรือสตริง JSON) */
export function deserialize(data) {
  const src = typeof data === 'string' ? JSON.parse(data) : JSON.parse(JSON.stringify(data));
  const { startTile = null, ...rest } = src, mapV = src.mapV || 1, mapSize = src.mapSize || MAP.size;   // เซฟเก่าไม่มี mapV = หุบเขาเดิม
  const w = { ...rest, mapV, mapSize, pickingCamp: !!src.pickingCamp, map: buildMap(src.seed, { mapV, size: mapSize }) };
  if (startTile !== null) moveStart(w.map, startTile);
  for (const [k, Type] of Object.entries(TYPED)) w[k] = Type.from(src[k] || new Array(src.trees.length).fill(0));   // บันทึกเก่าไม่มี oldTier/oldTrees = ทุกต้นชั้น 0
  migrateAges(w);
  migrateCamp(w);
  migrateL4(w);
  return w;
}

/** เซฟก่อนใบ L4 : ผู้ใหญ่ได้ฝีมือเริ่มของอาชีพที่เพิ่งเพิ่มใน canWorkRoles · ล้างธงน้ำท่วมของอาคารที่ซ่อมเสร็จแล้ว · ดูวัยที่บันทึกไว้ : เด็กที่อายุถึงเกณฑ์กลางวันเลื่อนวัยตอนรุ่งสาง (life.js) เซฟไป-กลับจึงไม่เปลี่ยนโลก */
function migrateL4(w) {
  for (const p of w.people) for (const role of LIFE_STAGES[p.lifeStage || lifeStageOf(w, p)].canWorkRoles) p.skill[role] ??= p.taught ? LIFE.skill.taught : LIFE.skill.start;
  for (const s of w.sites) if (s.wrecked && s.stage === 'done') delete s.wrecked;
}

/** เซฟก่อน K8 : กองไฟแยกและทาวน์ฮอลล์เลิกเป็นอาคาร · รื้อ (cancelled : ของที่เหลือถูกขนเข้าคลังที่ใกล้สุดตามปกติ)
 *  ทาวน์ฮอลล์ที่เสร็จแล้ว = แคมป์กลางระดับสุดท้าย · เซฟที่ไม่มีระดับ = ระดับ 1 (storageCapOf อ่าน site.level || 1) */
const RETIRED_FIRE = 'campfire', RETIRED_HALL = 'townhall';
function migrateCamp(w) {
  const hub = w.sites.find((s) => s.type === START.hub);
  for (const s of w.sites) {
    if ((s.type !== RETIRED_FIRE && s.type !== RETIRED_HALL) || s.cancelled) continue;
    if (s.type === RETIRED_HALL && s.stage === 'done' && hub) { hub.level = HUB.levels.length; hub.seen = false; }
    s.cancelled = true;
    s.workers = [];
    s.lit = false;
  }
}

/** FNV-1a 32 บิต ของ JSON ของ serialize(w) · คืนเลขฐานสิบหก 8 หลัก · หุบเขาเดิมไม่นับฟิลด์ของโลกใหม่ แฮชจึงเท่ากับก่อนมี mapV */
export function hashWorld(w) {
  const { mapV, mapSize, pickingCamp, ...base } = serialize(w), text = JSON.stringify(mapV >= 2 ? { ...base, mapV, mapSize, pickingCamp } : base);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}
