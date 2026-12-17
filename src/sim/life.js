// life.js — ชีวิตของชาวบ้าน : จัดบ้าน (เตียงและครอบครัว) · โต แก่ เกิด ตาย ย้ายเข้า · ผู้สูงอายุสอนเด็ก (ใบ E2 · DESIGN 9 "ชีวิต")
// ไม่รู้จัก DOM · สุ่มผ่าน rand(w) · ค่าสมดุลอยู่ที่ LIFE LIFE_STAGES ใน gameDb.js
import { BIOME_TILES, BUILDINGS, CAMP, DAILY_PHASES, GAME_META, HOMES, HUB, LIFE, LIFE_STAGES, MOVE, PATH_B, PROTO, TOWN } from './gameDb.js';
import { edgeIndex, findRoute, hasSite, hexDist, isWalkable, neighbor, reachFromStart, stepCost } from './map.js';
import { WAKE_MINUTE, ageOf, bldgDef, cleanPioneerName, clockOf, daysPerSeasonOf, forageCap, hasItem, isPathB, isProto, isTown, lifeStageOf, makePerson, mealMultOf, onTrip, makeSite, rand, randInt, siteDef } from './state.js';
import { bump, campInfo, canPlace, consumeAt, consumeStored, isDone, isFireSite, ledgerAdd, occupiedTiles, placeSite, retireIfEmpty, siteBeds, staffNeeds, startUpgrade, storedOf, supplyAt } from './sites.js';
import { DEATH_CAUSE, die, gatherSite, inTribeLand } from './hazards.js';
import { looseWood } from './wildlife.js';
import { boostFields, plantOrchard, wakeGrove } from './fields.js';

const FOOD = 'food', POSE_SIT = 'sit', POSE_WALK = 'walk', TRIBE_FRIENDLY = 'friendly', TOWNHALL = 'townhall';
const siteById = (w, id) => w.sites.find((s) => s.id === id) || null;

// ====================== บ้านของครอบครัว (HOUSING ข้อ 4 · K1) ======================
/** บ้านที่ใช้ได้ : มีเตียง (siteBeds · บ้านที่กำลังยกระดับยังนอนได้เท่าระดับเดิม) */
export const bedSites = (w) => w.sites.filter((s) => siteBeds(s) > 0);
const residentsOf = (w, site) => w.people.filter((p) => p.home === site.id);

/** เตียงว่างของทุกบ้าน : Map siteId → จำนวน (บ้านที่นอนเบียดเกินเตียง = ติดลบ) */
function freeBeds(w) {
  const free = new Map();
  for (const s of bedSites(w)) free.set(s.id, siteBeds(s) - residentsOf(w, s).length);
  return free;
}

const familiesOf = (w) => {
  const by = new Map();
  for (const p of w.people) by.set(p.family, [...(by.get(p.family) || []), p]);
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([, members]) => members);
};
const famId = (family) => family[0].family;

/** เจ้าของบ้าน (site.family) · ครอบครัวละหลังเดียว : บ้านที่มีคนอยู่ = ครอบครัวที่อยู่มากสุดที่ยังไม่มีบ้าน (คงเจ้าของเดิมถ้ายังอยู่ · เรียงบ้านที่ครอบครัวอยู่หนาแน่นก่อน)
 *  บ้านว่าง = คงเจ้าของเดิมถ้าครอบครัวนั้นยังมีคนและยังไม่มีบ้านอื่น (บ้านที่เพิ่งเสร็จรอเจ้าของย้ายเข้า) · ที่เหลือ = ไม่มีเจ้าของ (null) */
function refreshOwners(w) {
  const alive = new Set(w.people.map((p) => p.family)), owned = new Set(), houses = bedSites(w);
  const counts = new Map(houses.map((s) => {
    const c = new Map();
    for (const p of residentsOf(w, s)) c.set(p.family, (c.get(p.family) || 0) + 1);
    return [s.id, [...c.entries()].sort((x, y) => (y[0] === s.family) - (x[0] === s.family) || y[1] - x[1] || x[0] - y[0])];
  }));
  const top = (s) => counts.get(s.id)[0]?.[1] || 0;
  for (const s of [...houses].sort((a, b) => top(b) - top(a) || a.id - b.id)) {
    const pick = counts.get(s.id).find(([f]) => !owned.has(f))?.[0] ?? (alive.has(s.family) && !owned.has(s.family) ? s.family : null);
    s.family = pick;
    if (pick !== null) owned.add(pick);
  }
}

/** บ้านของครอบครัวนี้ (เจ้าของ = ครอบครัว) : หลังที่มีสมาชิกอยู่มากสุด แล้ว id ต่ำ · ไม่มี = null */
function ownHome(w, family) {
  const f = famId(family), mine = (s) => family.filter((p) => p.home === s.id).length;
  return bedSites(w).filter((s) => s.family === f).sort((a, b) => mine(b) - mine(a) || a.id - b.id)[0] || null;
}

// ---------- ที่ทำงานและระยะ ----------
const tileAt = (w, idx) => w.map.tiles[idx];
const live = (s) => !!s && isDone(s) && !s.cancelled;

/** ที่ทำงานของคน (idx ช่อง) : ผู้ใหญ่ที่อาชีพมีอาคารประจำ = p.work (ที่ทำงานล่าสุด) ถ้ายังเป็นอาคารของอาชีพนี้ ไม่งั้นอาคารของอาชีพนี้ที่มีคนประจำน้อยสุด แล้วใกล้จุดรวมที่สุด (เสมอกัน id ต่ำ) · นอกนั้น (เด็ก ผู้สูงอายุ ช่าง คนเก็บของป่า คนขนส่ง ว่างงาน) = จุดรวม */
function anchorOf(w, p, spot) {
  if (lifeStageOf(w, p) !== STAGE.adult || !p.role) return spot;
  const own = p.work == null ? null : siteById(w, p.work);
  if (live(own) && siteDef(own).role === p.role) return own.tile;
  const crew = (s) => w.people.filter((q) => q !== p && q.role === p.role && q.work === s.id).length, far = (s) => hexDist(tileAt(w, s.tile), tileAt(w, spot));
  const best = w.sites.filter((s) => live(s) && siteDef(s).role === p.role).map((s) => ({ s, n: crew(s), d: far(s) })).sort((a, b) => a.n - b.n || a.d - b.d || a.s.id - b.s.id)[0];
  return best ? best.s.tile : spot;
}

/** ที่ทำงานของทุกคนเช้านี้ : Map id → idx ช่อง */
const anchorsOf = (w) => { const spot = gatherSite(w).tile; return new Map(w.people.map((p) => [p.id, anchorOf(w, p, spot)])); };
/** ระยะเดินจริง (ก้าว) จากช่องบ้านถึงช่องที่ทำงาน : เส้นทางจริง (อ้อมผาและแม่น้ำ · แคชรายเช้าใน findRoute) · ไปไม่ถึง = NO_ROUTE */
const NO_ROUTE = 1e6;
const walkDist = (w, from, to) => { const r = findRoute(w, from, to, null); return r ? r.length - 1 : NO_ROUTE; };
/** ระยะเดินเฉลี่ย (ก้าว) จากบ้านถึงที่ทำงานของสมาชิก : homeOf(p) = idx ช่องบ้านของคนนั้น */
const meanDist = (w, family, anchors, homeOf) => family.reduce((n, p) => n + walkDist(w, homeOf(p), anchors.get(p.id)), 0) / family.length;

/** บ้านว่าง (ไม่มีเจ้าของ) ที่รับทั้งครอบครัวได้ · เลือกบ้านที่ใกล้ที่ทำงานของครอบครัวที่สุด แล้วพอดีตัวที่สุด แล้ว id · { site, dist } | null */
function vacantFit(w, family, anchors) {
  let best = null;
  for (const s of bedSites(w)) {
    const slack = siteBeds(s) - family.length;
    if (s.family != null || slack < 0) continue;
    const dist = meanDist(w, family, anchors, () => s.tile);
    if (!best || dist < best.dist || (dist === best.dist && slack < best.slack)) best = { site: s, dist, slack };
  }
  return best;
}

/** ย้ายทั้งครอบครัวเข้าบ้าน site แล้วเป็นเจ้าของ · คนครอบครัวอื่นที่อาศัยอยู่ออกไปรอจัดใหม่ · บ้านเดิมที่ไม่เหลือสมาชิกกลายเป็นบ้านว่าง */
function moveFamily(w, family, site) {
  for (const p of w.people) if (p.home === site.id && p.family !== famId(family)) p.home = null;
  const left = new Set(family.map((p) => p.home).filter((h) => h !== null && h !== site.id));
  for (const p of family) {
    if (p.home !== site.id) p.homeSince = w.tick;
    p.home = site.id;
  }
  site.family = famId(family);
  for (const id of left) { const old = siteById(w, id); if (old && old.family === site.family) old.family = null; }
}

/** ครอบครัวอยู่บ้านปัจจุบันมาครบ LIFE.homes.stayDays วันแล้ว (ไม่เคยย้าย = ครบ) */
const settled = (w, family) => family.every((p) => p.homeSince === undefined || w.tick - p.homeSince >= LIFE.homes.stayDays * GAME_META.ticksPerDay);

/** ครอบครัวอยู่ครบในบ้านของตัวเองหลังเดียว (ไม่นับว่าเบียดหรือไม่) */
const together = (family, home) => !!home && family.every((p) => p.home === home.id);

/** จัดครอบครัวที่ยังไม่ลงตัว (มีคนไร้เตียง · อยู่แยกกัน · อาศัยบ้านครอบครัวอื่น · บ้านตัวเองเบียดเกินเตียง) :
 *  บ้านตัวเองที่รับได้ทั้งครอบครัว → บ้านว่างที่รับได้และใกล้ที่ทำงาน → บ้านตัวเอง (นอนเบียดรอยกระดับ) → บ้านว่างหลังใหญ่สุด (เบียด) → ไม่มีบ้านว่างเลย = คนไร้เตียงอาศัยเตียงว่างบ้านอื่น (guests) */
function placeFamily(w, family, anchors) {
  const own = ownHome(w, family);
  if (together(family, own) && family.length <= siteBeds(own)) return;
  if (own && siteBeds(own) >= family.length) return moveFamily(w, family, own);
  const fit = vacantFit(w, family, anchors);
  if (fit) return moveFamily(w, family, fit.site);
  if (own) return moveFamily(w, family, own);
  const vacant = bedSites(w).filter((s) => s.family == null).sort((a, b) => siteBeds(b) - siteBeds(a) || a.id - b.id)[0];
  if (vacant) return moveFamily(w, family, vacant);
  guests(w, family.filter((p) => p.home === null), anchors);
}

/** คนไร้เตียงของครอบครัวที่ไม่มีบ้านเลย อาศัยเตียงว่างบ้านอื่นที่ใกล้ที่ทำงานที่สุด (ผู้สูงอายุ เด็ก ผู้ใหญ่ ตามลำดับ) · ย้ายออกเมื่อครอบครัวมีบ้าน */
function guests(w, left, anchors) {
  const rank = { elder: 0, child: 1, adult: 2 }, free = freeBeds(w);
  for (const p of [...left].sort((a, b) => rank[lifeStageOf(w, a)] - rank[lifeStageOf(w, b)] || a.id - b.id)) {
    const at = anchors.get(p.id), open = bedSites(w).filter((s) => free.get(s.id) > 0);
    if (!open.length) return;
    const site = open.reduce((a, b) => (walkDist(w, b.tile, at) < walkDist(w, a.tile, at) ? b : a));
    p.home = site.id;
    free.set(site.id, free.get(site.id) - 1);
  }
}

/** ครอบครัวที่อยู่บ้านตัวเองครบแล้ว ย้ายเข้าบ้านว่างที่ใกล้ที่ทำงานกว่าอย่างน้อย LIFE.homes.moveCloser ช่อง (ต้องอยู่บ้านเดิมครบ stayDays ก่อน · บ้านเดิมกลายเป็นบ้านว่าง) */
function moveCloser(w, anchors) {
  const homeTile = (p) => siteById(w, p.home).tile;
  for (const family of familiesOf(w)) {
    if (!together(family, ownHome(w, family)) || !settled(w, family)) continue;
    const best = vacantFit(w, family, anchors);
    if (best && best.dist <= meanDist(w, family, anchors, homeTile) - LIFE.homes.moveCloser) moveFamily(w, family, best.site);
  }
}

/** จัดบ้าน (ทุกเช้าก่อนแบ่งอาชีพ และเมื่อที่พักเพิ่งเสร็จ) : บ้าน 1 หลัง = 1 ครอบครัว · เตียงที่หายไปคืนเจ้าของ · ตั้งเจ้าของบ้าน · จัดครอบครัวที่ยังไม่ลงตัว · ย้ายเข้าบ้านใกล้ที่ทำงานกว่า · ไม่สุ่ม (ทวนซ้ำได้) */
export function assignHomes(w) {
  finishMoves(w);
  const valid = new Set(bedSites(w).map((s) => s.id));
  for (const p of w.people) if (p.home !== null && !valid.has(p.home)) p.home = null;
  refreshOwners(w);
  if (!valid.size) return;
  const anchors = anchorsOf(w);
  for (let pass = 0; pass < 2; pass++) for (const family of familiesOf(w)) placeFamily(w, family, anchors);   // รอบสอง : คนที่ถูกย้ายออกจากบ้านที่ครอบครัวอื่นเข้าอยู่
  moveCloser(w, anchors);
}

// ====================== ชาวบ้านสร้างและยกระดับบ้านเอง (HOUSING ข้อ 5 · K3 K5) ======================
const CLAY_TILES = new Set(BUILDINGS.clay_pit.biomes.flatMap((b) => BIOME_TILES[b] || []));
const GUARD_TYPES = ['watchtower', 'outpost'];
const unlockedHomes = (w) => HOMES.ladder.filter((t) => bldgDef(w, t).stage <= w.stage);

/** ระดับถัดไปของบ้านที่เสร็จแล้ว (ปลดล็อกแล้ว) · ไม่มี / กำลังสร้างอยู่ = null */
export function nextHomeType(w, site) {
  const i = HOMES.ladder.indexOf(site.type), to = i >= 0 ? HOMES.ladder[i + 1] : undefined;
  return isDone(site) && !site.cancelled && to && bldgDef(w, to).stage <= w.stage ? to : null;
}

/** ชนิดบ้านหลังใหม่ของครอบครัว n คน : หลังเล็กสุดที่พอ · ไม่มีหลังที่พอ = หลังใหญ่สุดที่ปลดล็อก */
const typeFor = (w, n) => { const ok = unlockedHomes(w); return ok.find((t) => bldgDef(w, t).beds >= n) || ok[ok.length - 1] || null; };
/** บ้านที่ชาวบ้านกำลังสร้างหรือยกระดับ */
export const homeWorks = (w) => w.sites.filter((s) => s.selfBuilt && !s.cancelled && !isDone(s));
/** ยังขยายหมู่บ้านได้ไหม : ไม่ได้หยุดขยาย (K6) และงานบ้านพร้อมกันยังไม่เต็มเพดาน */
export const canExpand = (w) => HOMES.selfBuild && !w.expandStop && homeWorks(w).length < HOMES.maxSelfBuild;

/** ช่องนี้มีทางสึก (ขอบใดขอบหนึ่งของช่องมีค่าสึก) */
function worn(w, t) {
  for (let e = 0; e < 6; e++) { const edge = edgeIndex(w.map, t.idx, e); if (edge >= 0 && w.wear[edge] > 0) return true; }
  return false;
}

/** ช่องที่ชาวบ้านไม่สร้างบ้าน : นอกรัศมีปลอดภัยของแคมป์/หอยาม · บนสายแร่หรือที่ดินเหนียว · ใกล้ค่ายคนป่า */
function homeAllowed(w, t, ctx) {
  if (!ctx.centers.some((c) => hexDist(c, t) <= HOMES.searchRadius) || ctx.veins.has(t.idx) || (!isPathB(w) && CLAY_TILES.has(t.type)) || (w.homeBan || []).includes(t.idx)) return false;
  return w.tribe.camp === null || hexDist(tileAt(w, w.tribe.camp), t) >= HOMES.tribeGap;
}

/** คะแนนช่อง (มาก = ดี) : ใกล้ที่ทำงานของสมาชิก · ห่างแคมป์หรือบ้านอื่นในช่วง spacing · ลบเมื่อเป็นทางสึกหรือติดทางเข้าที่ทำงาน */
function homeScore(w, t, ctx) {
  const S = HOMES.score, [lo, hi] = HOMES.spacing;
  const work = ctx.aims.reduce((n, a) => n + hexDist(a, t), 0) / ctx.aims.length;
  const d = Math.min(...ctx.homes.map((h) => hexDist(h, t)));
  const spacing = d >= lo && d <= hi ? S.spacing : -S.far * Math.max(0, d - hi);
  return spacing - S.workDist * work - (worn(w, t) ? S.worn : 0) - (ctx.works.some((x) => hexDist(x, t) <= 1) ? S.workDoor : 0);
}

/** ช่องที่ดีที่สุดสำหรับบ้านชนิด type ของครอบครัวนี้ (เสมอกัน idx ต่ำ · ไม่สุ่ม) · ไม่มี = null */
function homeTile(w, type, family, anchors) {
  const at = (s) => tileAt(w, s.tile), camp = gatherSite(w), occ = occupiedTiles(w), live2 = w.sites.filter((s) => !s.cancelled);
  const ctx = {
    centers: [camp, ...live2.filter((s) => isDone(s) && GUARD_TYPES.includes(s.type))].map(at),
    homes: [camp, ...live2.filter((s) => siteDef(s).beds)].map(at),
    works: live2.filter((s) => siteDef(s).role && !siteDef(s).beds).map(at),
    aims: family.map((p) => tileAt(w, anchors.get(p.id))), veins: new Set(isPathB(w) ? [] : (w.ore || []).map((v) => v.tile)),
  };
  let best = null;
  for (const t of w.map.tiles) {
    if (!homeAllowed(w, t, ctx) || !canPlace(w, type, t.idx, occ, true).ok) continue;
    const score = homeScore(w, t, ctx);
    if (!best || score > best.score) best = { idx: t.idx, score };
  }
  return best ? best.idx : null;
}

/** ครอบครัวที่ไม่มีบ้านของตัวเอง จองที่และวางบ้านหลังใหม่ (site.selfBuilt · site.family) · คืน true เมื่อวางได้ */
function buildHome(w, family, anchors) {
  const type = typeFor(w, family.length), tile = type ? homeTile(w, type, family, anchors) : null;
  const r = tile === null ? null : placeSite(w, type, tile, true);
  if (!r || !r.ok) return false;
  const s = siteById(w, r.siteId);
  s.selfBuilt = true;
  s.family = famId(family);
  w.history.push({ tick: w.tick, type: 'home_plan', family: s.family, site: s.id, building: type, tile });
  return true;
}

/** บ้านของครอบครัวที่สมาชิกเกินเตียง ยกระดับที่ช่องเดิม (K5) · คืน true เมื่อเริ่ม */
function growHome(w, family, own) {
  const to = family.length > siteBeds(own) ? nextHomeType(w, own) : null;
  if (!to) return false;
  startUpgrade(w, own, to);
  own.selfBuilt = true;
  w.history.push({ tick: w.tick, type: 'home_grow', family: famId(family), site: own.id, building: to });
  return true;
}

/** งานประจำเช้า : ครอบครัวที่ไม่มีบ้านจองที่สร้างบ้าน · บ้านที่เบียดเกินเตียงยกระดับ · ทีละหลังต่อครอบครัว
 *  ครอบครัวที่ไม่มีเตียงเลยลงมือได้ทันที · ที่เหลือติดเพดาน HOMES.maxSelfBuild และนโยบายหยุดขยาย (w.expandStop) */
export function planHomes(w) {
  if (!HOMES.selfBuild || isProto(w) || isTown(w)) return;   // ต้นแบบ 5 วัน : ที่นอนมาจากการซ่อมซากเท่านั้น
  const anchors = anchorsOf(w);
  for (const family of familiesOf(w)) {
    const f = famId(family), homeless = family.every((p) => p.home === null);
    if (w.sites.some((s) => s.family === f && !s.cancelled && !isDone(s)) || (!homeless && !canExpand(w))) continue;
    const own = ownHome(w, family);
    if (own) growHome(w, family, own);
    else buildHome(w, family, anchors);
  }
}

// ====================== คำสั่งผู้เล่นเรื่องบ้าน (K6) ======================
const HOME_REASON = Object.freeze({ noHome: 'no_home', noFamily: 'no_family', busy: 'busy' });
const homeSite = (w, id) => { const s = siteById(w, id); return s && !s.cancelled && siteDef(s).beds ? s : null; };

/** หยุด / กลับมาขยายหมู่บ้าน : หยุด = ไม่จองที่ใหม่และไม่ยกระดับ (บ้านที่สร้างอยู่สร้างต่อ · ครอบครัวไม่มีเตียงยังสร้างได้) */
export function setExpand(w, on) {
  w.expandStop = !on;
  return { ok: true };
}

/** รื้อบ้าน : คนในบ้านไม่มีเตียง (assignHomes จัดใหม่ · ครอบครัวจองที่ใหม่ไม่ซ้ำช่องเดิม) · ของในบ้านถูกขนกลับคลัง · บ้านกำลังสร้าง = ยกเลิกทั้งหลัง */
export function demolishHome(w, siteId) {
  const s = homeSite(w, siteId);
  if (!s) return { ok: false, reason: HOME_REASON.noHome };
  for (const p of w.people) if (p.home === s.id) p.home = null;
  for (const o of w.sites) if (o.moveFrom === s.id) delete o.moveFrom;
  Object.assign(s, { cancelled: true, workers: [], family: null });
  delete s.upgradeFrom;
  w.homeBan = [...(w.homeBan || []), s.tile].slice(-HOMES.banKeep);
  w.history.push({ tick: w.tick, type: 'home_demolish', site: s.id, building: s.type });
  retireIfEmpty(w, s);
  w.homesDirty = true;
  w.rolesDirty = true;
  return { ok: true, siteId };
}

/** ย้ายบ้าน : ครอบครัวเจ้าของสร้างบ้านชนิดเดิมที่ช่องที่ผู้เล่นเลือก (site.moveFrom) · เสร็จแล้วย้ายเข้าและรื้อหลังเดิม (finishMoves) */
export function moveHome(w, siteId, tile) {
  const s = homeSite(w, siteId);
  if (!s || !isDone(s)) return { ok: false, reason: HOME_REASON.noHome };
  if (s.family == null) return { ok: false, reason: HOME_REASON.noFamily };
  if (w.sites.some((o) => o.family === s.family && !o.cancelled && !isDone(o))) return { ok: false, reason: HOME_REASON.busy };
  const r = placeSite(w, s.type, tile, true);
  if (!r.ok) return r;
  Object.assign(siteById(w, r.siteId), { selfBuilt: true, family: s.family, moveFrom: s.id });
  w.rolesDirty = true;
  return r;
}

/** บ้านหลังใหม่ของการย้ายเสร็จแล้ว : ครอบครัวย้ายเข้า แล้วรื้อหลังเดิม */
function finishMoves(w) {
  for (const s of w.sites.filter((o) => o.moveFrom != null && isDone(o) && !o.cancelled)) {
    const old = siteById(w, s.moveFrom), family = w.people.filter((p) => p.family === s.family);
    delete s.moveFrom;
    if (family.length) moveFamily(w, family, s);
    if (old && !old.cancelled) demolishHome(w, old.id);
  }
}


// ====================== ชีวิต : โต แก่ เกิด ย้ายเข้า (ใบ E2 · DESIGN 9 "ชีวิต") ======================
/** ค่าที่ไม่อยู่ใน gameDb (ตั้งโดย E2 · จูนใน E5) : ลองสุ่มช่องขอบแผนที่กี่ครั้งเมื่อหาช่องที่เดินเข้าหมู่บ้านได้ · ผู้ใหญ่ในกลุ่มคนย้ายเข้า (คู่ชายหญิง ส่วนที่เหลือเป็นเด็ก) · วัยของทารก (ปี) */
const EDGE_TRIES = 6, MIGRANT_PAIR = ['m', 'f'], NEWBORN_AGE = 0;
const STAGE = Object.freeze({ child: 'child', adult: 'adult', elder: 'elder' });

/** โอกาสต่อฤดูของ gameDb → โอกาสต่อวัน (ผลรวมทั้งฤดูเท่าเดิม · จำนวนวันต่อฤดูตาม ruleset ของ w) */
export const perDay = (perSeason, w = null) => 1 - (1 - perSeason) ** (1 / daysPerSeasonOf(w));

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
  if (p.lifeStage === STAGE.child) return rand(w) < perDay(LIFE.childDeathChance, w) ? DEATH_CAUSE.illness : null;
  if (p.lifeStage !== STAGE.elder) return null;
  const range = LIFE_STAGES.elder.ageRange, age = ageOf(w, p);
  if (age >= range[1]) return DEATH_CAUSE.age;
  return rand(w) < perDay(LIFE.elderDeathBase + LIFE.elderDeathPerYear * (age - range[0]), w) ? DEATH_CAUSE.age : null;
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

/** บ้านของทารก = บ้านของพ่อแม่เสมอ (HOUSING ข้อ 4) : มีเตียงว่าง หรือเตียงพอดีแต่ยกระดับได้ (ทารกนอนเบียด แล้วบ้านยกระดับเอง) · พ่อแม่อยู่คนละบ้าน / เบียดอยู่แล้ว / ยกระดับไม่ได้ = null */
function babyHome(w, parents, free) {
  const home = siteById(w, parents[0].home);
  if (!home || parents.some((p) => p.home !== home.id) || home.family !== parents[0].family) return null;
  return free.get(home.id) > 0 || (free.get(home.id) === 0 && nextHomeType(w, home)) ? home.id : null;
}

/** ทารกวันนี้ : ครอบครัวที่อิ่ม มีเตียง และมีเตียงว่างให้ลูก สุ่มผ่าน rand(w) ตาม birthChance (ต่อฤดู) · เรียงตามเลขครอบครัว (ทวนซ้ำได้) */
export function birthsToday(w, chance = LIFE.birthChance) {
  const yesterday = clockOf(w).dayIndex - 1, free = freeBeds(w);
  for (const family of familiesOf(w)) {
    const parents = eligibleParents(w, family, yesterday), home = parents ? babyHome(w, parents, free) : null;
    if (home === null || rand(w) >= perDay(chance, w)) continue;
    bear(w, family, home);
    free.set(home, free.get(home) - 1);
  }
}

// ---------- คนย้ายเข้า ----------
const totalFree = (free) => [...free.values()].reduce((n, v) => n + Math.max(0, v), 0);
const foodPerDayOf = (w) => w.people.reduce((n, p) => n + LIFE_STAGES[lifeStageOf(w, p)].mealsPerDay, 0) * mealMultOf(w);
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

/** กลุ่มคนย้ายเข้าขนาด size ที่ช่อง at : คู่ผู้ใหญ่ชายหญิง + ที่เหลือเป็นเด็ก · ครอบครัวใหม่ · ยังไม่มีเตียงและอาชีพ : ขอจัดบ้านและแบ่งอาชีพใหม่ใน tick ถัดไป (มากลางวัน เช่นผูกมิตรคนป่า ไม่ต้องรอเช้า) */
export function spawnMigrants(w, size, at) {
  const family = Math.max(0, ...w.people.map((p) => p.family)) + 1;
  for (let i = 0; i < size; i++) {
    const p = makePerson(w, i < MIGRANT_PAIR.length ? STAGE.adult : STAGE.child, at, undefined, MIGRANT_PAIR[i] ?? null);
    p.family = family;
    w.people.push(p);
  }
  w.homesDirty = true;
  w.rolesDirty = true;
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
  const friendly = w.tribe.relation === TRIBE_FRIENDLY, hall = campInfo(w).level >= HUB.levels.length || w.sites.some((s) => s.type === TOWNHALL && live(s)), passed = Math.max(0, w.stage - 1);
  const factors = [
    { key: 'base', value: null, add: m.chance },
    { key: 'food', value: foodDays, add: Math.min(A.foodCap, Math.max(0, foodDays - m.minFoodDays) * A.foodPerDay) },
    { key: 'jobs', value: jobs, add: Math.min(A.jobsCap, jobs * A.perOpenJob) },
    { key: 'tribe', value: friendly, add: friendly ? A.friendlyTribe : 0 },
    { key: 'townhall', value: hall, add: hall ? A.townhall : 0 },
    { key: 'stage', value: passed, add: passed * A.perStage },
  ];
  const chance = Math.min(m.max, factors.reduce((n, f) => n + f.add, 0));
  const blocked = m.needFreeBeds && free < m.group[0] && !canExpand(w) ? 'beds' : foodDays < m.minFoodDays ? 'food' : null;
  return { chance, factors, blocked, freeBeds: free, foodDays };
}

/** คนย้ายเข้าวันนี้ : มีเตียงว่างพอกลุ่มเล็กสุดและอาหารพอ minFoodDays วัน แล้วสุ่มตามโอกาสต่อฤดู (ไม่ระบุ = ความน่าอยู่ appealOf) · เกิดที่ขอบแผนที่แล้วเดินเข้ามาเอง */
export function migrationToday(w, chance = null) {
  if (isPathB(w)) return offerMigrants(w, chance ?? PATH_B.migrants.chance);
  const m = LIFE.migration, free = canExpand(w) ? Infinity : totalFree(freeBeds(w));   // ยังสร้างบ้านเพิ่มได้ = ผู้มาใหม่สร้างบ้านเอง (HOUSING ข้อ 4)
  if ((m.needFreeBeds && free < m.group[0]) || foodDaysOf(w) < m.minFoodDays || rand(w) >= perDay(chance ?? appealOf(w).chance, w)) return undefined;
  const size = Math.min(randInt(w, m.group[0], m.group[1]), m.needFreeBeds ? free : Infinity), at = pickEdge(w);
  if (at !== null) spawnMigrants(w, size, at);
  return undefined;
}

// ---------- คนเร่ร่อนขอเข้าร่วม (PATH_B · ผู้เล่นกดรับหรือปฏิเสธ) ----------
/** Path B เช้านี้ : กลุ่มที่รออยู่ครบ waitDays วัน = จากไป · ไม่มีใครรออยู่และพ้นวัน minDay = ทอยตามโอกาสต่อฤดู แล้วคนเร่ร่อน 1 คนมารอคำตอบที่ขอบแผนที่ (ยังไม่เข้าหมู่บ้าน) */
function offerMigrants(w, chance) {
  const M = PATH_B.migrants, m = w.pendingMigrants;
  if (m) {
    if (w.tick - m.atTick < M.waitDays * GAME_META.ticksPerDay) return;
    w.pendingMigrants = null;
    w.history.push({ tick: w.tick, type: 'migrant_left' });
    return;
  }
  if (clockOf(w).dayIndex < M.minDay || rand(w) >= perDay(chance, w)) return;
  const role = M.roles[randInt(w, 0, M.roles.length - 1)], at = pickEdge(w);
  if (at === null) return;
  w.pendingMigrants = {
    id: w.nextId++, atTick: w.tick, tile: at,
    people: [{ stage: STAGE.adult, role, skill: M.skill, sex: rand(w) < 0.5 ? 'f' : 'm', age: M.age }],
  };
}

/** คำสั่ง migrants { accept } : รับ = ครอบครัวใหม่เดินเข้ามาจากช่องที่รออยู่ พร้อมฝีมือของอาชีพที่ถนัด · ปฏิเสธ = จากไป · ไม่มีใครรออยู่ = ไม่สำเร็จ */
export function answerMigrants(w, accept) {
  const m = w.pendingMigrants;
  if (!m) return { ok: false, reason: 'no_migrants' };
  const size = m.people.length, role = m.people[0].role;
  w.pendingMigrants = null;
  if (!accept) {
    w.history.push({ tick: w.tick, type: 'migrant_reject', size, role });
    return { ok: true };
  }
  const family = Math.max(0, ...w.people.map((p) => p.family)) + 1;
  for (const one of m.people) {
    const p = makePerson(w, one.stage, m.tile, one.age, one.sex);
    p.family = family;
    p.skill[one.role] = one.skill;
    w.people.push(p);
  }
  w.homesDirty = true;
  w.rolesDirty = true;
  w.history.push({ tick: w.tick, type: 'migrate', size, role, family, tile: m.tile });
  return { ok: true };
}

/** พยากรณ์ก่อนตอบคนเร่ร่อน : อาหารพอกี่วันตอนนี้ · ถ้ารับ · เตียงว่างตอนนี้ */
export function migrantForecast(w) {
  const now = foodPerDayOf(w), more = now + w.pendingMigrants.people.reduce((n, p) => n + LIFE_STAGES[p.stage].mealsPerDay, 0), food = storedOf(w, FOOD);
  return { foodDaysNow: now ? food / now : 0, foodDaysIfAccepted: more ? food / more : 0, bedsFreeNow: totalFree(freeBeds(w)) };
}

// ---------- อาหารป่างอกคืน (PATH_B.forage) ----------
/** งานเช้า (Path B) : ช่องที่ไม่มีอาคารและไม่ถูกน้ำท่วม อาหารป่า +1 ตามโอกาสของฤดู ไม่เกินเพดานของชนิดช่อง · ฤดูหนาวไม่งอก */
export function dailyForage(w) {
  const chance = isPathB(w) ? PATH_B.forage.regrowChance[clockOf(w).season] : 0;
  if (!(chance > 0)) return;
  const blocked = new Set([...w.sites.map((s) => s.tile), ...w.weather.flooded]);
  for (const t of w.map.tiles) if (w.forage[t.idx] < forageCap(t) && !blocked.has(t.idx) && rand(w) < chance) w.forage[t.idx] += 1;
}

/** งานประจำเช้า (ก่อนจัดบ้านและแบ่งอาชีพ) : เปลี่ยนวัย + ตายตามวัย · (ตั้งแต่เช้าวันที่ 2) จัดบ้านให้ลงตัวก่อน แล้วทารกเกิด คนย้ายเข้า */
export function dailyLife(w) {
  for (const p of [...w.people]) {
    advanceStage(w, p);
    const cause = ageDeathCause(w, p);
    if (cause && !isTown(w)) die(w, p, cause);
  }
  if (w.tick < GAME_META.ticksPerDay) return;
  assignHomes(w);
  if (isProto(w) || isTown(w)) return;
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

// ====================== แคมป์กลางขยายเอง (HUB) ======================
/** งานเช้า : ของในคลังทั้งหมดถึง HUB.upgradeAt ของที่เก็บ · ระดับถัดไปปลดตามด่านแล้ว · ยังไม่มีงานขยายค้าง
 *  → วาง site ขยายที่ช่องแคมป์ (ชาวบ้านสร้างเอง ระหว่างสร้างแคมป์ยังเก็บของ หุงหา เป็นจุดรวมได้ตามปกติ) */
export function planCamp(w) {
  const c = campInfo(w);
  if (HUB.autoUpgrade && !isProto(w) && !isTown(w) && c.fill >= HUB.upgradeAt) startCamp(w, c);
}

/** เหตุที่ขยายแคมป์ไม่ได้ (คำสั่ง camp_up) */
const CAMP_REASON = Object.freeze({ max: 'camp_max', locked: 'camp_locked', busy: 'camp_busy' });
/** วาง site ขยายแคมป์ระดับถัดไปที่ช่องแคมป์ · คืน { ok, siteId } หรือ { ok:false, reason } */
function startCamp(w, c = campInfo(w)) {
  if (!c.hub || !c.next) return { ok: false, reason: CAMP_REASON.max };
  if (c.upgrading) return { ok: false, reason: CAMP_REASON.busy };
  if (w.stage < bldgDef(w, c.next.up).stage) return { ok: false, reason: CAMP_REASON.locked };
  const site = makeSite(w, c.next.up, c.hub.tile, 'planned');
  w.sites.push(site);
  w.history.push({ tick: w.tick, type: 'camp_plan', level: c.level + 1, site: site.id });
  return { ok: true, siteId: site.id };
}

/** คำสั่งผู้เล่น camp_up : สั่งขยายแคมป์ก่อนคลังเต็ม */
export const upgradeCamp = (w) => startCamp(w);

// ====================== แคมป์ค้างคืนกลางทาง (CAMP) ======================
const NIGHT_PHASE = DAILY_PHASES.find((ph) => ph.behavior === 'SLEEP');
const inCampWindow = (minute) => minute >= CAMP.fromMinute || minute < NIGHT_PHASE.to;
const campsOf = (w) => (w.camps ||= []);
/** ช่องของแคมป์ที่คนนี้นอน · ไม่มี = null */
export const campTileOf = (w, p) => (campsOf(w).find((c) => c.id === p.camp) || { tile: null }).tile;

/** นาทีเกมที่ต้องเดินต่อจนถึง dest (ตามเส้นทางที่ถืออยู่ ไม่มี = หาเส้นทางใหม่ · ไปไม่ถึง = Infinity) */
function minutesTo(w, p, dest) {
  const tiles = p.route.length && p.routeI < p.route.length ? [p.at, ...p.route.slice(p.routeI)] : findRoute(w, p.at, dest, p);
  if (!tiles) return Infinity;
  let ticks = 0;
  const speed = MOVE.tilesPerTick * LIFE_STAGES[lifeStageOf(w, p)].moveSpeed;
  for (let i = 0; i + 1 < tiles.length; i++) ticks += stepCost(w, w.map.tiles[tiles[i]], w.map.tiles[tiles[i + 1]], i + 2 === tiles.length) / speed;
  return ticks * GAME_META.minutesPerTick;
}

/** ช่องตั้งแคมป์ : ช่องที่ยืนอยู่ ถ้าเป็นช่องอาคารหรือเดินไม่ได้ใช้ช่องติดกันที่ว่างเดินได้ใกล้สุด (ไม่มี = null) */
function campSpotFor(w, p) {
  const here = w.map.tiles[p.at], free = (t) => isWalkable(w, t) && !hasSite(w, t);
  if (free(here)) return p.at;
  for (let e = 0; e < 6; e++) { const n = neighbor(w.map, here, e); if (n && free(n)) return n.idx; }
  return null;
}

/** คนที่อยู่ช่วงนอนแต่ยังไม่ถึงที่นอน (dest) และเดินต่อเกิน CAMP.maxMinutes หลัง CAMP.fromMinute : เข้าแคมป์ที่มี (ในรัศมี joinRadius) หรือตั้งแคมป์ใหม่ที่ช่องนี้ */
export function considerCamp(w, p, minute, dest) {
  if (!inCampWindow(minute) || p.state === 'sleep' || p.state === 'inside' || p.job) return;
  if (p.at === dest || minutesTo(w, p, dest) <= CAMP.maxMinutes) return;
  const spot = campSpotFor(w, p);
  if (spot === null) return;
  const near = campsOf(w).find((c) => hexDist(w.map.tiles[c.tile], w.map.tiles[p.at]) <= CAMP.joinRadius);
  const camp = near || { id: w.nextId++, tile: spot, members: [] };
  if (!near) {
    campsOf(w).push(camp);
    if (!w.history.some((h) => h.type === 'camp' && w.tick - h.tick < GAME_META.ticksPerDay / 2)) w.history.push({ tick: w.tick, type: 'camp', camp: camp.id, tile: spot });   // พงศาวดารจดคืนละครั้ง (แคมป์แรกของคืน)
  }
  camp.members.push(p.id);
  p.camp = camp.id;
  p.wanderGoal = null;
}

/** ตื่นแล้วออกจากแคมป์ */
export function leaveCamp(w, p) {
  const c = campsOf(w).find((x) => x.id === p.camp);
  if (c) c.members = c.members.filter((id) => id !== p.id);
  p.camp = null;
}

/** ทุก tick : ตัดสมาชิกที่ตายหรือเปลี่ยนแคมป์แล้ว · แคมป์ไม่มีสมาชิก = หาย */
export function tendCamps(w) {
  const alive = new Set(w.people.map((p) => p.id));
  for (const c of campsOf(w)) c.members = c.members.filter((id) => alive.has(id) && w.people.find((p) => p.id === id).camp === c.id);
  w.camps = campsOf(w).filter((c) => c.members.length > 0);
}

// ====================== ตัวฉัน (ผู้บุกเบิก · Path B · w.pioneer) ======================
// คนธรรมดาคนหนึ่งใน w.people ที่ผู้เล่นตามดูและสั่งได้ทีละเรื่อง · ไม่มีค่าพิเศษ · การจับงานตามคำสั่งอยู่ใน agents.js (followOrder)
const PIONEER_REASON = Object.freeze({ none: 'no_pioneer', unfit: 'pioneer_unfit', noSite: 'no_site', outOfMap: 'out_of_map', fog: 'fog', unreachable: 'unreachable', nothing: 'nothing_at_tile', tribe: 'tribe_land', heir: 'bad_heir', noHeir: 'no_heir_needed' });
const WOOD = 'wood', STONE = 'stone';
const refuse = (reason) => ({ ok: false, reason });
/** ตัวฉันที่ยังมีชีวิต · ไม่มี = null */
export const pioneerOf = (w) => (w.pioneer && w.people.find((p) => p.id === w.pioneer.id)) || null;

/** ของที่ตัวฉันเก็บได้ที่ช่อง idx : { wood (ต้นไม้ ท่อนไม้), stone, food } หน่วย · ช่องในหมอกหรือมีอาคาร = 0 ทั้งหมด */
export function tileGoods(w, idx) {
  const t = w.map.tiles[idx], none = { wood: 0, stone: 0, food: 0 };
  if (!t || !isPathB(w) || w.vis[idx] !== 1 || hasSite(w, t)) return none;
  const trees = w.trees[idx] > 0 && !inTribeLand(w, idx) ? supplyAt(w, WOOD, t) : 0;
  return { wood: trees + looseWood(w, idx), stone: w.rocks[idx] > 0 ? supplyAt(w, STONE, t) : 0, food: w.forage[idx] };
}
/** ช่องที่ยืนเก็บของที่ idx : ช่องนั้นเองถ้าเดินถึง · ไม้ หิน = ช่องติดกันที่เดินถึงได้ · ไม่มี = null */
export function standFor(w, idx, mode) {
  const reach = reachFromStart(w);
  if (reach[idx]) return idx;
  for (let e = 0; mode !== FOOD && e < 6; e++) { const n = neighbor(w.map, tileAt(w, idx), e); if (n && reach[n.idx] && isWalkable(w, n)) return n.idx; }
  return null;
}
/** คำสั่งเก็บของที่ช่อง idx จะได้อะไร : { mode } หรือ { reason } · ไม้ก่อน แล้วหิน แล้วอาหารป่า */
export function tileOrder(w, idx) {
  if (!Number.isInteger(idx) || !tileAt(w, idx)) return { reason: PIONEER_REASON.outOfMap };
  if (w.vis[idx] !== 1) return { reason: PIONEER_REASON.fog };
  const goods = tileGoods(w, idx), modes = [WOOD, STONE, FOOD].filter((m) => goods[m] > 0);
  if (!modes.length) return { reason: w.trees[idx] > 0 && inTribeLand(w, idx) ? PIONEER_REASON.tribe : PIONEER_REASON.nothing };
  const mode = modes.find((m) => standFor(w, idx, m) !== null);
  return mode ? { mode } : { reason: PIONEER_REASON.unreachable };
}

/** คำสั่ง pioneer_order { site | tile | clear } : "ฉันไปช่วยที่นี่" · clear หรือไม่ระบุเป้า = ปล่อยอิสระ */
export function orderPioneer(w, { site, tile, clear }) {
  const p = pioneerOf(w);
  if (!p) return refuse(PIONEER_REASON.none);
  if (clear || (site == null && tile == null)) { w.pioneer.order = null; return { ok: true }; }
  if (lifeStageOf(w, p) !== STAGE.adult) return refuse(PIONEER_REASON.unfit);
  if (site != null) {
    const s = siteById(w, site);
    if (!s || s.cancelled) return refuse(PIONEER_REASON.noSite);
    w.pioneer.order = { kind: 'site', site: s.id };
    return { ok: true };
  }
  const { mode, reason } = tileOrder(w, tile);
  if (reason) return refuse(reason);
  w.pioneer.order = { kind: 'tile', tile, mode };
  return { ok: true };
}

/** คำสั่ง pioneer_name { name } : ชื่อว่าง = ชื่อเดิม */
export function namePioneer(w, name) {
  if (!w.pioneer) return refuse(PIONEER_REASON.none);
  w.pioneer.name = cleanPioneerName(name, w.pioneer.name);
  return { ok: true };
}

/** คำสั่ง pioneer_heir { personId, name? } : ใช้ได้ตอนรอผู้สืบทอด · ผู้ใหญ่คนใดก็ได้ (ไม่เหลือผู้ใหญ่ = คนใดก็ได้) · ไม่ส่งชื่อ = ชื่อเริ่มต้น */
export function chooseHeir(w, { personId, name }) {
  if (!w.pioneer?.needsHeir) return refuse(PIONEER_REASON.noHeir);
  const heir = w.people.find((p) => p.id === personId), grown = (p) => lifeStageOf(w, p) === STAGE.adult;
  if (!heir || (!grown(heir) && w.people.some(grown))) return refuse(PIONEER_REASON.heir);
  w.pioneer = { id: heir.id, name: cleanPioneerName(name), order: null, needsHeir: false };
  w.history.push({ tick: w.tick, type: 'pioneer_heir', id: heir.id, name: w.pioneer.name });
  return { ok: true };
}

/** มีคนถูกเอาออกจากโลก (agents.js removePerson) : เป็นตัวฉัน = ยกเลิกคำสั่งและรอผู้สืบทอด · ไม่เหลือใครแล้ว = ไม่ต้องรอ (หมู่บ้านสูญสิ้นตามเดิม) */
export function pioneerFallen(w, p, cause) {
  if (!w.pioneer) return;
  if (w.pioneer.id === p.id) {
    Object.assign(w.pioneer, { order: null, needsHeir: true, family: p.family });
    if (w.people.length) w.history.push({ tick: w.tick, type: 'pioneer_fallen', id: p.id, name: w.pioneer.name, cause });
  }
  if (!w.people.length) w.pioneer.needsHeir = false;
}

/** ทุก tick : เป้าของคำสั่งหมดแล้ว (อาคารหายหรือถูกยกเลิก ของที่ช่องหมด) หรือตัวฉันพ้นวัยทำงาน = ปล่อยอิสระและแบ่งอาชีพใหม่ · สร้างเสร็จล้างที่ sites.js onBuilt */
export function syncOrder(w) {
  const o = w.pioneer?.order;
  if (!o) return;
  const p = pioneerOf(w), s = o.kind === 'site' ? siteById(w, o.site) : null;
  const live = o.kind === 'site' ? !!s && !s.cancelled : tileGoods(w, o.tile)[o.mode] > 0;
  if (live && p && lifeStageOf(w, p) === STAGE.adult) return;
  w.pioneer.order = null;
  w.rolesDirty = true;
}

/** อาชีพที่ไม่ใช่คนประจำอาคาร ตามลำดับที่แบ่งคน (agents.js assignRoles) */
const ROLE_BUILDER = 'builder', ROLE_FORAGER = 'forager', ROLE_CARRIER = 'carrier';
export const LOOSE_ROLES = Object.freeze([ROLE_BUILDER, ROLE_FORAGER, ROLE_CARRIER]);
/** อาชีพที่คำสั่งต้องใช้ : เก็บของ = forager · กำลังสร้าง = builder · แปลงปลูก = farmer · คลัง กองไฟ อาคารไม่มีคนประจำ = carrier · อื่น ๆ = อาชีพประจำอาคาร · ไม่มีคำสั่ง = null */
function orderRole(w) {
  const o = w.pioneer?.order;
  if (!o || !pioneerOf(w)) return null;
  if (o.kind === 'tile') return ROLE_FORAGER;
  const s = siteById(w, o.site);
  if (!s) return null;
  if (!isDone(s)) return ROLE_BUILDER;
  if (s.type === 'farmstead' || s.type === 'farm' || s.tree) return 'farmer';
  return isFireSite(s) || siteDef(s).storageCap ? ROLE_CARRIER : siteDef(s).role || ROLE_CARRIER;
}
/** ตัวฉันที่มีคำสั่งค้าง (Path B) : กันอาชีพของเป้าหมายไว้ก่อนแบ่งให้คนอื่น และผูกที่ทำงานกับอาคารนั้น · คืนอาชีพที่กันไว้ | null */
export function reserveOrder(w, adults, taken) {
  const role = orderRole(w), me = role && adults.find((p) => p.id === w.pioneer.id);
  if (!me) return null;
  taken.set(me.id, role);
  if (!LOOSE_ROLES.includes(role) && w.pioneer.order.kind === 'site') { me.work = w.pioneer.order.site; me.post = w.pioneer.order.site; }
  return role;
}
/** งานนี้ทำให้เป้าคำสั่ง o ไหม · id ของ site นี้คือเป้าคำสั่ง หรือเป็นแปลงของบ้านเพาะปลูกที่สั่งไว้ไหม */
const atOrder = (w, o, id) => id != null && (id === o.site || siteById(w, id)?.home === o.site);
export const onOrder = (w, o, j) => (o.kind === 'tile' ? j.kind === 'gather' && j.tile === o.tile : [j.site, j.from, j.to].some((id) => atOrder(w, o, id)));
/** ช่องของเป้าคำสั่ง (วงแหวนบนแผนที่) · ไม่มีคำสั่ง = null */
export const orderTile = (w) => { const o = w.pioneer?.order; return !o ? null : o.kind === 'tile' ? o.tile : siteById(w, o.site)?.tile ?? null; };

/** ผู้สืบทอดที่เลือกได้ : ผู้ใหญ่ครอบครัวเดียวกันก่อน ผู้ใหญ่อื่น แล้วเด็กและผู้สูงอายุ · กลุ่มเดียวกันเรียงตาม id */
export function heirRows(w) {
  const me = pioneerOf(w), family = me ? me.family : w.pioneer.family ?? null;
  const rows = w.people.filter((p) => p !== me).map((p) => ({ id: p.id, family: p.family, sameFamily: p.family === family, stage: lifeStageOf(w, p), age: ageOf(w, p), role: p.role }));
  const rank = (r) => (r.stage !== STAGE.adult ? 2 : r.sameFamily ? 0 : 1);
  return rows.sort((a, b) => rank(a) - rank(b) || a.id - b.id);
}

// ====================== ต้นแบบ 5 วัน : ซ่อมหรือรื้อซากบ้าน (PROTO · docs/settlers/PROTO_5DAY.md) ======================
const RUIN_REASON = Object.freeze({ none: 'no_ruin', busy: 'ruin_busy' });
const RUIN_ACT = Object.freeze({ repair: PROTO.home, strip: PROTO.bare });
/** คำสั่ง ruin { site, act: 'repair' | 'strip' } : ชาวบ้านลงมือที่ซากหลังนั้นแบบงานก่อสร้าง (ซ่อม = ขนไม้หินมาก่อน · รื้อ = ใช้แรงอย่างเดียว) · ยกเลิกด้วยคำสั่ง cancel */
export function workRuin(w, { site: id, act }) {
  const s = siteById(w, id), to = Object.hasOwn(RUIN_ACT, act) ? RUIN_ACT[act] : null;
  if (!s || !s.find || !to) return { ok: false, reason: RUIN_REASON.none };
  if (s.type !== PROTO.ruin) return { ok: false, reason: RUIN_REASON.busy };
  startUpgrade(w, s, to);
  w.history.push({ tick: w.tick, type: 'ruin_plan', site: s.id, act, find: s.find });
  return { ok: true, siteId: s.id };
}

/** จบต้นแบบ : เช้าหลังพายุ หรือไม่เหลือใคร · โลกหยุดเดิน */
export function endProto(w) {
  if (w.proto.ended || (w.people.length && w.tick < PROTO.days * GAME_META.ticksPerDay + WAKE_MINUTE / GAME_META.minutesPerTick)) return w.proto.ended;
  w.proto.ended = true;
  return true;
}

// ====================== ต้นแบบเมือง : ทีมสำรวจซาก (TOWN) ======================
// team.ask = tick ที่เจอของแล้วรอผู้เล่นเลือก · team.deep = นาทีแรงงานที่ค้นต่อ (มีค่านี้ = เลือกค้นต่อแล้ว)
// w.town.team = { site (id ซาก), members [id คน], leg : 'go' เดินไปและค้นหา | 'back' แบกกลับและติดตั้ง, work, install (นาทีแรงงาน), placed } · ทีมเดียวในเวลาเดียว
const TRIP = TOWN.trip, SCRAP = 'scrap', LEG_GO = 'go', LEG_BACK = 'back';
const TRIP_REASON = Object.freeze({ none: 'no_ruin', busy: 'team_out', done: 'ruin_done', hands: 'few_hands', food: 'no_ration' });
const ruinKind = (s) => TOWN.ruins[s.ruin];
const logTown = (w, type, ruin) => w.town.log.push({ tick: w.tick, type, ruin });
const tripSize = (w) => (hasItem(w, TOWN.ruins.diner.item) ? { team: TRIP.teamBig, food: TRIP.foodDry } : { team: TRIP.team, food: TRIP.food });

/** แผนของทีมถัดไป : { team (คน), food (เสบียงรวม), reason (เหตุที่ยังไปไม่ได้ | null) } · s = ซาก */
export function tripPlan(w, s) {
  const { team: want, food } = tripSize(w), adults = w.people.filter((p) => lifeStageOf(w, p) === STAGE.adult && !p.sick), team = Math.min(want, adults.length);
  const reason = !s?.ruin ? TRIP_REASON.none : s.searched ? TRIP_REASON.done : w.town.team ? TRIP_REASON.busy : team < TRIP.team ? TRIP_REASON.hands : storedOf(w, FOOD) < team * food ? TRIP_REASON.food : null;
  return { team, food: team * food, reason };
}

/** คำสั่ง explore { site } : ตัวฉันนำผู้ใหญ่ที่มือว่างไปที่ซาก · หยิบเสบียงจากคลังตอนออก · drop(p) ปล่อยงานเดิมของคน (step.js ส่ง releaseJob มา) */
export function startTrip(w, id, drop) {
  const s = siteById(w, id), plan = tripPlan(w, s);
  if (plan.reason) return { ok: false, reason: plan.reason };
  const rank = (p) => (p.id === w.pioneer?.id ? 0 : p.carry ? 2 : 1);
  const crew = w.people.filter((p) => lifeStageOf(w, p) === STAGE.adult && !p.sick).sort((a, b) => rank(a) - rank(b) || a.id - b.id).slice(0, plan.team);
  consumeStored(w, FOOD, plan.food, gatherSite(w).tile, 'eaten');
  w.town.team = { site: s.id, members: crew.map((p) => p.id), leg: LEG_GO, work: 0, install: 0, placed: false };
  if (onTrip(w, { id: w.pioneer?.id })) w.pioneer.order = null;
  for (const p of crew) if (!p.carry) drop(w, p);   // แบกของอยู่ = ส่งให้ถึงก่อนแล้วค่อยตามไป
  logTown(w, 'depart', s.ruin);
  w.history.push({ tick: w.tick, type: 'town_depart', site: s.id, ruin: s.ruin, size: crew.length });
  return { ok: true, siteId: s.id };
}

/** คนที่แบกของกลับ (เลือกเก็บผลส้ม t.fruit = คนที่ยังแบกผลอยู่) */
const holderOf = (w) => { const t = w.town.team, item = t.fruit ? FOOD : ruinKind(siteById(w, t.site)).item; return w.people.find((p) => t.members.includes(p.id) && p.carry?.res === item) || null; };
/** อาคารในเมืองที่รับของชิ้นนี้ */
const targetOf = (w, ruin) => w.sites.find((s) => s.type === ruinKind(ruin).to && live(s)) || gatherSite(w);

/** ทุก tick ก่อนเดินคน : คนในทีมตาย = คนที่เหลือทำต่อ · ไม่เหลือใครหรือของหล่นหาย = ยุบทีม ซากกลับไปค้นใหม่ได้ */
export function syncTrip(w) {
  const t = w.town?.team;
  if (!t) return;
  t.members = t.members.filter((id) => w.people.some((p) => p.id === id));
  if (t.members.length && ((t.leg === LEG_GO && (t.ask == null || ruinKind(siteById(w, t.site)).fruit)) || holderOf(w))) return;
  siteById(w, t.site).searched = false;
  const hub = w.sites.find((s) => s.type === CAMP_HUB);
  for (const p of w.people) if (onTrip(w, p) && p.carry) p.job = { kind: 'haul', res: p.carry.res, n: p.carry.n, from: null, to: hub.id, leg: 1 };   // เศษเหล็กที่แบกอยู่ส่งให้ถึงแคมป์
  w.town.team = null;
  w.rolesDirty = true;
}

/** site ที่คนในทีมต้องไปตอนนี้ : ขาไป = ซาก · ขากลับ = แบกเศษเหล็กไปแคมป์ก่อน แล้วไปอาคารที่จะติดตั้ง */
export function tripSite(w, p) {
  const t = w.town.team, ruin = siteById(w, t.site);
  return t.leg === LEG_GO ? ruin : t.fruit || p.carry?.res === SCRAP ? w.sites.find((s) => s.type === CAMP_HUB) : targetOf(w, ruin);
}
const CAMP_HUB = PATH_B.start.hub;

/** ค้นเจอแล้ว : คนที่เจอแบกของ อีกคนแบกเศษเหล็ก (ไม่มีใครอยู่ด้วย = กองไว้ที่ซาก คนขนมาเก็บ) */
function tripFound(w, p, ruin) {
  if (ruinKind(ruin).fruit) return groveFound(w, ruin);
  const t = w.town.team, { item, scrap } = ruinKind(ruin), mate = w.people.find((q) => q !== p && t.members.includes(q.id) && !q.carry && q.at === p.at);
  p.carry = { res: item, n: 1 };
  if (mate) mate.carry = { res: SCRAP, n: scrap }; else bump(ruin.stock, SCRAP, scrap);
  ledgerAdd(w, item, 'gathered', 1);
  ledgerAdd(w, SCRAP, 'gathered', scrap);
  ruin.searched = true;
  t.ask = w.tick;
  logTown(w, 'found', ruin.ruin);
  w.history.push({ tick: w.tick, type: 'town_found', site: ruin.id, ruin: ruin.ruin, item, scrap });
}

/** สวนส้มร้าง : ต้องเลือกระหว่างขุดกล้ากับเก็บผล (แบกได้อย่างเดียว) · เคยเก็บผลไปแล้ว = มาเอากล้าอย่างเดียว ไม่ต้องเลือก */
function groveFound(w, ruin) {
  const { item, scrap, fruit } = ruinKind(ruin);
  ruin.searched = true;
  wakeGrove(w, ruin);
  if (ruin.picked) return takeGrove(w, ruin, false);
  w.town.team.ask = w.tick;
  logTown(w, 'found', ruin.ruin);
  w.history.push({ tick: w.tick, type: 'town_found', site: ruin.id, ruin: ruin.ruin, item, scrap, fruit });
}
function takeGrove(w, ruin, eat) {
  const t = w.town.team, crew = w.people.filter((q) => t.members.includes(q.id) && !q.carry), { item, fruit } = ruinKind(ruin);
  tripHome(t);
  if (!eat) {
    crew[0].carry = { res: item, n: 1 };
    ledgerAdd(w, item, 'gathered', 1);
    return;
  }
  t.fruit = true;
  ruin.picked = true;
  crew.forEach((q, i) => { q.carry = { res: FOOD, n: Math.floor((fruit + i) / crew.length) }; });
  ledgerAdd(w, FOOD, 'gathered', fruit);
  w.history.push({ tick: w.tick, type: 'grove_fruit', site: ruin.id, n: fruit });
}
/** ชั่วโมงแรงงานที่ต้องใช้ที่ซากนี้ */
const searchHoursOf = (ruin) => (ruin.picked ? ruinKind(ruin).digHours : TRIP.searchHours);

/** คำสั่ง trip_choice { deep } : เจอของแล้ว กลับเลยหรือค้นลึกต่อ · สวนส้มร้าง : deep = เก็บผลไปกินก่อน ไม่ deep = ขุดกล้า */
export function chooseTrip(w, deep) {
  const t = w.town.team;
  if (t?.ask == null || t.deep != null) return { ok: false, reason: 'no_choice' };
  const ruin = siteById(w, t.site);
  if (ruinKind(ruin).fruit) takeGrove(w, ruin, deep); else if (deep) t.deep = 0; else tripHome(t);
  return { ok: true };
}
function tripHome(t) {
  t.leg = LEG_BACK;
  delete t.ask;
  delete t.deep;
}
/** ค้นลึกครบเวลา : ได้ของเพิ่มหรือไม่ได้ · อาจมีคนเจ็บ (ไม่ถึงตาย) แล้วทีมกลับ */
function tripDeep(w, ruin) {
  const D = TOWN.deeper, lucky = rand(w) < D.luck, hurt = rand(w) < D.hurt ? w.people.find((p) => p.id === w.town.team.members[Math.floor(rand(w) * w.town.team.members.length)]) : null, [res, n] = D.loot[ruin.ruin];
  if (lucky) { bump(ruin.stock, res, n); ledgerAdd(w, res, 'gathered', n); }
  if (hurt) hurt.hp = Math.max(1, hurt.hp - D.hp);
  w.history.push({ tick: w.tick, type: 'town_deep', site: ruin.id, ruin: ruin.ruin, item: lucky ? res : null, n: lucky ? n : 0, hurt: hurt ? hurt.id : null });
  tripHome(w.town.team);
}
/** เจอของแล้วยังอยู่ที่ซาก : รอเลือก (นานเกิน = กลับ) หรือค้นต่อ */
function runChoice(w, p, t, ruin, minutes) {
  if (t.deep == null) { if ((w.tick - t.ask) * GAME_META.minutesPerTick >= TOWN.deeper.waitHours * 60) chooseTrip(w, false); return; }
  p.state = 'work';
  p.task = 'gather';
  t.deep += minutes;
  if (t.deep >= TOWN.deeper.hours * 60) tripDeep(w, ruin);
}

/** ติดตั้งเสร็จ : ของอยู่กับอาคารตลอดไปและให้ผลกับเมือง (hasItem) · เครื่องสูบน้ำ = มีคนมาขออยู่ด้วยทันที */
function tripInstalled(w, ruin) {
  const holder = holderOf(w), { item } = ruinKind(ruin), site = targetOf(w, ruin);
  holder.carry = null;
  ledgerAdd(w, item, 'used', 1);
  if (item === TOWN.ruins.grove.item) plantOrchard(w, site); else site.installed = item;
  w.town.team = null;
  w.rolesDirty = true;
  logTown(w, 'install', ruin.ruin);
  w.history.push({ tick: w.tick, type: 'town_install', site: site.id, building: site.type, item });
  if (item === TOWN.ruins.home.item) boostFields(w);
  if (item === TOWN.ruins.garage.item) spawnMigrants(w, TOWN.pump.newcomers, pickEdge(w) ?? w.map.start.idx);
}

/** คนในทีมถึงที่หมายแล้ว ลงมือหนึ่ง tick (minutes = นาทีแรงงาน · night = เวลานอน) */
export function runTrip(w, p, minutes, night) {
  const t = w.town.team, ruin = siteById(w, t.site);
  p.state = 'stand';
  p.task = 'haul';
  if (t.leg === LEG_GO) {
    if (night) { p.state = 'sleep'; return; }   // ยังค้นไม่เสร็จ : นอนในซาก เช้าค้นต่อ
    if (t.ask != null) return runChoice(w, p, t, ruin, minutes);
    p.state = 'work';
    p.task = 'gather';
    t.work += minutes;
    if (t.work >= searchHoursOf(ruin) * 60) tripFound(w, p, ruin);
    return;
  }
  if (t.fruit && !p.carry) return;
  if (t.fruit || p.carry?.res === SCRAP) { bump(tripSite(w, p).stock, p.carry.res, p.carry.n); p.carry = null; return; }
  if (p.carry) t.placed = true;
  if (!t.placed) return;
  p.state = 'work';
  p.task = 'build';
  t.install += minutes;
  if (t.install >= TRIP.installHours * 60) tripInstalled(w, ruin);
}

/** หน้าต่างอ่านของ summary.js : ซากทุกแห่ง ทีม ของที่ติดตั้งแล้ว น้ำ */
export function townView(w) {
  const t = w.town.team, hub = w.map.start, stateOf = (s) => (t?.site === s.id ? 'team' : s.searched ? 'done' : 'ruin');
  const installs = w.town.log.filter((x) => x.type === 'install');
  return {
    id: TOWN.id, team: t ? { ...t, members: [...t.members], ask: t.ask != null && t.deep == null, deeper: t.deep != null, progress: t.deep != null ? t.deep / (TOWN.deeper.hours * 60) : t.leg === LEG_GO ? Math.min(1, t.work / (searchHoursOf(siteById(w, t.site)) * 60)) : t.install / (TRIP.installHours * 60), fruit: !!t.fruit, there: t.leg === LEG_GO ? t.work > 0 : t.placed } : null,
    ruins: w.sites.filter((s) => s.ruin).map((s) => ({ id: s.id, tile: s.tile, kind: s.ruin, state: stateOf(s), dist: hexDist(hub, w.map.tiles[s.tile]) })),
    items: w.sites.flatMap((s) => [...(s.installed ? [s.installed] : []), ...(s.orchard ? [TOWN.ruins.grove.item] : [])].map((item) => ({ item, site: s.id, building: s.type }))),
    water: waterCapOf(w), done: installs.length === w.sites.filter((s) => s.ruin).length, log: w.town.log.map((x) => ({ ...x })),
  };
}
/** น้ำของเมืองพอคนกี่คน */
export const waterCapOf = (w) => (hasItem(w, TOWN.ruins.garage.item) ? TOWN.water.pump : TOWN.water.base);
/** การ์ดซาก : state ชนิดของที่คาดว่าจะเจอ (ไม่บอกชื่อ) แผนของทีม */
export function townRuinCard(w, s) {
  const v = townView(w), row = v.ruins.find((r) => r.id === s.id);
  return { ...row, item: s.searched ? ruinKind(s).item : null, scrap: ruinKind(s).scrap, plan: tripPlan(w, s), hours: searchHoursOf(s), picked: !!s.picked, team: row.state === 'team' ? v.team : null };
}
