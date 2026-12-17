// state.js — โลกของเกม : createWorld · rand · นาฬิกา · serialize/deserialize · hashWorld
// Pure JS : 0 DOM · ตัวเลขและชื่อทั้งหมดมาจาก gameDb.js (โครงข้อมูลอธิบายใน docs/settlers/DESIGN.md หัวข้อ 3 และ 6)
import {
  GAME_META, DAILY_PHASES, DAY_RULES, LIFE_STAGES, LIFE, START, NATURE, RESOURCES, BUILDINGS, POLICIES, STAGES, SEASONS, UNITS, BIOME_TILES,
  HUB, OLD_GROWTH, PATH_B, PROTO, SUBURB, TORCH, TOWN,
} from './gameDb.js';
import { FOG_FRINGE, MAP, buildMap, clearRouteCache, forestDepths, findRoute, hexDist, isRim, isWalkable, moveStart, neighbor, pickOreVeins, planOf, reachFromStart, tileHash, tilesWithin } from './map.js';
import { initWildlife } from './wildlife.js';

// ====================== ruleset : โหมดเดิม (ไม่มี w.ruleset) กับ Path B ======================
// ตัวช่วยอ่านค่าตาม ruleset ของโลกหรือ site (site ของโลก Path B มี ruleset ติดตัว) · sim render ui อ่านตารางของอาคาร ของ ด่าน ผ่านที่นี่
export const isPathB = (wOrSite) => wOrSite?.ruleset === PATH_B.id;
export const daysPerSeasonOf = (wOrTick) => (isProto(wOrTick) ? PROTO.daysPerSeason : isTown(wOrTick) ? TOWN.daysPerSeason : isPathB(wOrTick) ? PATH_B.daysPerSeason : GAME_META.daysPerSeason);
export const ticksPerYearOf = (w) => GAME_META.ticksPerDay * daysPerSeasonOf(w) * GAME_META.seasonsPerYear;
export const realSecPerDayOf = (w) => (isPathB(w) ? PATH_B.realSecPerDay : GAME_META.realSecPerDay);
/** ต้นแบบ 5 วัน : โลก Path B ที่มี w.proto */
export const isProto = (w) => !!w?.proto;
/** ต้นแบบเมือง : โลก Path B ที่มี w.town = { team, log } · team = ทีมที่ออกสำรวจอยู่ (life.js) */
export const isTown = (w) => !!w?.town;
export const onTrip = (w, p) => !!w.town?.team?.members.includes(p.id);
/** ของ item จากซากติดตั้งในเมืองแล้วไหม (ต้นแบบเมือง) */
export const hasItem = (w, item) => isTown(w) && w.sites.some((s) => s.installed === item || (s.orchard && item === TOWN.ruins.grove.item));
/** ตัวคูณมื้ออาหาร : ตู้อบแห้งทำให้อาหารหมดช้าลง · โหมดอื่น = 1 */
export const mealMultOf = (w) => (hasItem(w, TOWN.ruins.diner.item) ? TOWN.dryer.meals : 1);
export const startOf = (w) => (isProto(w) ? PROTO_START : isTown(w) ? TOWN_START : isPathB(w) ? PATH_B.start : START);
const PROTO_START = Object.freeze({ ...PATH_B.start, stock: PROTO.stock });
const TOWN_START = Object.freeze({ ...PATH_B.start, ...TOWN.start });
export const stagesOf = (w) => (isPathB(w) ? PATH_B.stages : STAGES);
export const tribeBefriendCostOf = (w) => (isPathB(w) ? PATH_B.tribeBefriendCost : UNITS.wild_tribe.befriendCost);
/** แถวของทรัพยากร id (ของโหมดไหนก็ได้) · ไม่รู้จัก = null */
export const resDef = (id) => RESOURCES[id] || PATH_B.resources[id] || PROTO.resources[id] || TOWN.resources[id] || null;
const PATH_B_RES = Object.freeze([...Object.keys(RESOURCES).filter((k) => !PATH_B.retiredResources.includes(k)), ...Object.keys(PATH_B.resources)]);
export const resourceIdsOf = (w) => (isPathB(w) ? [...PATH_B_RES, ...(isProto(w) || isTown(w) ? Object.keys(PROTO.resources) : []), ...(isTown(w) ? Object.keys(TOWN.resources) : [])] : Object.keys(RESOURCES));
/** อาคารของ Path B : แถวเดิมทับด้วย buildingOverrides + อาคารใหม่ */
const PATH_B_DEFS = Object.freeze({
  ...Object.fromEntries(Object.entries(BUILDINGS).map(([id, def]) => [id, Object.freeze({ ...def, ...PATH_B.buildingOverrides[id] })])), ...PATH_B.buildings, ...PROTO.sites, ...TOWN.sites,
});
const defsOf = (wOrSite) => (isPathB(wOrSite) ? PATH_B_DEFS : BUILDINGS);
/** แถวของอาคาร id ใน ruleset ของโลกหรือ site · ไม่มีในโหมดนั้น = null */
export const bldgDef = (wOrSite, id) => { const defs = defsOf(wOrSite); return Object.hasOwn(defs, id) ? defs[id] : null; };
/** แถวของอาคารที่ site นี้เป็นอยู่ */
export const siteDef = (site) => bldgDef(site, site.type);
export const isBuildingRetired = (wOrSite, id) => !!BUILDINGS[id]?.retired || (isPathB(wOrSite) && PATH_B.retiredBuildings.includes(id)) || (isProto(wOrSite) && !PROTO.buildings.includes(id)) || (isTown(wOrSite) ? !TOWN.buildings.includes(id) : Object.hasOwn(TOWN.sites, id));
/** อาคารที่ยังใช้อยู่ในโหมดนี้ (ไม่รวมแคมป์กลางและงานขยายแคมป์) */
export const bldgListOf = (w) => Object.values(defsOf(w)).filter((b) => !isBuildingRetired(w, b.id) && b.id !== START.hub && !b.campLevel && !b.proto);

/** tick ต่อปีของโหมดเดิม (โลก Path B ใช้ ticksPerYearOf) */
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

/** นาฬิกาของโลก w ณ tick ที่ระบุ (จำนวนวันต่อฤดูตาม ruleset) · year และ day นับจาก 1 · day = วันที่ในฤดู */
export function clockAt(w, tick) {
  const perSeason = daysPerSeasonOf(w);
  const dayIndex = Math.floor(tick / GAME_META.ticksPerDay);
  const minute = (tick % GAME_META.ticksPerDay) * GAME_META.minutesPerTick;
  const seasonCount = Math.floor(dayIndex / perSeason);
  const phase = phaseAt(minute), seasonIndex = seasonCount % GAME_META.seasonsPerYear;
  return {
    tick, dayIndex, minute, phase: phase.id, light: lightAt(minute, phase),
    day: (dayIndex % perSeason) + 1,
    seasonIndex, season: SEASONS[seasonIndex].id,
    year: Math.floor(seasonCount / GAME_META.seasonsPerYear) + 1,
  };
}
/** นาฬิกาตอนนี้ของโลก · รับตัวเลข tick ล้วนได้ = ปฏิทินของโหมดเดิม */
export const clockOf = (wOrTick) => (typeof wOrTick === 'number' ? clockAt(null, wOrTick) : clockAt(wOrTick, wOrTick.tick));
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
export const ageOf = (w, p) => ageAfter((w.tick - p.born) / ticksPerYearOf(w));
/** tick เกิดของคนที่อายุ age ปีในตอนนี้ (ใช้สร้างคนและตั้งฉากเทส) */
export const bornForAge = (w, age) => Math.round(w.tick - yearsToAge(age) * ticksPerYearOf(w));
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
  const start = startOf(w), [lo, hi] = start.coupleAge, adults = [];
  for (let i = 0; i < start.couples; i++) {   // คู่สามีภรรยา : ชายแล้วหญิง ติดกัน (groupFamilies จับคู่ตามลำดับ)
    for (const sex of ['m', 'f']) adults.push(makePerson(w, 'adult', at, lo + rand(w) * (hi - lo), sex));
  }
  const children = make(start.children, 'child'), elders = make(start.elders, 'elder');
  groupFamilies(adults, children, elders);
  return [...adults, ...children, ...elders].sort((a, b) => a.id - b.id);   // ไม่มีเตียงตอนเริ่ม (home = null) : ต้องสร้างกระโจมเอง
}

// ====================== ตัวฉัน (ผู้บุกเบิก · Path B) ======================
/** ชื่อที่ใช้ได้ : ตัดช่องว่างซ้ำและหัวท้าย ไม่เกิน PATH_B.pioneer.maxNameLen อักษร · ว่าง = fallback */
export function cleanPioneerName(name, fallback = PATH_B.pioneer.defaultName) {
  const text = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim() : '';
  return [...text].slice(0, PATH_B.pioneer.maxNameLen).join('').trim() || fallback;
}
/** ผู้ใหญ่คนแรกของหมู่บ้าน (ไม่มีผู้ใหญ่ = คนแรก) · ไม่มีคน = null */
const firstAdult = (w) => w.people.find((p) => lifeStageOf(w, p) === 'adult') || w.people[0] || null;
/** w.pioneer = { id, name, order: null | { kind:'site', site } | { kind:'tile', tile, mode }, needsHeir } · ตายแล้วรอผู้สืบทอด = มี family (ครอบครัวของผู้ล่วงลับ) เพิ่ม · id null = ยังไม่มีคน (รอเลือกจุดตั้งแคมป์ หรือหมู่บ้านว่าง) */
function makePioneer(w, name) {
  const first = firstAdult(w);
  return { id: first ? first.id : null, name: cleanPioneerName(name), order: null, needsHeir: false };
}

// ====================== ตัวโลก ======================
export function makeSite(w, type, tile, stage = 'planned') {
  const def = bldgDef(w, type);
  const site = {
    id: w.nextId++, type, tile, stage, progress: 0,
    need: { ...def.cost }, stock: {}, held: {}, coming: {}, workers: [],
    hp: def.hp ?? null, face: null, lit: false, crop: type === 'farm' ? 0 : null, herd: 0, blankets: 0,
    // prod : สถานะงานผลิต (sites.js) · cycle = นาทีแรงงานของรอบ/หว่าน/เกี่ยว · craft = นาทีของการประดิษฐ์ · growth = วันโตของแปลง · tended = นาทีดูแลวันนี้ · tendDays = วันที่ดูแลครบในฤดูนี้
    //        feedDebt = อาหารสัตว์ที่ค้างจ่ายเป็นเศษ · fed = วันก่อนสัตว์ได้กินครบ · burn = เศษของฟืนท่อนที่กำลังไหม้ (1→0) · order = { recipe, n } คำสั่งประดิษฐ์ · meal = อาหารที่กองไฟควรมีไว้กินมื้อเย็น (ตั้งทุกเช้าโดย hazards.js)
    prod: { cycle: 0, craft: 0, growth: 0, tended: 0, tendDays: 0, feedDebt: 0, fed: true, burn: 0, order: null, meal: 0 },
    clear: null, cancelled: false,   // clear = แผนถางที่ (sites.js ใส่ตอนเข้าขั้น clearing) · cancelled = ยกเลิกแล้วรอขนของกลับ
  };
  if (isPathB(w)) site.ruleset = PATH_B.id;   // ฟังก์ชันที่รับแค่ site อ่านแถวอาคารตาม ruleset ได้ · โหมดเดิมไม่มีฟิลด์นี้
  return site;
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

/** อาหารป่าเต็มที่ต่อช่องตามชนิดช่อง (Path B · PATH_B.forage.cap) */
export const forageCap = (t) => PATH_B.forage.cap[t.type] || 0;
const initForage = (map) => Uint8Array.from(map.tiles, forageCap);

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

/** ซากบ้านรอบกองไฟ (ต้นแบบ 5 วัน) : กระจายรอบทิศในระยะ PROTO.ruins.dist · ไม่สุ่ม (ของในบ้านหมุนตาม seed) · ถางต้นไม้และหินในช่องออก */
function placeRuins(w) {
  const { count, dist: [near, far], gap } = PROTO.ruins, hub = w.map.start, c = planOf(hub.x, hub.y), finds = Object.keys(PROTO.finds), taken = [];
  const trail = new Set((w.map.trails || []).flatMap((tr) => tr.tiles)), reach = reachFromStart(w), lot = new Set(['plain', 'lowland', 'forest']);
  const open = tilesWithin(w.map, hub, far).filter((t) => hexDist(t, hub) >= near && lot.has(t.type) && reach[t.idx] && !trail.has(t.idx) && !isRim(w.map, t));
  const away = (t, want) => { const p = planOf(t.x, t.y), d = Math.abs(Math.atan2(p.py - c.py, p.px - c.px) - want) % (Math.PI * 2); return Math.min(d, Math.PI * 2 - d); };
  for (let i = 0; i < count; i++) {
    const want = (i / count) * Math.PI * 2, score = (t) => away(t, want) * 2 + Math.abs(hexDist(t, hub) - (near + (i % 2)));
    const spot = open.filter((t) => taken.every((x) => hexDist(x, t) >= gap)).sort((a, b) => score(a) - score(b) || a.idx - b.idx)[0];
    if (!spot) break;
    taken.push(spot);
    for (const arr of [w.trees, w.oldTrees, w.oldTier, w.rocks]) arr[spot.idx] = 0;
    w.cover[spot.idx] = 1;
    const site = makeSite(w, PROTO.ruin, spot.idx, 'done');
    site.need = {};
    site.find = finds[(i + w.seed) % finds.length];
    w.sites.push(site);
  }
  w.proto.start = w.people.length;
}

/** เมืองเริ่มต้นและซากทุกแห่ง (ต้นแบบเมือง) : อาคารที่มีอยู่แล้วรอบกองไฟ · ซากคนละทิศ ไกล TOWN.ruinDist · ไม่สุ่ม (ทิศหมุนตาม seed) */
function placeTown(w) {
  const hub = w.map.start, c = planOf(hub.x, hub.y), reach = reachFromStart(w), trail = new Set((w.map.trails || []).flatMap((tr) => tr.tiles)), taken = [hub];
  const bearing = (t) => { const p = planOf(t.x, t.y); return Math.atan2(p.py - c.py, p.px - c.px); };
  const away = (t, want) => { const d = Math.abs(bearing(t) - want) % (Math.PI * 2); return Math.min(d, Math.PI * 2 - d); };
  const put = (type, [near, far], gap, want, types) => {
    const open = tilesWithin(w.map, hub, far).filter((t) => hexDist(t, hub) >= near && types.includes(t.type) && reach[t.idx] && !trail.has(t.idx) && !isRim(w.map, t) && taken.every((x) => hexDist(x, t) >= gap));
    const spot = open.sort((a, b) => away(a, want) - away(b, want) || a.idx - b.idx)[0];
    if (!spot) return null;
    taken.push(spot);
    for (const arr of [w.trees, w.oldTrees, w.oldTier, w.rocks]) arr[spot.idx] = 0;
    w.cover[spot.idx] = 1;
    const site = makeSite(w, type, spot.idx, 'done');
    site.need = {};
    w.sites.push(site);
    return site;
  };
  const turn = (i, n) => ((i / n) * 2 + (w.seed % 6) / 6) * Math.PI, ground = ['plain', 'lowland', 'forest'];
  TOWN.prebuilt.forEach((type, i) => put(type, TOWN.lot.dist, TOWN.lot.gap, turn(i, TOWN.prebuilt.length), ground));
  const kinds = Object.values(TOWN.ruins);
  kinds.forEach((kind, i) => {
    const site = put(kind.type, kind.dist || TOWN.ruinDist, TOWN.lot.gap, turn(i + 0.5, kinds.length), ground);
    if (!site) return;
    site.ruin = kind.id;
    for (const t of tilesWithin(w.map, w.map.tiles[site.tile], TOWN.ruinSight)) w.vis[t.idx] = 1;
  });
  w.town.suburb = planSuburb(w);
  w.shelterDone = true;   // เมืองมีบ้านแล้ว : ไม่ล็อกอาคารรอที่พัก และไม่มีหน้า "ทุกคนมีที่นอน"
  w.homesDirty = true;
}

/** ถนนตรงหนึ่งสายจากช่อง t ไปทิศ e พร้อมช่องอาคารสองข้าง : คืน { street, lots } · มีช่องที่ใช้ไม่ได้ = null · ok(t) = ช่องที่สร้างเมืองเก่าได้ */
function streetFrom(w, t, e, ok) {
  const street = [], step = (from, dir) => neighbor(w.map, from, (dir + 6) % 6);
  for (let i = 0, at = t; i < SUBURB.parts * SUBURB.partTiles; i++, at = at && step(at, e)) { if (!at || !ok(at)) return null; street.push(at); }
  const lots = SUBURB.lots.map(([i, side]) => { const dir = side ? e + 5 : e + 1; return { t: step(street[i], dir), front: (dir + 3) % 6, part: Math.floor(i / SUBURB.partTiles) }; });
  return lots.every((l) => l.t && ok(l.t)) ? { street, lots } : null;
}

/** ป่าที่กลืนเมืองเก่า : ต้นไม้ขึ้นรอบอาคารและท้ายซอย เว้นช่องถนนและช่องอาคาร (used) · ไม่ใช่ป่าแก่ */
function growGrove(w, { street }, used, ok) {
  const [far, share] = SUBURB.grove;
  for (const t of new Set(street.flatMap((s) => tilesWithin(w.map, s, far)))) {
    if (used.has(t.idx) || street.includes(t) || !ok(t) || w.trees[t.idx] || tileHash(t.x, t.y, w.seed + 7) >= share) continue;
    w.trees[t.idx] = tileHash(t.x, t.y, w.seed + 8) < 0.5 || street.some((s) => hexDist(s, t) === 1) ? 1 : NATURE.treesPerForestTile;
  }
}

/** ผังชานเมืองเก่า { open (เปิดแล้วกี่ช่วง), road, street, lots : [{ tile, kind, part, front }] } · อาคารยังไม่เกิดในโลกจนทีมไปถึง (step.js openPart) เพราะอาคารที่มีอยู่เปิดหมอกรอบตัว · ไม่สุ่ม (หมุนตาม seed) · ไม่มีที่ = null */
/** ช่องถนนทรุด : ช่องล่างของขั้นเนินแรกที่ถนนเก่าข้าม · ไม่ข้ามเนิน = ช่องราบใกล้ปลายถนน */
function slumpTile(w, road) {
  const [from, back] = SUBURB.slump, h = (k) => w.map.tiles[road[k]].h, k = road.findIndex((_, i) => i >= from && h(i) !== h(i - 1));
  return k < 0 ? road.findLast((i, j) => j <= road.length - back && w.vis[i] !== 1) ?? road.at(-back) : road[h(k) < h(k - 1) ? k : k - 1];
}
function planSuburb(w) {
  const hub = w.map.start, reach = reachFromStart(w), trail = new Set((w.map.trails || []).flatMap((tr) => tr.tiles)), ground = ['plain', 'lowland', 'forest'], taken = w.sites.map((s) => w.map.tiles[s.tile]);
  const ok = (t) => ground.includes(t.type) && reach[t.idx] && !trail.has(t.idx) && !isRim(w.map, t) && taken.every((x) => hexDist(x, t) >= SUBURB.gap), rank = (t) => tileHash(t.x, t.y, w.seed);
  const starts = tilesWithin(w.map, hub, SUBURB.dist[1]).filter((t) => hexDist(t, hub) >= SUBURB.dist[0] && ok(t)).sort((a, b) => rank(a) - rank(b) || a.idx - b.idx);
  for (const t of starts) for (let k = 0; k < 6; k++) {
    const plan = streetFrom(w, t, (k + w.seed) % 6, ok);
    if (!plan || hexDist(plan.street.at(-1), hub) < hexDist(t, hub) + SUBURB.partTiles) continue;   // ถนนต้องพาออกไกลขึ้น
    const route = findRoute(w, hub.idx, t.idx, {}), used = new Set([...plan.street.slice(1).map((x) => x.idx), ...plan.lots.map((l) => l.t.idx)]);
    if (!route || route.some((i) => used.has(i))) continue;
    const { order } = SUBURB, turn = w.seed % (order.length - 1), kinds = [order[0], ...order.slice(1 + turn), ...order.slice(1, 1 + turn)];
    const suburb = { open: 0, road: route.filter((i) => i !== t.idx && hexDist(w.map.tiles[i], hub) >= SUBURB.roadFrom), street: plan.street.map((x) => x.idx), lots: plan.lots.map((l, i) => ({ tile: l.t.idx, kind: kinds[i], part: l.part, front: l.front })) };
    for (const i of [...suburb.road, ...suburb.street]) for (const arr of [w.trees, w.oldTrees, w.oldTier, w.rocks]) arr[i] = 0;
    Object.assign(suburb, { slump: slumpTile(w, suburb.road), slumpSeen: false });
    growGrove(w, plan, new Set([...suburb.road, ...used]), ok);
    return suburb;
  }
  return null;
}

/** โลกใหม่ : mapV 1 = หุบเขาเดิม · 2 = หุบเขาใหญ่ (size ช่องต่อด้าน) · ruleset 'path_b' = โลกหลังล่ม (ใช้ mapV 2 เสมอ) · pickStart (เฉพาะ mapV 2) = รอผู้เล่นเลือกจุดตั้งแคมป์ : ยังไม่มีคน ของ หรือสัตว์ หมอกทั้งแผนที่ เวลาไม่เดินจนคำสั่ง settle_camp */
export function createWorld(seed, { mapV = 1, size, pickStart = false, ruleset = 'legacy', pioneerName, proto = false, town = false } = {}) {
  const rules = { ruleset, ...(proto ? { proto } : {}), ...(town ? { town } : {}) }, map = buildMap(seed, { mapV: isPathB(rules) ? PATH_B.mapV : mapV, size }), n = map.tiles.length;
  const w = {
    seed, rs: seed >>> 0, rt: (seed ^ RT_SALT) >>> 0, tick: tickOfMinute(WAKE_MINUTE), version: GAME_META.version, map,
    ...natureArrays(map), cover: new Uint8Array(n), wear: new Float32Array(n * 3), steps: new Uint16Array(n * 3), vis: new Uint8Array(n),
    people: [], sites: [], animals: [], gift: null,
    camps: [],        // แคมป์กลางคืน [{ id, tile, members: [id คน] }] (agents.js)
    ore: pickOreVeins(map, seed), oreChecked: [], oreSigns: [],   // สายแร่ที่ซ่อนอยู่ (map.js) · ช่องที่นักหาแร่เคาะแล้ว (รายการ idx เรียงตามเวลาเคาะ)
    tribe: { camp: null, relation: 'unknown' }, policy: Object.keys(POLICIES)[0], stage: stagesOf(rules)[0].id, stageSince: 0,
    ledger: Object.fromEntries(resourceIdsOf(rules).map((r) => [r, { gathered: 0, made: 0, eaten: 0, used: 0, lost: 0 }])),
    weather: { flooded: [] },   // ช่องที่ท่วมอยู่ (hazards.js dailyWeather · เฉพาะฤดูฝน)
    rev: { wear: 0, nature: 0, vis: 0 }, history: [], nextId: 1, fieldsV: 1, ageV: AGE_VERSION,
    mapV: map.mapV, mapSize: map.w, pickingCamp: map.mapV >= 2 && !!pickStart,
  };
  if (isPathB(rules)) Object.assign(w, { ruleset, forage: initForage(map), pendingMigrants: null, pioneer: makePioneer(w, pioneerName) });   // โหมดเดิมไม่มีสี่ฟิลด์นี้ : serialize/hashWorld เท่าเดิม
  if (proto) w.proto = { id: PROTO.id, ended: false, start: 0, stormHit: false };
  if (town) w.town = { id: TOWN.id, team: null, log: [] };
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
  pile.stock = { ...startOf(w).stock };
  w.sites.push(pile);
  w.people = startPeople(w, tile);
  w.stageSince = w.tick;
  if (isPathB(w)) {
    w.pioneer = makePioneer(w, w.pioneer?.name);
    w.history.push({ tick: w.tick, type: 'pioneer_start', id: w.pioneer.id, name: w.pioneer.name });
  }
  if (isProto(w)) placeRuins(w); else if (isTown(w)) placeTown(w); else placeTribe(w);
  initWildlife(w);   // ท้ายสุด : เลข id และสายสุ่มของสัตว์ป่าไม่ไปรบกวนของเดิม
  return pile;
}

// ====================== บันทึกและ hash ======================
const TYPED = { trees: Uint8Array, oldTier: Uint8Array, oldTrees: Uint8Array, rocks: Uint8Array, cover: Uint8Array, wear: Float32Array, steps: Uint16Array, vis: Uint8Array };
/** typed array ที่มีเฉพาะโลก Path B */
const TYPED_B = { forage: Uint8Array };

/** JSON ล้วน (ไม่รวมแผนที่ เพราะสร้างซ้ำจาก seed + mapV + mapSize ได้ · จุดเริ่มที่ผู้เล่นเลือกเก็บเป็น startTile) · typed array → array · ลำดับคีย์คงที่ */
export function serialize(w) {
  const { map, ...rest } = w;
  const out = {};
  for (const [k, v] of Object.entries(rest)) out[k] = k in TYPED || k in TYPED_B ? Array.from(v) : v;
  if (w.mapV >= 2) out.startTile = map.start.idx;
  return JSON.parse(JSON.stringify(out));
}

/** เซฟก่อนเด็กโตเร็ว (ไม่มี w.ageV) : born แปลตรงเป็นปีเกม · ตั้ง born ใหม่ให้อายุทุกคนเท่าเดิม (ผู้ใหญ่ไม่กระโดด · เด็กโตเร็วขึ้นจากอายุเดิม)
 *  ผู้ใหญ่ที่อายุต่ำกว่าเกณฑ์ผู้ใหญ่ใหม่ (เดิมเริ่ม 14) ตั้งเป็นอายุเกณฑ์ เพื่อไม่ย้อนกลับเป็นเด็ก */
function migrateAges(w) {
  if (w.ageV === AGE_VERSION) return;
  const adultAt = LIFE_STAGES.adult.ageRange[0];
  for (const p of w.people) {
    const old = (w.tick - p.born) / ticksPerYearOf(w);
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
  if (isPathB(w)) restorePathB(w, src);
  if (isTown(w) && w.town.suburb === undefined) w.town.suburb = planSuburb(w);   // เซฟก่อนมีชานเมือง
  migrateAges(w);
  migrateCamp(w);
  migrateL4(w);
  return w;
}

/** โลก Path B : คืน typed array ของโหมดนี้ และ ruleset ติดทุก site */
function restorePathB(w, src) {
  for (const [k, Type] of Object.entries(TYPED_B)) w[k] = src[k] ? Type.from(src[k]) : initForage(w.map);
  w.pendingMigrants ??= null;
  w.pioneer ??= makePioneer(w);   // เซฟก่อนมีตัวฉัน : ผู้ใหญ่คนแรกที่ยังมีชีวิต
  for (const s of w.sites) s.ruleset = PATH_B.id;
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
