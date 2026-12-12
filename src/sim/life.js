// life.js — ชีวิตของชาวบ้าน : จัดบ้าน (เตียงและครอบครัว) · โต แก่ เกิด ตาย ย้ายเข้า · ผู้สูงอายุสอนเด็ก (ใบ E2 · DESIGN 9 "ชีวิต")
// ไม่รู้จัก DOM · สุ่มผ่าน rand(w) · ค่าสมดุลอยู่ที่ LIFE LIFE_STAGES ใน gameDb.js
import { BUILDINGS, GAME_META, LIFE, LIFE_STAGES, NEEDS, SEASONS } from './gameDb.js';
import { findRoute, hasSite, hexDist, isWalkable } from './map.js';
import { ageOf, clockOf, lifeStageOf, makePerson, rand, randInt } from './state.js';
import { consumeAt, consumeStored, isDone, staffNeeds, storedOf } from './sites.js';
import { DEATH_CAUSE, die, gatherSite } from './hazards.js';

const FOOD = 'food', POSE_SIT = 'sit', POSE_WALK = 'walk', TRIBE_FRIENDLY = 'friendly', TOWNHALL = 'townhall';
const siteById = (w, id) => w.sites.find((s) => s.id === id) || null;

// ====================== บ้านและผ้าห่ม ======================
/** บ้านที่ใช้ได้ : เสร็จแล้ว ไม่ถูกยกเลิก มีเตียง */
export const bedSites = (w) => w.sites.filter((s) => isDone(s) && !s.cancelled && BUILDINGS[s.type].beds);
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

// ---------- ที่ทำงานและระยะ ----------
const tileAt = (w, idx) => w.map.tiles[idx];
const live = (s) => !!s && isDone(s) && !s.cancelled;

/** ที่ทำงานของคน (idx ช่อง) : ผู้ใหญ่ที่อาชีพมีอาคารประจำ = p.work (อาชีพป่าและน้ำ) ถ้ายังเป็นอาคารของอาชีพนี้ ไม่งั้นอาคารของอาชีพนี้ที่ใกล้จุดรวมที่สุด (เสมอกัน id ต่ำ) · นอกนั้น (เด็ก ผู้สูงอายุ ช่าง คนเก็บของป่า คนขนส่ง ว่างงาน) = จุดรวม */
function anchorOf(w, p, spot) {
  if (lifeStageOf(w, p) !== STAGE.adult || !p.role) return spot;
  const own = p.work == null ? null : siteById(w, p.work);
  if (live(own) && BUILDINGS[own.type].role === p.role) return own.tile;
  let best = null, bestD = Infinity;
  for (const s of w.sites) {
    const d = live(s) && BUILDINGS[s.type].role === p.role ? hexDist(tileAt(w, s.tile), tileAt(w, spot)) : Infinity;
    if (d < bestD) { best = s; bestD = d; }
  }
  return best ? best.tile : spot;
}

/** ที่ทำงานของทุกคนเช้านี้ : Map id → idx ช่อง */
const anchorsOf = (w) => { const spot = gatherSite(w).tile; return new Map(w.people.map((p) => [p.id, anchorOf(w, p, spot)])); };
/** ระยะเดินจริง (ก้าว) จากช่องบ้านถึงช่องที่ทำงาน : เส้นทางจริง (อ้อมผาและแม่น้ำ · แคชรายเช้าใน findRoute) · ไปไม่ถึง = NO_ROUTE */
const NO_ROUTE = 1e6;
const walkDist = (w, from, to) => { const r = findRoute(w, from, to, null); return r ? r.length - 1 : NO_ROUTE; };
/** ระยะเดินเฉลี่ย (ก้าว) จากบ้านถึงที่ทำงานของสมาชิก : homeOf(p) = idx ช่องบ้านของคนนั้น */
const meanDist = (w, family, anchors, homeOf) => family.reduce((n, p) => n + walkDist(w, homeOf(p), anchors.get(p.id)), 0) / family.length;

/** บ้านที่รับทั้งครอบครัวได้ (เตียงว่าง + เตียงที่สมาชิกถืออยู่แล้วที่บ้านนั้น) · เลือกบ้านที่ใกล้ที่ทำงานของครอบครัวที่สุด แล้วมีสมาชิกอยู่มากสุด แล้วพอดีตัวที่สุด แล้ว id · { site, dist } | null */
function fitFor(w, family, free, anchors) {
  let best = null;
  for (const s of bedSites(w)) {
    const mine = family.filter((p) => p.home === s.id).length, slack = free.get(s.id) + mine - family.length;
    if (slack < 0) continue;
    const dist = meanDist(w, family, anchors, () => s.tile);
    if (!best || dist < best.dist || (dist === best.dist && (mine > best.mine || (mine === best.mine && slack < best.slack)))) best = { site: s, dist, mine, slack };
  }
  return best;
}

function moveFamily(w, free, family, site) {
  for (const p of family) if (p.home !== null && p.home !== site.id && free.has(p.home)) free.set(p.home, free.get(p.home) + 1);
  for (const p of family) {
    if (p.home !== site.id) { free.set(site.id, free.get(site.id) - 1); p.homeSince = w.tick; }
    p.home = site.id;
  }
}

/** ครอบครัวอยู่บ้านปัจจุบันมาครบ LIFE.homes.stayDays วันแล้ว (ไม่เคยย้าย = ครบ) */
const settled = (w, family) => family.every((p) => p.homeSince === undefined || w.tick - p.homeSince >= LIFE.homes.stayDays * GAME_META.ticksPerDay);

/** ครอบครัวที่ทุกคนมีเตียงแล้ว ย้ายทั้งครอบครัวเข้าบ้านที่มีเตียงว่างพอ เมื่อระยะเฉลี่ยถึงที่ทำงานสั้นลงอย่างน้อย LIFE.homes.moveCloser ช่อง (กันย้ายไปมา : ต้องอยู่บ้านเดิมครบ stayDays ก่อน) */
function moveCloser(w, free, anchors) {
  const homeTile = (p) => siteById(w, p.home).tile;
  for (const family of familiesOf(w)) {
    if (family.some((p) => p.home === null) || !settled(w, family)) continue;
    const best = fitFor(w, family, free, anchors);
    if (best && best.dist <= meanDist(w, family, anchors, homeTile) - LIFE.homes.moveCloser) moveFamily(w, free, family, best.site);
  }
}

/** คนที่อยู่แยกจากครอบครัว (ครอบครัวมีคนอื่นแต่ไม่มีใครอยู่บ้านเดียวกัน เช่น ทารกที่บ้านพ่อแม่เตียงเต็ม) ย้ายคนเดียวไปเตียงว่างที่ใกล้ที่ทำงานของตัวเองกว่าอย่างน้อย moveCloser ช่อง (เสมอกัน id ต่ำ) */
function moveStrays(w, free, anchors) {
  const apart = (p) => w.people.some((q) => q.family === p.family && q !== p) && !w.people.some((q) => q.family === p.family && q !== p && q.home === p.home);
  for (const p of w.people) {
    if (p.home === null || !settled(w, [p]) || !apart(p)) continue;
    const at = anchors.get(p.id), dist = (s) => walkDist(w, s.tile, at);
    const best = bedSites(w).filter((s) => s.id !== p.home && free.get(s.id) > 0).reduce((a, b) => (!a || dist(b) < dist(a) ? b : a), null);
    if (best && dist(best) <= dist(siteById(w, p.home)) - LIFE.homes.moveCloser) moveFamily(w, free, [p], best);
  }
}

/** เตียงที่เหลือหลังจัดครอบครัวแล้ว : คนที่ยังไม่มีเตียง (ผู้สูงอายุ เด็ก ผู้ใหญ่ ตามลำดับ) ได้เตียงว่างที่ใกล้ที่ทำงานของตัวเองที่สุด คนละเตียง */
function fillLeftoverBeds(w, free, anchors) {
  const rank = { elder: 0, child: 1, adult: 2 };
  const left = w.people.filter((p) => p.home === null).sort((a, b) => rank[lifeStageOf(w, a)] - rank[lifeStageOf(w, b)] || a.id - b.id);
  for (const p of left) {
    const at = anchors.get(p.id), open = bedSites(w).filter((s) => free.get(s.id) > 0);
    if (!open.length) return;
    const site = open.reduce((a, b) => (walkDist(w, b.tile, at) < walkDist(w, a.tile, at) ? b : a));
    p.home = site.id;
    free.set(site.id, free.get(site.id) - 1);
  }
}

/** จัดบ้าน (ทุกเช้าก่อนแบ่งอาชีพ และเมื่อที่พักเพิ่งเสร็จ) : เตียงอาคารที่หายไปคืนเจ้าของ · ครอบครัวที่มีสมาชิกไร้เตียงย้ายเข้าบ้านที่ใกล้ที่ทำงานที่สุดที่รับได้ทั้งครอบครัว
 *  · ครอบครัวที่มีบ้านแล้วย้ายเข้าบ้านที่ใกล้กว่าเมื่อเตียงว่างพอ (moveCloser) · คนที่อยู่แยกจากครอบครัวย้ายเข้าเตียงที่ใกล้กว่า (moveStrays) · เตียงที่ยังว่างให้คนไร้เตียงตามลำดับ · ไม่สุ่ม (ทวนซ้ำได้) */
export function assignHomes(w) {
  const valid = new Set(bedSites(w).map((s) => s.id));
  for (const p of w.people) if (p.home !== null && !valid.has(p.home)) p.home = null;
  const free = freeBeds(w);
  if (![...free.values()].some((n) => n > 0)) return;
  const anchors = anchorsOf(w);
  for (const family of familiesOf(w)) {
    if (family.every((p) => p.home !== null)) continue;
    const best = fitFor(w, family, free, anchors);
    if (best) moveFamily(w, free, family, best.site);
  }
  moveCloser(w, free, anchors);
  moveStrays(w, free, anchors);
  fillLeftoverBeds(w, free, anchors);
}


// ====================== ชีวิต : โต แก่ เกิด ย้ายเข้า (ใบ E2 · DESIGN 9 "ชีวิต") ======================
/** ค่าที่ไม่อยู่ใน gameDb (ตั้งโดย E2 · จูนใน E5) : ลองสุ่มช่องขอบแผนที่กี่ครั้งเมื่อหาช่องที่เดินเข้าหมู่บ้านได้ · ผู้ใหญ่ในกลุ่มคนย้ายเข้า (คู่ ส่วนที่เหลือเป็นเด็ก) · วัยของทารก (ปี) */
const EDGE_TRIES = 6, MIGRANT_ADULTS = 2, NEWBORN_AGE = 0;
const STAGE = Object.freeze({ child: 'child', adult: 'adult', elder: 'elder' });

/** โอกาสต่อฤดูของ gameDb → โอกาสต่อวัน (ผลรวมทั้งฤดูเท่าเดิม) */
export const perDay = (perSeason) => 1 - (1 - perSeason) ** (1 / GAME_META.daysPerSeason);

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

/** บ้านของทารก : บ้านของพ่อแม่ที่มีเตียงว่างก่อน ไม่มี = บ้านอื่นที่เตียงว่างและใกล้บ้านพ่อแม่ที่สุด (เสมอกัน id ต่ำ) · ไม่มีเตียงว่างเลย = null (assignHomes ย้ายครอบครัวไปรวมกันในบ้านที่รับได้ทีหลัง) */
function babyHome(w, parents, free) {
  const own = parents.map((p) => p.home).find((h) => free.get(h) > 0);
  if (own !== undefined) return own;
  const at = siteById(w, parents[0].home).tile, dist = (h) => walkDist(w, siteById(w, h).tile, at);
  return [...free.keys()].filter((h) => free.get(h) > 0).sort((a, b) => dist(a) - dist(b) || a - b)[0] ?? null;
}

/** ทารกวันนี้ : ครอบครัวที่อิ่ม มีเตียง และมีเตียงว่างให้ลูก สุ่มผ่าน rand(w) ตาม birthChance (ต่อฤดู) · เรียงตามเลขครอบครัว (ทวนซ้ำได้) */
export function birthsToday(w, chance = LIFE.birthChance) {
  const yesterday = clockOf(w).dayIndex - 1, free = freeBeds(w);
  for (const family of familiesOf(w)) {
    const parents = eligibleParents(w, family, yesterday), home = parents ? babyHome(w, parents, free) : null;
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
export function pickEdge(w, stream = 'rs') {
  const cand = edgeTiles(w);
  for (let i = 0; i < EDGE_TRIES && cand.length; i++) {
    const t = cand[randInt(w, 0, cand.length - 1, stream)];
    if (findRoute(w, t.idx, w.map.start.idx, {})) return t.idx;
  }
  return null;
}

/** กลุ่มคนย้ายเข้าขนาด size ที่ช่อง at : คู่ผู้ใหญ่ + ที่เหลือเป็นเด็ก · ครอบครัวใหม่ · ยังไม่มีเตียง (assignHomes จัดให้ต่อ) */
export function spawnMigrants(w, size, at) {
  const family = Math.max(0, ...w.people.map((p) => p.family)) + 1;
  for (let i = 0; i < size; i++) {
    const p = makePerson(w, i < MIGRANT_ADULTS ? STAGE.adult : STAGE.child, at);
    p.family = family;
    w.people.push(p);
  }
  w.history.push({ tick: w.tick, type: 'migrate', size, family, tile: at });
}

// ---------- ความน่าอยู่ ----------
/** ที่ว่างคนประจำอาคารที่ยังขาดคน : ผลรวม slots ที่อาคารต้องการ (staffNeeds) − คนที่ถืออาชีพนั้นอยู่ ต่ออาชีพ (ไม่ติดลบ) */
function openJobsOf(w) {
  return staffNeeds(w).reduce((n, [role, first, extra]) => n + Math.max(0, first + extra - w.people.filter((p) => p.role === role).length), 0);
}

/** ความน่าอยู่ของหมู่บ้าน (คนเร่ร่อนตัดสินใจย้ายเข้า) : { chance, factors: [{ key, value, add }], blocked: 'beds' | 'food' | null, freeBeds, foodDays }
 *  chance = โอกาสต่อฤดู (LIFE.migration.chance + ผลรวม add ไม่เกิน max) · blocked = เงื่อนไขที่ยังไม่ผ่าน (มี = ไม่มีใครย้ายเข้าแม้ chance สูง) */
export function appealOf(w) {
  const m = LIFE.migration, A = m.appeal, foodDays = foodDaysOf(w), jobs = openJobsOf(w), free = totalFree(freeBeds(w));
  const friendly = w.tribe.relation === TRIBE_FRIENDLY, hall = w.sites.some((s) => s.type === TOWNHALL && live(s)), passed = Math.max(0, w.stage - 1);
  const factors = [
    { key: 'base', value: null, add: m.chance },
    { key: 'food', value: foodDays, add: Math.min(A.foodCap, Math.max(0, foodDays - m.minFoodDays) * A.foodPerDay) },
    { key: 'jobs', value: jobs, add: Math.min(A.jobsCap, jobs * A.perOpenJob) },
    { key: 'tribe', value: friendly, add: friendly ? A.friendlyTribe : 0 },
    { key: 'townhall', value: hall, add: hall ? A.townhall : 0 },
    { key: 'stage', value: passed, add: passed * A.perStage },
  ];
  const chance = Math.min(m.max, factors.reduce((n, f) => n + f.add, 0));
  const blocked = m.needFreeBeds && free < m.group[0] ? 'beds' : foodDays < m.minFoodDays ? 'food' : null;
  return { chance, factors, blocked, freeBeds: free, foodDays };
}

/** คนย้ายเข้าวันนี้ : มีเตียงว่างพอกลุ่มเล็กสุดและอาหารพอ minFoodDays วัน แล้วสุ่มตามโอกาสต่อฤดู (ไม่ระบุ = ความน่าอยู่ appealOf) · เกิดที่ขอบแผนที่แล้วเดินเข้ามาเอง */
export function migrationToday(w, chance = null) {
  const m = LIFE.migration, free = totalFree(freeBeds(w));
  if ((m.needFreeBeds && free < m.group[0]) || foodDaysOf(w) < m.minFoodDays || rand(w) >= perDay(chance ?? appealOf(w).chance)) return;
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

