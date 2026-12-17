// sites.js — อาคารและการก่อสร้าง (DESIGN 7) : วางและยกเลิก site · เครื่องสถานะของขั้น · stock/held/coming · คำขอให้ agents
// Pure JS : 0 DOM · ตัวเลขมาจาก gameDb.js · ไม่สุ่ม · ไม่ import นอก src/sim
// ฟังก์ชัน deliver/take/labor/addWorker ใช้ตรง ๆ ได้ (เทสเรียกแทนคน) · agents.js (ticket C2) เรียกชุดเดียวกัน
import { BIOME_TILES, BUILD, FIRE, FISHING, FOOD_STOCK, FORAGE_RESERVE, GAME_META, GATHER, HAUL, HUB, LICK, LIFE_STAGES, NATURE, OPENING, PATH_B, PEN, POLICIES, PROTO, RECIPES, SEASONS, START, STOCKPILE, TOWN } from './gameDb.js';
import { clearRouteCache, cliffFace, findRoute, hasSite, hexDist, neighbor, isRim, isWalkable, reachFromStart, siteSpan, tilesWithin, workTile } from './map.js';
import { WAKE_MINUTE, bldgDef, bldgListOf, clockOf, isBuildingRetired, isDark, isPathB, lifeStageOf, makeSite, siteDef, tickOfMinute } from './state.js';
import { PEN_FEED_KEEP, cropAction, fieldSizeOf, orchardAction, penWants } from './fields.js';
export { CROP, cropAction, dailyProduction, tendStep } from './fields.js';   // ผู้ใช้เดิม (step summary เทส) import จาก sites.js ได้ต่อ
import { addStump, dropFromZones, dropTree, faceFor, mineCycle, mineVein, oreToFind, prospectWanted, treesNear, woodNear, zoneRoom } from './wildlife.js';

const MIN_PER_HOUR = 60;
const EPS = 1e-9;
export const PATIENT_BELOW = 0.5;
const STAGE_PLANNED = BUILD.stages[0], STAGE_CLEARING = BUILD.stages[1];
const STAGE_FRAMING = BUILD.stages[2], STAGE_FINISHING = BUILD.stages[3], STAGE_DONE = BUILD.stages[4];
const COVER_GRASS = 0, COVER_BARE = 1;
const WORK_BUILD_STAGES = [STAGE_FRAMING, STAGE_FINISHING];
/** ค้นเส้นทางจริงกี่ตัวเลือก (เรียงตามระยะเส้นตรง) ตอนหาต้นทาง/ปลายทางของของ · ไม่อยู่ใน gameDb */
const PATH_CANDIDATES = 3;

// ====================== เหตุผลที่ปฏิเสธ ======================
export const PLACE_REASON = Object.freeze({
  unknownBuilding: 'unknown_building', outOfMap: 'out_of_map', locked: 'locked', fog: 'fog', occupied: 'occupied', wrongTerrain: 'wrong_terrain', shelterFirst: 'shelter_first', noCliff: 'no_cliff', autoOnly: 'auto_only', tooCloseVillage: 'too_close_village', onSlope: 'on_slope', noRise: 'no_rise', noVein: 'no_vein', unreachable: 'unreachable', retired: 'retired',
});
export const CANCEL_REASON = Object.freeze({ noSite: 'no_site', alreadyDone: 'already_done' });

// ====================== ตัวช่วยพื้นฐาน ======================
export const isDone = (s) => s.stage === STAGE_DONE;
/** site ที่กำลังก่อสร้าง (ยังไม่เสร็จและไม่ถูกยกเลิก) */
export const isBuilding = (s) => !isDone(s) && !s.cancelled;
const sumOf = (o) => Object.values(o).reduce((a, n) => a + n, 0);
const siteById = (w, id) => w.sites.find((s) => s.id === id) || null;

export function bump(map, key, n) {
  const v = (map[key] || 0) + n;
  if (v > 0) map[key] = v; else delete map[key];
}
export function ledgerAdd(w, res, key, n) {
  if (w.ledger[res]) w.ledger[res][key] += n;
}

// ====================== วางและยกเลิก ======================
/** ช่องที่มี site อยู่ (รวม site ที่ถูกยกเลิกแต่ยังขนของกลับไม่หมด) · สะพานกินช่องน้ำทั้งแถวของแม่น้ำ */
export const occupiedTiles = (w) => new Set([...w.sites.flatMap((s) => siteSpan(w.map, s)), ...(w.map.trails || []).flatMap((t) => t.tiles)]);

// ====================== เปิดเกม : กองไฟกับกระโจมก่อน อาคารอื่นปลดเมื่อทุกคนมีเตียง (H1 · H15) ======================
/** เตียงทั้งหมดของอาคารที่เสร็จแล้ว (ไม่นับที่ถูกยกเลิก) */
const bedCapacity = (w) => w.sites.reduce((n, s) => n + siteBeds(s), 0);

/** เตียงของ site : เสร็จแล้ว = beds ของชนิด · กำลังยกระดับ (upgradeFrom) = beds ของระดับเดิม (ครอบครัวนอนที่เดิมระหว่างสร้าง) · อื่น ๆ = 0 */
export const siteBeds = (s) => (s.cancelled ? 0 : isDone(s) ? siteDef(s).beds || 0 : s.upgradeFrom ? bldgDef(s, s.upgradeFrom).beds || 0 : 0);

/** ยกระดับบ้านที่ช่องเดิม (K5) : ชนิดใหม่เริ่มที่ขั้น framing (ไม่ต้องถางที่) · ครอบครัวนอนที่เดิมระหว่างสร้าง (siteBeds) · ของในบ้านคงอยู่ */
export function startUpgrade(w, site, to) {
  site.upgradeFrom = site.type;
  site.type = to;
  site.stage = STAGE_FRAMING;
  site.progress = 0;
  site.need = { ...bldgDef(site, to).cost };
  site.workers = [];
  w.rolesDirty = true;
}

/** ยกเลิกการยกระดับ : กลับเป็นบ้านระดับเดิมที่เสร็จแล้ว · วัสดุที่ขนมาแล้วกลายเป็นของเกินให้ขนกลับคลัง */
function revertUpgrade(w, site) {
  site.type = site.upgradeFrom;
  delete site.upgradeFrom;
  site.stage = STAGE_DONE;
  site.progress = 0;
  site.need = {};
  site.workers = [];
  w.rolesDirty = true;
  return { ok: true, siteId: site.id };
}

/** ทุกคนมีเตียงหรือยัง (เตียงพอกับจำนวนคน) · บันทึกเก่าที่ผ่านด่านแรกไปแล้ว ไม่ล็อกย้อน */
export const shelterReady = (w) => !OPENING.shelterFirst || w.shelterDone === true || w.stage > OPENING.openStage || bedCapacity(w) >= w.people.length;

/** อาคารนี้ถูกล็อกเพราะยังมีคนไม่มีเตียงหรือไม่ : OPENING.alwaysOpen วางได้เสมอ · อย่างอื่นรอให้ทุกคนมีเตียง */
export const lockedByShelter = (w, type) => !shelterReady(w) && !OPENING.alwaysOpen.includes(type);

/** เงื่อนไข "ทุกคนมีเตียง" ครบครั้งแรก : ตั้งธง จด history ครั้งเดียว (type 'shelter' · building = ที่พักชนิดล่าสุดที่เสร็จ · unlocks = อาคารที่เพิ่งปลดล็อก) · เรียกตอนที่พักเสร็จและทุกเช้า */
export function noteShelter(w) {
  if (!OPENING.shelterFirst || w.shelterDone || bedCapacity(w) < w.people.length) return;
  w.shelterDone = true;
  const bed = [...w.sites].reverse().find((s) => isDone(s) && !s.cancelled && siteDef(s).beds);
  const unlocks = bldgListOf(w).filter((b) => b.stage <= w.stage && !OPENING.alwaysOpen.includes(b.id)).map((b) => b.id);
  w.history.push({ tick: w.tick, type: 'shelter', building: bed ? bed.type : OPENING.alwaysOpen[0], unlocks });
}

/** วางได้ไหม : { ok, reason? } · ลำดับตรวจ : ชนิดอาคาร → ในแผนที่ → ปลดล็อก (ด่าน) → หมอก → ช่องมี site → ที่พักก่อน (shelter_first) → ชนิดช่อง → เดินถึงจากค่าย
 *  occ (ไม่บังคับ) = ผลของ occupiedTiles(w) ใช้ตอนตรวจทั้งแผนที่ซ้ำ ๆ */
export function canPlace(w, building, tile, occ = occupiedTiles(w), auto = false) {
  const def = bldgDef(w, building);
  if (!def || building === START.hub) return { ok: false, reason: PLACE_REASON.unknownBuilding };
  if (isPathB(w) && isBuildingRetired(w, building)) return { ok: false, reason: PLACE_REASON.retired };   // โหมดเดิม : อาคารเลิกใช้ถูกกันด้วย auto อยู่แล้ว
  if (def.auto && !auto) return { ok: false, reason: PLACE_REASON.autoOnly };
  const t = Number.isInteger(tile) ? w.map.tiles[tile] : null;
  if (!t) return { ok: false, reason: PLACE_REASON.outOfMap };
  if (def.stage > w.stage) return { ok: false, reason: PLACE_REASON.locked };
  if (w.vis[tile] !== 1) return { ok: false, reason: PLACE_REASON.fog };
  if (siteSpan(w.map, { type: building, tile }).some((i) => occ.has(i))) return { ok: false, reason: PLACE_REASON.occupied };
  if (lockedByShelter(w, building)) return { ok: false, reason: PLACE_REASON.shelterFirst };
  if (!def.biomes.some((b) => (BIOME_TILES[b] || []).includes(t.type))) return { ok: false, reason: PLACE_REASON.wrongTerrain };
  if (!def.enablesCrossing && !reachFromStart(w)[tile]) return { ok: false, reason: PLACE_REASON.unreachable };   // อีกฝั่งแม่น้ำ/บนผา : ช่างเดินไปไม่ถึง สร้างไม่ได้ (สะพานวางบนน้ำ = ยกเว้น)
  if (def.faces) {   // หันหน้าเข้าผนังต่างระดับ (ลานหิน เหมือง)
    const f = isWalkable(w, t) ? faceFor(w, def, t) : { reason: PLACE_REASON.noRise };
    if (f.reason) return { ok: false, reason: f.reason };
  }
  if (def.climbs && (!isWalkable(w, t) || cliffFace(w.map, t) < 0)) return { ok: false, reason: PLACE_REASON.noCliff };   // นั่งร้าน : ต้องอยู่ตีนผา
  if (def.lick && nearVillage(w, t)) return { ok: false, reason: PLACE_REASON.tooCloseVillage };   // โป่งเกลือ : กวางหนีคน
  if (BUILD.noRim && t.type !== 'stream' && isRim(w.map, t)) return { ok: false, reason: PLACE_REASON.onSlope };   // ขอบลาด : อาคารลอยเหนือขั้นบันได
  return { ok: true };
}

/** ช่อง t ใกล้ที่พัก (เตียง) หรือกองไฟ (ที่วางแล้วหรือกำลังสร้าง) ในระยะ LICK.minVillageDist ไหม */
const nearVillage = (w, t) => w.sites.some((s) => !s.cancelled && (siteDef(s).beds || isFireSite(s)) && hexDist(w.map.tiles[s.tile], t) < LICK.minVillageDist);

/** วาง site ใหม่ที่ขั้น planned · home = id บ้านเพาะปลูกเจ้าของ (นา) · คืน { ok, siteId } หรือ { ok:false, reason } · ไม่หักวัสดุ (วัสดุมาจากการขน) */
export function placeSite(w, building, tile, auto = false, home = null) {
  const check = canPlace(w, building, tile, occupiedTiles(w), auto);
  if (!check.ok) return check;
  const site = makeSite(w, building, tile, STAGE_PLANNED);
  const def = siteDef(site);
  if (def.climbs) site.face = cliffFace(w.map, w.map.tiles[tile]);   // ทิศที่หันไปหาผา · คงไว้ตลอดอายุอาคาร
  if (def.faces) site.face = faceFor(w, def, w.map.tiles[tile]).face;   // ทิศที่หันเข้าผนัง (null = เหมืองปล่อง)   // ทิศที่หันไปหาผา · คงไว้ตลอดอายุอาคาร
  if (home !== null) site.home = home;   // นาของบ้านเพาะปลูก : ช่องยังอยู่ในเขตนาของบ้านตัวเอง
  dropFromZones(w, tile, home);   // วางอาคารทับเขตทำงาน : ช่องหลุดจากเขตของอาคารทุกหลัง (ยกเว้นบ้านเจ้าของนา)
  w.sites.push(site);
  return { ok: true, siteId: site.id };
}

/** นั่งร้านที่ชาวบ้านตั้งเอง (งานประจำเช้า) : นักหาแร่ปักป้ายแร่ไว้ที่ตีนผา (w.oreSigns ที่ res ไม่ว่าง) = คำขอ → ปักนั่งร้านที่ช่องของป้ายนั้น (sign.site = id) เรียงตามลำดับที่ปักป้าย · ทีละหลัง (มีหลังที่ยังสร้างอยู่ = รอ) · ช่องบนเดินถึงแล้วไม่ต้องตั้ง */
export function planScaffold(w) {
  if (w.stage < bldgDef(w, AUTO_SCAFFOLD).stage || w.sites.some((s) => s.type === AUTO_SCAFFOLD && isBuilding(s))) return;
  const reach = reachFromStart(w);
  for (const sign of w.oreSigns || []) {
    const foot = w.map.tiles[sign.tile], up = neighbor(w.map, foot, cliffFace(w.map, foot));
    if (!sign.res.length || sign.site || !up || reach[up.idx]) continue;
    const r = placeSite(w, AUTO_SCAFFOLD, sign.tile, true);
    if (!r.ok) continue;
    sign.site = r.siteId;
    return;
  }
}
const AUTO_SCAFFOLD = 'cliff_scaffold';

/** ลบ site ที่ถูกยกเลิกและของหมดแล้ว (stock, held, coming ว่าง) · คืน true เมื่อลบ */
export function retireIfEmpty(w, site) {
  if (!site.cancelled || sumOf(site.stock) || sumOf(site.held) || sumOf(site.coming)) return false;
  const i = w.sites.indexOf(site);
  if (i >= 0) w.sites.splice(i, 1);
  return true;
}

/** ยกเลิก site ที่ยังไม่เสร็จ : เลิกงาน แล้วของใน stock กลายเป็นคำขอขนกลับ (haulRequests kind 'store')
 *  site ค้างอยู่จนของหมด แล้วช่องว่าง · วัสดุที่ถูกใช้ไปแล้วในขั้นที่จบ (ledger.used) ไม่คืน */
export function cancelSite(w, siteId) {
  const site = siteById(w, siteId);
  if (!site || site.cancelled) return { ok: false, reason: CANCEL_REASON.noSite };
  if (isDone(site)) return { ok: false, reason: CANCEL_REASON.alreadyDone };
  if (site.upgradeFrom) return revertUpgrade(w, site);
  site.cancelled = true;
  site.workers = [];
  retireIfEmpty(w, site);
  return { ok: true, siteId };
}

// ====================== ความต้องการของขั้น ======================
/** วัสดุที่ขั้นนั้นต้องมีอยู่ใน stock : framing = ครึ่งแรก (ปัดขึ้น) · finishing = ส่วนที่เหลือ · ขั้นอื่น = ไม่ต้อง */
export function stageNeed(site, stage = site.stage) {
  const cost = siteDef(site).cost, out = {};
  if (!WORK_BUILD_STAGES.includes(stage)) return out;
  for (const [res, n] of Object.entries(cost)) {
    const frame = Math.ceil(n * BUILD.frameShare), need = stage === STAGE_FRAMING ? frame : n - frame;
    if (need > 0) out[res] = need;
  }
  return out;
}

/** ของครบสำหรับขั้นนี้ไหม (stock ≥ stageNeed ทุกชนิด) */
export const materialsReady = (site) => Object.entries(stageNeed(site)).every(([res, n]) => (site.stock[res] || 0) >= n);

/** นาทีแรงงานรวมของอาคาร = workTime × hoursPerWorkTime ชั่วโมง */
export const totalLaborMin = (type, wOrSite = null) => bldgDef(wOrSite, type).workTime * BUILD.hoursPerWorkTime * MIN_PER_HOUR;

/** นาทีแรงงานของขั้นปัจจุบัน : clearing ตามของในช่อง ณ ตอนเข้าขั้น · framing/finishing แบ่งตาม frameLaborShare */
export function stageTotal(site) {
  if (site.stage === STAGE_CLEARING) return site.clear ? site.clear.total : 0;
  if (site.stage === STAGE_FRAMING) return totalLaborMin(site.type, site) * BUILD.frameLaborShare;
  if (site.stage === STAGE_FINISHING) return totalLaborMin(site.type, site) * (1 - BUILD.frameLaborShare);
  return 0;
}

/** ความคืบหน้าของขั้นปัจจุบัน 0..1 (done = 1) */
export function stageProgress(site) {
  if (isDone(site)) return 1;
  const total = stageTotal(site);
  return total > 0 ? Math.min(1, site.progress / total) : 0;
}

/** สิ่งที่ทำให้ site หยุดรอ : 'materials' | 'cancelled' | null */
export function blockedBy(site) {
  if (site.cancelled) return 'cancelled';
  if (WORK_BUILD_STAGES.includes(site.stage) && !materialsReady(site)) return 'materials';
  return null;
}

// ====================== ถางที่ ======================
const clearHoursOf = (w, tile, trees, rocks) => {
  const ground = w.cover[tile] === COVER_GRASS ? BUILD.clearHours.grass : BUILD.clearHours.bare;
  return trees * BUILD.clearHours.tree + rocks * BUILD.clearHours.rock + ground;
};

/** เข้าขั้น clearing : บันทึกแผนถาง (จำนวนต้นไม้/หินในช่อง ณ ตอนนี้) และนาทีรวม */
function enterClearing(w, site) {
  const span = siteSpan(w.map, site), trees = span.reduce((n, i) => n + w.trees[i], 0), rocks = span.reduce((n, i) => n + w.rocks[i], 0);
  site.stage = STAGE_CLEARING;
  site.progress = 0;
  site.clear = { trees, rocks, treesCut: 0, rocksCut: 0, total: clearHoursOf(w, site.tile, trees, rocks) * MIN_PER_HOUR };
}

/** ตัดต้นไม้/งัดหินที่ทำเสร็จตามแรงงานที่ลงไป : ต้นไม้ก่อน แล้วหิน · ของเข้า site.stock และ ledger.gathered */
function applyClearing(w, site) {
  const c = site.clear, treeMin = BUILD.clearHours.tree * MIN_PER_HOUR, rockMin = BUILD.clearHours.rock * MIN_PER_HOUR;
  const treesDone = Math.min(c.trees, Math.floor((site.progress + EPS) / treeMin));
  const rocksDone = Math.min(c.rocks, Math.floor((site.progress + EPS - c.trees * treeMin) / rockMin));
  for (; c.treesCut < treesDone; c.treesCut++) removeNature(w, site, 'trees', 'wood', NATURE.woodPerTree);
  for (; c.rocksCut < rocksDone; c.rocksCut++) removeNature(w, site, 'rocks', 'stone', NATURE.stonePerRock);
}

/** เอาของธรรมชาติออกจากช่อง 1 ชิ้น (ถ้ายังมี) แล้วเอาวัสดุเข้า stock ของ site */
function removeNature(w, site, arr, res, units) {
  const tile = siteSpan(w.map, site).find((i) => w[arr][i] > 0);
  if (tile === undefined) return;
  if (arr === 'trees') dropTree(w, tile); else w[arr][tile] -= 1;
  bump(site.stock, res, units);
  ledgerAdd(w, res, 'gathered', units);
  w.rev.nature += 1;
}

function finishClearing(w, site) {
  applyClearing(w, site);
  w.cover[site.tile] = COVER_BARE;
  w.rev.nature += 1;
}

// ====================== เครื่องสถานะของขั้น ======================
/** ใช้วัสดุของขั้นที่จบ : หักจาก stock · ledger.used */
function consume(w, site) {
  for (const [res, n] of Object.entries(stageNeed(site))) {
    const got = Math.min(n, site.stock[res] || 0);   // labor ตรวจ materialsReady ก่อนทุกก้าว : ปกติ got = n
    bump(site.stock, res, -got);
    ledgerAdd(w, res, 'used', got);
  }
}

/** อาคารเสร็จ : ล้างความต้องการ · ขอแบ่งอาชีพใหม่ · ที่พักเสร็จ = ขอจัดบ้านใหม่ (w.homesDirty · step.js) และตรวจว่าทุกคนมีเตียงแล้วหรือยัง · คอกได้สัตว์เริ่มต้น */
function onBuilt(w, site) {
  site.need = {};
  site.workers = [];
  if (w.pioneer?.order?.site === site.id) w.pioneer.order = null;   // ตัวฉันช่วยสร้างเสร็จแล้ว
  delete site.upgradeFrom;
  delete site.wrecked;   // ซ่อมหลังน้ำท่วมเสร็จแล้ว
  if (siteDef(site).campLevel) raiseCamp(w, site);
  if (site.find) ruinDone(w, site);
  w.rolesDirty = true;   // อาคารใหม่อาจต้องมีคนประจำ และช่างว่างลง : แบ่งอาชีพใหม่ทันที (step.js)
  if (siteDef(site).beds) { w.homesDirty = true; noteShelter(w); }
  clearRouteCache(w);
  if (site.type === 'pen') site.herd = PEN.startHerd;
}

/** ซากบ้าน (ต้นแบบ 5 วัน) ซ่อมหรือรื้อเสร็จ : รื้อ = ของของบ้านหลังนั้นกองที่ช่อง รอคนแบกเข้ากองกลาง */
function ruinDone(w, site) {
  const stripped = site.type === PROTO.bare, gives = stripped ? PROTO.finds[site.find].gives : {};
  for (const [res, n] of Object.entries(gives)) { bump(site.stock, res, n); ledgerAdd(w, res, 'gathered', n); }
  w.history.push({ tick: w.tick, type: stripped ? 'ruin_stripped' : 'ruin_repaired', site: site.id, find: site.find });
}

/** งานขยายแคมป์เสร็จ : แคมป์กลางขึ้นระดับ · site ขยายหายไป (ของที่เหลือขนกลับเหมือน site ที่ยกเลิก) */
function raiseCamp(w, site) {
  const hub = w.sites.find((s) => s.type === START.hub), level = siteDef(site).campLevel;
  if (hub) { hub.level = Math.max(hub.level || 1, level); hub.seen = false; }   // seen = false : เปิดหมอกใหม่ตามรัศมีมองของระดับ
  site.cancelled = true;
  w.history.push({ tick: w.tick, type: 'camp_up', level, site: hub ? hub.id : null });
  retireIfEmpty(w, site);
}

/** ขั้นปัจจุบันครบแรงงานแล้ว → เข้าขั้นถัดไป */
function completeStage(w, site) {
  if (site.stage === STAGE_CLEARING) finishClearing(w, site);
  else consume(w, site);
  site.stage = BUILD.stages[BUILD.stages.indexOf(site.stage) + 1];
  site.progress = 0;
  if (isDone(site)) onBuilt(w, site);
}

/** ช่างลงมือ `minutes` นาที (นาทีแรงงานของคนหนึ่งคน) : คืนนาทีที่ใช้จริง
 *  planned → เข้า clearing เอง · วัสดุของขั้น framing/finishing ไม่ครบ = ไม่เพิ่ม progress (I4) · ข้ามขั้นต่อได้ในการเรียกเดียว */
export function labor(w, site, minutes) {
  let left = minutes, spent = 0;
  while (left > EPS && isBuilding(site)) {
    if (site.stage === STAGE_PLANNED) { enterClearing(w, site); continue; }
    if (blockedBy(site)) break;
    const step = Math.min(left, stageTotal(site) - site.progress);
    site.progress += step;
    left -= step;
    spent += step;
    if (site.stage === STAGE_CLEARING) applyClearing(w, site);
    if (site.progress >= stageTotal(site) - EPS) completeStage(w, site);
  }
  return spent;
}

/** ช่างเข้าทำงาน : ไม่เกิน maxBuilders · ช่างคนแรกพา site จาก planned เข้า clearing · คืน true เมื่อรับได้ */
export function addWorker(w, site, personId) {
  if (!isBuilding(site)) return false;
  if (site.workers.includes(personId)) return true;
  if (site.workers.length >= BUILD.maxBuilders) return false;
  site.workers.push(personId);
  if (site.stage === STAGE_PLANNED) enterClearing(w, site);
  return true;
}
export function removeWorker(site, personId) {
  site.workers = site.workers.filter((id) => id !== personId);
}

// ====================== วัสดุ : stock / held / coming ======================
/** ฟืนคืนนี้ของแคมป์กลาง : ห้ามหยิบจากแคมป์ไปใช้ก่อสร้างหรือผลิต */
const fireKeep = (s, res) => (res === FIRE_FUEL && s.type === START.hub && !s.cancelled ? FIRE.keep : 0);
/** ของที่จองให้คนมารับได้ = stock − held (หักฟืนคืนนี้ที่แคมป์กลาง) */
export const available = (site, res) => Math.max(0, (site.stock[res] || 0) - (site.held[res] || 0) - fireKeep(site, res));

/** จองของที่ต้นทางให้คนที่กำลังเดินมารับ · ของชิ้นเดียวจองได้ครั้งเดียว · คืน true เมื่อจองได้ครบ n */
export function reserve(site, res, n) {
  if (n <= 0 || available(site, res) < n) return false;
  bump(site.held, res, n);
  return true;
}

/** ที่ว่างที่ปลายทางสำหรับของชนิดนี้ : site ก่อสร้าง = ที่ขั้นปัจจุบันยังขาด · คลัง = storageCap ที่เหลือ · ที่ทำงานที่คนประจำแบกของกลับมาวาง (yields) = outputCap ที่เหลือ · อาคารผลิตที่เสร็จ = stockTarget ที่ยังไม่ถึง · อื่น ๆ = 0 */
export function roomFor(site, res) {
  const have = (site.stock[res] || 0) + (site.coming[res] || 0);
  if (isBuilding(site)) return Math.max(0, (stageNeed(site)[res] || 0) - have);
  if (site.cancelled) return 0;
  const def = siteDef(site), cap = storageCapOf(site);
  if (def.yields && def.yields.includes(res)) return Math.max(0, outputCapOf(site) - def.yields.reduce((n, r) => n + (site.stock[r] || 0) + (site.coming[r] || 0), 0));
  if (!cap) return Math.max(0, stockTarget(site, res) - have);
  const all = sumOf(site.stock) + sumOf(site.coming), food = (site.stock.food || 0) + (site.coming.food || 0);
  const keep = res === 'food' ? Math.floor(cap * HUB.goodsShare) - (all - food) : Math.min(HUB.foodKeep, Math.floor(cap / 3)) - food;   // ที่กันไว้ให้ของอีกพวก (อาหารกับของอื่นไม่เบียดกันจนหมด)
  return Math.max(0, cap - all - Math.max(0, keep));
}

/** ที่เก็บของของคลัง : แคมป์กลางตามระดับ (HUB.levels · site.level เซฟเก่าไม่มี = 1) · คลังอื่นตาม storageCap */
/** site ที่เป็นกองไฟของหมู่บ้าน : แคมป์กลาง (K8) · กองไฟแยกของเซฟเก่าที่ยังไม่ถูกรื้อ */
export const isFireSite = (s) => s.type === START.hub || s.type === 'campfire';
export const storageCapOf = (site) => (site.type === START.hub ? HUB.levels[(site.level || 1) - 1].cap : siteDef(site).storageCap || 0);

/** จองที่ว่างที่ปลายทางให้ของที่กำลังเดินมาส่ง · เกินที่ว่าง = ปฏิเสธ */
export function reserveRoom(site, res, n) {
  if (n <= 0 || roomFor(site, res) < n) return false;
  bump(site.coming, res, n);
  return true;
}

/** ปล่อยการจอง : kind = 'held' | 'coming' (คนตายหรือเปลี่ยนงานกลางทาง) */
export function release(w, site, kind, res, n) {
  bump(site[kind], res, -Math.min(n, site[kind][res] || 0));
  retireIfEmpty(w, site);
}

/** คนมารับของที่จองไว้ : คืนจำนวนที่ได้จริง (≤ n ≤ held) · ของย้ายไปอยู่ในมือคน (carry) ledger จึงไม่เปลี่ยน */
export function take(w, site, res, n) {
  const got = Math.min(n, site.held[res] || 0, site.stock[res] || 0);
  if (got <= 0) return 0;
  bump(site.held, res, -got);
  bump(site.stock, res, -got);
  retireIfEmpty(w, site);
  return got;
}

/** คนส่งของถึงที่ : เพิ่ม stock และลดการจอง coming · คืนจำนวนที่ส่ง */
export function deliver(w, site, res, n) {
  if (n <= 0) return 0;
  bump(site.stock, res, n);
  bump(site.coming, res, -Math.min(n, site.coming[res] || 0));
  return n;
}

// ====================== อาคารผลิต : สิ่งที่ต้องมี และงานที่รออยู่ (ใบ D2) ======================
/** ค่าที่ไม่อยู่ใน gameDb : รอบผลิตของวัตถุดิบที่ขนไว้ล่วงหน้า · ชนิดคำขอขนของกองไฟ */
const INPUT_BATCH = 2, FIRE_KIND = 'fire', MEAL_KIND = 'meal';
const FIRE_FUEL = 'wood', PEN_FEED = 'food', FOOD = 'food', HIDE = 'hide';
export const STAFF_KINDS = Object.freeze(['operate', 'tend', 'craft']);

/** ใบสั่งประดิษฐ์ที่ทำที่อาคารนี้ได้ : { recipe, n } หรือ null */
const orderHere = (s) => {
  const o = s.prod.order, r = o && o.n > 0 ? RECIPES[o.recipe] : null;
  return r && r.at.includes(s.type) ? o : null;
};
const orderNeed = (s, res) => { const o = orderHere(s); return o ? (RECIPES[o.recipe].inputs[res] || 0) * o.n : 0; };

/** ของ res ที่อาคารผลิตที่เสร็จแล้วควรมีไว้ในกอง (ขนมาให้) : กองไฟ = ฟืนเต็ม FIRE.capacity · คอก = อาหารสัตว์ · เตา = inputs × INPUT_BATCH · บวกวัตถุดิบของใบสั่งประดิษฐ์ที่รออยู่ */
export function stockTarget(s, res) {
  if (s.type === 'campfire') return res === FIRE_FUEL ? FIRE.capacity : res === FOOD ? s.prod.meal || 0 : 0;
  if (needsBlanket(s)) return res === HIDE ? 1 : 0;
  if (s.type === 'pen') return res === PEN_FEED ? PEN_FEED_KEEP : 0;
  const need = (siteDef(s).inputs || {})[res] || boostIn(s)[res];
  return (need ? need * INPUT_BATCH : 0) + orderNeed(s, res);
}
const targetRes = (s) => {
  if (s.type === 'campfire') return [FIRE_FUEL, FOOD];
  if (needsBlanket(s)) return [HIDE];
  if (s.type === 'pen') return [PEN_FEED];
  const o = orderHere(s);
  return [...new Set([...Object.keys(siteDef(s).inputs || {}), ...Object.keys(boostIn(s)), ...(o ? Object.keys(RECIPES[o.recipe].inputs) : [])])];
};
/** ของเสริมที่ไม่บังคับของอาคาร (BUILDINGS[].boost.inputs) · ไม่มี = {} */
const boostIn = (s) => (siteDef(s).boost ? siteDef(s).boost.inputs : {});
const isWorking = (s) => isDone(s) && !s.cancelled;
/** บ้านที่ยังไม่มีผ้าห่มหนัง : มีเตียง ไม่ใช่คลัง/ถ้ำ (ถ้ำอุ่นอยู่แล้วด้วย warmRadius) และ site.blankets ยังเป็น 0 · ต้องการ hide 1 ผืน (ใบ D3) · Path B ไม่มีผ้าห่ม (ใช้ชุดกันหนาวแทน) */
const needsBlanket = (s) => { const d = siteDef(s); return !isPathB(s) && !!d.beds && !d.storageCap && !d.warmRadius && s.blankets === 0; };

/** บ้านที่ยังขาดผ้าห่ม นับเป็นหน่วย hide ที่ต้องกันไว้ (หักที่อยู่ในกองบ้านหรือกำลังมาแล้ว) */
const blanketGap = (w) => w.sites.reduce((n, s) => n + (isWorking(s) && needsBlanket(s) ? Math.max(0, 1 - (s.stock[HIDE] || 0) - (s.coming[HIDE] || 0)) : 0), 0);
/** hide ที่ลานฟอกหนังรับได้ : hide ในคลังและค้างตามที่ทำงานรวม หักที่ต้องกันไว้ทำผ้าห่มบ้านที่ยังขาด (ผ้าห่มก่อนหนังฟอกเสมอ) */
export const hideSpare = (w) => Math.max(0, storedOf(w, HIDE) + spareOf(w, HIDE) - blanketGap(w));
const isTannery = (s, res) => s.type === 'tannery' && res === HIDE;

/** ผลผลิตค้างที่อาคารได้สูงสุด (H11 : อาคารใหม่ตั้งเองใน BUILDINGS[].outputCap) */
export const outputCapOf = (s) => siteDef(s).outputCap ?? BUILD.outputCap;
/** ผลผลิตค้างที่เตายังไม่ถูกขนไปรวมกี่หน่วย */
const outputsHeld = (s) => Object.keys(siteDef(s).outputs || {}).reduce((n, res) => n + (s.stock[res] || 0), 0);
const hasInputs = (s) => Object.entries(siteDef(s).inputs || {}).every(([res, n]) => (s.stock[res] || 0) >= n);

/** เตา (kiln/smelter) เดินรอบผลิตได้ไหม : มีวัตถุดิบครบในกอง และ (กำลังอยู่กลางรอบ หรือผลผลิตค้างยังไม่ถึง outputCap) */
export const outputOpen = (s) => s.prod.cycle > 0 || outputsHeld(s) < outputCapOf(s);
export const canOperate = (s) => isWorking(s) && !!siteDef(s).cycleMin && hasInputs(s) && outputOpen(s);


/** ใบสั่งประดิษฐ์ที่ทำได้ตอนนี้ไหม : มีคำสั่ง · ทำที่อาคารนี้ได้ · ของใน stock ครบ */
export function craftReady(s) {
  const o = s.prod.order, r = o && RECIPES[o.recipe];
  return !!r && o.n > 0 && isWorking(s) && r.at.includes(s.type) && Object.entries(r.inputs).every(([res, n]) => available(s, res) >= n);
}

/** งานหลักของคนประจำอาคารนี้ตอนนี้ (operate | tend | null) · บ่อดิน ลานหิน (gathers) ทำเฉพาะตอนหมู่บ้านยังต้องการของนั้น (rawWanted) */
function primaryWork(w, s) {
  const def = siteDef(s);
  if (def.cycleMin) return canOperate(s) && (s.prod.cycle > 0 || gathersWanted(w, s)) ? 'operate' : null;
  if (s.type === 'farm') return cropAction(s, w) ? 'tend' : null;
  if (s.tree) return orchardAction(w, s) ? 'tend' : null;
  if (s.type === 'pen') return penWants(s) ? 'tend' : null;
  return null;
}

/** คำขอแรงงานของอาคารผลิต : หนึ่งงานหลัก + งานประดิษฐ์ถ้ามีใบสั่ง · free = slots − คนที่ถืองานที่ site (ทุกชนิด) */
function staffRequests(w) {
  const busy = new Map(), out = [];
  for (const p of w.people) if (p.job && STAFF_KINDS.includes(p.job.kind)) busy.set(p.job.site, (busy.get(p.job.site) || 0) + 1);
  for (const s of w.sites) {
    const def = siteDef(s), free = (def.slots ?? 1) - (busy.get(s.id) || 0), kind = isWorking(s) && free > 0 ? primaryWork(w, s) : null;
    if (kind) out.push({ kind, site: s.id, role: def.role, free });
    if (free > 0 && craftReady(s)) out.push({ kind: 'craft', site: s.id, role: RECIPES[s.prod.order.recipe].role, free });
  }
  return out;
}

/** ของ res ที่อาคารผลิตทั้งหมดยังขาดจาก stockTarget (ใช้ให้ forager รู้ว่าต้องเก็บเพิ่ม) */
const productionShortage = (w, res) => w.sites.reduce((n, s) => n + (isWorking(s) ? Math.max(0, stockTarget(s, res) - (s.stock[res] || 0)) : 0), 0);

// ====================== คำขอให้ agents ======================
const priorityOf = (kind) => HAUL.priority.indexOf(kind);
/** บ้านที่ชาวบ้านสร้างเอง (site.selfBuilt) อยู่ท้ายคำขอ : อาคารที่ผู้เล่นสั่งได้ช่างและของก่อนเสมอ (HOUSING ข้อ 6) · 1 = ท้าย 0 = ปกติ */
const selfBuiltIds = (w) => new Set(w.sites.filter((s) => s.selfBuilt).map((s) => s.id));
const homeFirst = (self, id) => (self.has(id) ? 0 : 1);   // ที่พักก่อนอย่างอื่น (เจ้าของเกม 2026-12-13)

function buildRequests(s) {
  const out = [];
  if (!isBuilding(s)) return out;
  for (const res of Object.keys(stageNeed(s))) {
    const n = roomFor(s, res);
    if (n > 0) out.push({ kind: 'build', res, to: s.id, n });
  }
  return out;
}

/** ของที่ควรขนออกจาก site : ถูกยกเลิก = ทั้งหมด · อาคารเสร็จที่ไม่ใช่คลัง = ส่วนที่เกิน stockTarget (ผลผลิต ของเหลือ) · คลังและขั้นก่อสร้าง = 0 */
function storeSurplus(s, res) {
  if (s.cancelled) return available(s, res);
  if (!isDone(s) || siteDef(s).storageCap) return 0;
  return Math.max(0, available(s, res) - stockTarget(s, res));
}

function storeRequests(s) {
  return Object.keys(s.stock).map((res) => ({ kind: 'store', res, from: s.id, to: null, n: storeSurplus(s, res) })).filter((r) => r.n > 0);
}

/** ขนวัตถุดิบ/ฟืนเข้าอาคารผลิตที่เสร็จแล้ว : campfire = fire · อื่น ๆ = input */
function inputRequests(w, s) {
  if (s.type === START.hub && isDone(s)) return hubFuelRequest(w, s);
  if (!isDone(s) || s.cancelled || siteDef(s).storageCap) return [];
  const room = (res) => (isTannery(s, res) ? Math.min(roomFor(s, res), hideSpare(w) - (s.coming[res] || 0)) : roomFor(s, res));
  const kindOf = (res) => (s.type !== 'campfire' ? 'input' : res === FOOD ? MEAL_KIND : FIRE_KIND);
  return targetRes(s).map((res) => ({ kind: kindOf(res), res, to: s.id, n: room(res) })).filter((r) => r.n > 0);
}

/** มีไม้ในคลังอื่น หรือค้างที่ site ยกเลิก / กระท่อมคนตัดไม้ ให้ขนมาเติมแคมป์ไหม */
const hasOtherWood = (w, hubId) => w.sites.some((x) => x.id !== hubId && ((isStorage(x) || x.cancelled) ? available(x, FIRE_FUEL) > 0 : spareAt(x, FIRE_FUEL) > 0));

/** กองไฟของแคมป์กลาง (K8) : ฟืนในแคมป์เองไม่ถึง FIRE.capacity = ขนจากคลังอื่นมาเติม (findSource ไม่หยิบจากแคมป์เอง) */
function hubFuelRequest(w, s) {
  if (!hasOtherWood(w, s.id)) return [];
  const n = Math.min(FIRE.capacity - (s.stock[FIRE_FUEL] || 0) - (s.coming[FIRE_FUEL] || 0), roomFor(s, FIRE_FUEL));
  return n > 0 ? [{ kind: FIRE_KIND, res: FIRE_FUEL, to: s.id, n }] : [];
}

/** คำขอขน : [{ kind, res, to, n, from? }] เรียงตาม HAUL.priority แล้ว id
 *  build = ขนวัสดุมาที่ site ที่ขั้นขาดอยู่ (หักของที่กำลังมาแล้ว) · fire = เติมฟืนกองไฟถึง FIRE.capacity · input = ขนวัตถุดิบเข้าอาคารผลิต/อาหารเข้าคอก
 *  store = ขนของค้างจาก site ที่ถูกยกเลิก (หรือผลผลิตและของเกินจากอาคารเสร็จ) กลับคลัง */
export function haulRequests(w) {
  const reqs = [];
  for (const s of w.sites) reqs.push(...buildRequests(s), ...inputRequests(w, s), ...storeRequests(s));
  const key = (r) => (r.to ?? r.from), self = selfBuiltIds(w);
  return reqs.sort((a, b) => priorityOf(a.kind) - priorityOf(b.kind) || homeFirst(self, key(a)) - homeFirst(self, key(b)) || key(a) - key(b) || a.res.localeCompare(b.res));
}

/** คำขอแรงงาน : [{ kind, site, role, free }] · clear = site ที่ยังไม่เริ่ม/กำลังถางที่ · build = ขั้น framing/finishing ที่วัสดุครบ (ไม่ครบ = ไม่ขอช่าง)
 *  free = ที่ว่างสำหรับช่างอีกกี่คน · operate / tend / craft = งานของคนประจำอาคารผลิต (role = อาชีพประจำ) · free = slots − คนที่ถืองานที่ site นั้นอยู่ */
export function workRequests(w) {
  const reqs = [];
  for (const s of w.sites) {
    if (!isBuilding(s)) continue;
    const free = BUILD.maxBuilders - s.workers.length;
    if (free <= 0) continue;
    if (s.stage === STAGE_PLANNED || s.stage === STAGE_CLEARING) reqs.push({ kind: 'clear', site: s.id, role: 'builder', free });
    else if (!blockedBy(s)) reqs.push({ kind: 'build', site: s.id, role: 'builder', free });
  }
  reqs.push(...staffRequests(w));
  const self = selfBuiltIds(w);
  return reqs.sort((a, b) => homeFirst(self, a.site) - homeFirst(self, b.site) || a.site - b.site);
}

/** ใกล้ที่สุดตามเส้นทางเดินจริงจาก nearTile ในหมู่ cands : เรียงด้วยระยะเส้นตรง (hexDist) ก่อน แล้วหาเส้นทางเฉพาะตัวที่ไปถึงได้ไม่เกิน PATH_CANDIDATES ตัว
 *  หยุดเมื่อระยะเส้นตรงของตัวถัดไปไม่น้อยกว่าเส้นทางที่ดีที่สุดแล้ว (เส้นทางไม่มีทางสั้นกว่าเส้นตรง) · ไม่มีที่ไปถึงได้ = null */
function nearestByRoute(w, nearTile, cands) {
  const from = w.map.tiles[nearTile];
  const ranked = cands.map((s) => ({ s, d: hexDist(from, w.map.tiles[s.tile]) })).sort((a, b) => a.d - b.d || a.s.id - b.s.id);
  let best = null, bestLen = Infinity, tried = 0;
  for (const { s, d } of ranked) {
    if (d >= bestLen || tried >= PATH_CANDIDATES) break;
    const stand = workTile(w, s), route = stand === null ? null : findRoute(w, nearTile, stand);
    if (!route) continue;
    tried += 1;
    if (route.length < bestLen) { best = s; bestLen = route.length; }
  }
  return best;
}

const isStorage = (s) => isDone(s) && !!siteDef(s).storageCap;

/** ผลผลิตที่ที่ทำงานหยิบไปได้ (ของในกอง − ที่จอง − ที่อาคารต้องเก็บไว้ใช้เอง) · ไม่ใช่ที่ทำงานที่มีผลผลิต = 0 */
export function spareAt(s, res) {
  const def = siteDef(s), makes = (def.yields || []).includes(res) || res in (def.outputs || {});
  return makes && isWorking(s) && !def.storageCap ? Math.max(0, available(s, res) - stockTarget(s, res)) : 0;
}
/** ผลผลิตชนิด res ที่ค้างอยู่ตามที่ทำงานทั้งหมู่บ้าน (ยังไม่ถูกขนเข้าคลัง) */
export const spareOf = (w, res) => w.sites.reduce((n, s) => n + spareAt(s, res), 0);

/** site ที่มีของชนิด res ว่าง (stock − held ≥ n) ใกล้ช่อง nearTile ที่สุดตามเส้นทางเดิน : คลังที่เสร็จแล้ว หรือ site ที่ถูกยกเลิก
 *  ไม่มี = ที่ทำงานที่มีผลผลิตค้าง (คัมภีร์ 13 "เส้นทางของ" ข้อยกเว้น : หยิบจากที่ทำงานที่ใกล้ที่สุดเมื่อคลังกลางไม่มี) · exclude = id ของปลายทาง (ไม่หยิบจากตัวเอง) · ไปไม่ถึง = null */
export function findSource(w, res, nearTile, n = 1, exclude = null) {
  const stored = nearestByRoute(w, nearTile, w.sites.filter((s) => (isStorage(s) || s.cancelled) && s.id !== exclude && available(s, res) >= n));
  return stored || nearestByRoute(w, nearTile, w.sites.filter((s) => s.id !== exclude && spareAt(s, res) >= n));
}

/** คลังที่เสร็จแล้วและมีที่ว่างรับของชนิด res อย่างน้อย n ใกล้ช่อง nearTile ที่สุดตามเส้นทางเดิน · ไม่มี = null */
export function findSink(w, res, nearTile, n = 1) {
  return nearestByRoute(w, nearTile, w.sites.filter((s) => isStorage(s) && !s.cancelled && roomFor(s, res) >= n));
}

// ====================== เก็บจากธรรมชาติ (ใบ D1) ======================
/** ชนิดของธรรมชาติที่หมดได้ : array ใน world · ที่เก็บไม้/หินที่เหลือของชิ้นที่กำลังเก็บ (w.nature) · หน่วยต่อชิ้น */
const NATURE_SRC = {
  tree: { arr: 'trees', left: 'woodLeft', per: NATURE.woodPerTree },
  rock: { arr: 'rocks', left: 'stoneLeft', per: NATURE.stonePerRock },
};
/** เป้าอาหารสำรองของฤดูนี้ (วัน · FOOD_STOCK) : ฤดูฝนตุนเพิ่มก่อนหนาว */
const PREWINTER_SEASON = 'rain';
const foodTargetDays = (w) => (clockOf(w).season === PREWINTER_SEASON ? FOOD_STOCK.rainDays : FOOD_STOCK.targetDays);
const RESERVE = FORAGE_RESERVE, SALT = 'salt';
/** มีช่องเกลือที่เห็นแล้วและเดินถึงจากจุดเริ่มไหม (ไม่งั้นไม่นับเกลือเป็นของที่ต้องเก็บ : โควตาอาชีพจะเพี้ยน) */
function saltReachable(w) {
  const reach = reachFromStart(w), supply = supplyReader(w, SALT);
  return w.map.tiles.some((t) => reach[t.idx] === 1 && supply(t) > 0);
}
const SITE_RES = ['wood', 'stone', 'clay'];

/** สถานะธรรมชาติที่เปลี่ยนได้นอก typed array (สร้างเมื่อใช้ครั้งแรก · JSON ล้วน) : woodLeft/stoneLeft = ไม้/หินที่เหลือของชิ้นที่กำลังเก็บ (ไม่มี = เต็มชิ้น) · regrow = ช่อง → วันที่ตัดล่าสุด */
export function natureOf(w) {
  if (!w.nature) w.nature = { woodLeft: {}, stoneLeft: {}, regrow: {} };
  return w.nature;
}

/** หน่วยที่ได้ต่อเที่ยวของ res ในฤดูนี้ (อาหารคูณ seasonMult ของ GATHER · อย่างน้อย 1) */
export function gatherUnits(w, res) {
  const g = GATHER[res], mult = g.seasonMult ? g.seasonMult[clockOf(w).season] : 1;
  return Math.max(1, Math.round(g.units * mult));
}

const hasDone = (w, type) => w.sites.some((s) => s.type === type && isDone(s));


/** อาหารป่าของ Path B มีจำกัดต่อช่อง (w.forage · งอกคืนช้า life.js dailyForage) */
const wildFood = (w, res) => res === FOOD && isPathB(w);
/** ช่องอยู่ในระยะเก็บอาหารป่ารอบแคมป์ไหม (PATH_B.forage.reach · ไกลกว่านี้ไปกลับไม่คุ้มวัน) · โหมดเดิมและของอื่น = ทั้งแผนที่ (null) */
const forageCenter = (w) => w.map.tiles[(w.sites.find((s) => s.type === START.hub) || { tile: w.map.start.idx }).tile];
export function forageRange(w, res) {
  if (!wildFood(w, res)) return null;
  const center = forageCenter(w);
  return (t) => hexDist(t, center) <= PATH_B.forage.reach;
}
/** อาหารป่าที่ยังเหลือให้เก็บรอบแคมป์ (ช่องที่เห็นและเดินถึง) · โหมดเดิม = Infinity */
function wildFoodLeft(w) {
  if (!isPathB(w)) return Infinity;
  const supply = supplyReader(w, FOOD), reach = reachFromStart(w);
  return tilesWithin(w.map, forageCenter(w), PATH_B.forage.reach).reduce((n, t) => (reach[t.idx] ? n + supply(t) : n), 0);
}
/** ตัวอ่านของ res ที่ช่องหนึ่งยังเก็บได้กี่หน่วย (Infinity = ไม่หมด) · ตรวจเงื่อนไข "ต้องมีเตาก่อน" ครั้งเดียวแล้วใช้ซ้ำกับหลายช่อง (ลูปทั้งแผนที่) */
export function supplyReader(w, res) {
  if (wildFood(w, res)) return (t) => (w.vis[t.idx] === 1 && !hasSite(w, t) ? w.forage[t.idx] : 0);
  const g = GATHER[res], src = NATURE_SRC[g.from], gated = !!g.needs && !hasDone(w, g.needs);
  return (t) => {
    if (gated || w.vis[t.idx] !== 1) return 0;
    if (src && w[src.arr][t.idx] > 0) {
      const left = natureOf(w)[src.left][t.idx] ?? src.per;
      return (w[src.arr][t.idx] - 1) * src.per + left;
    }
    return g.tiles && g.tiles.includes(t.type) ? Infinity : 0;
  };
}

/** ของ res ที่ช่องนี้ยังเก็บได้กี่หน่วย (Infinity = ไม่หมด) · ไม่รวมช่องมีอาคาร หมอก และสิ่งที่ต้องมีเตาก่อน */
export const supplyAt = (w, res, t) => supplyReader(w, res)(t);

/** เอาของ res ออกจากธรรมชาติที่ช่อง tile ได้ไม่เกิน n หน่วย : ลด trees/rocks · จดเวลาตัดต้นไม้ (เริ่มนับงอก) · ledger.gathered · คืนจำนวนที่ได้ */
export function takeFromNature(w, res, tile, n) {
  if (wildFood(w, res)) return takeWildFood(w, tile, n);
  const src = NATURE_SRC[GATHER[res].from], nat = natureOf(w);
  let got = 0;
  while (src && got < n && w[src.arr][tile] > 0) {
    const left = nat[src.left][tile] ?? src.per, take = Math.min(n - got, left);
    got += take;
    if (left - take > 0) nat[src.left][tile] = left - take;
    else { delete nat[src.left][tile]; if (src.arr === 'trees') { dropTree(w, tile); addStump(w, tile); } else w[src.arr][tile] -= 1; }
    if (src.arr === 'trees') nat.regrow[tile] = clockOf(w).dayIndex;
    w.rev.nature += 1;
  }
  if (!src || got === 0) got = supplyAt(w, res, w.map.tiles[tile]) === Infinity ? n : 0;
  ledgerAdd(w, res, 'gathered', got);
  return got;
}

function takeWildFood(w, tile, n) {
  const got = Math.min(n, w.forage[tile]);
  w.forage[tile] -= got;
  ledgerAdd(w, FOOD, 'gathered', got);
  return got;
}

// ====================== ความต้องการของที่ต้องเก็บ ======================
const storages = (w) => w.sites.filter((s) => isStorage(s) && !s.cancelled);
/** สถานะคลังของหมู่บ้าน : แคมป์กลาง ระดับ ระดับถัดไป (null = เต็มขั้น) งานขยายที่ค้าง และสัดส่วนของเต็มรวมทุกคลัง */
export function campInfo(w) {
  const hub = w.sites.find((s) => s.type === START.hub) || null, level = hub ? hub.level || 1 : 1;
  const all = storages(w), cap = all.reduce((n, s) => n + storageCapOf(s), 0), held = all.reduce((n, s) => n + sumOf(s.stock), 0);
  const upgrading = w.sites.find((s) => !s.cancelled && siteDef(s).campLevel && !isDone(s)) || null;
  return { hub, level, next: HUB.levels[level] || null, upgrading, cap, held, fill: cap > 0 ? held / cap : 1 };
}
/** ที่ว่างรวมทุกคลังสำหรับของ res · ของ res ที่คนขนหยิบไปส่งที่อื่นได้ทั้งหมู่บ้าน (คลัง site ที่ยกเลิก และผลผลิตค้างที่ทำงาน · ไม่นับ exclude) */
export const storeRoom = (w, res) => storages(w).reduce((n, s) => n + roomFor(s, res), 0);
export const haulStock = (w, res, exclude) => w.sites.reduce((n, s) => n + (s.id === exclude ? 0 : isStorage(s) || s.cancelled ? available(s, res) : spareAt(s, res)), 0);
export const storedOf = (w, res) => storages(w).reduce((n, s) => n + (s.stock[res] || 0), 0);
const fireKeepOf = (w, res) => storages(w).reduce((n, s) => n + fireKeep(s, res), 0);
const usableStoredOf = (w, res) => storages(w).reduce((n, s) => n + Math.max(0, (s.stock[res] || 0) - fireKeep(s, res)), 0);

/** หยิบของ res ออกจาก site ที่ไม่ถูกจอง (stock − held) ได้ไม่เกิน n แล้วลง ledger[key] (eaten | used) · คืนจำนวนที่ได้ (ใบ D3) */
export function consumeAt(w, site, res, n, key) {
  const got = Math.min(n, available(site, res));
  if (got > 0) ledgerBump(w, site, res, -got, key);
  return got;
}

/** หยิบของ res จากคลังที่เสร็จแล้ว เริ่มจากคลังที่ใกล้ช่อง nearTile (ระยะเส้นตรง) · ใช้กับมื้ออาหารที่ไม่มีกองไฟและสมุนไพรของหมอยา · คืนจำนวนที่ได้ */
export function consumeStored(w, res, n, nearTile, key) {
  const from = w.map.tiles[nearTile], list = storages(w).sort((a, b) => hexDist(from, w.map.tiles[a.tile]) - hexDist(from, w.map.tiles[b.tile]) || a.id - b.id);
  let got = 0;
  for (const s of list) got += consumeAt(w, s, res, n - got, key);
  return got;
}
/** ของ res ที่คนกำลังเก็บ/แบกมาอยู่แล้ว (งาน gather ที่ยังไม่เสร็จ + ที่แบกอยู่) */
const inflightOf = (w, res) => w.people.reduce((n, p) => n + (p.job && p.job.kind === 'gather' && p.job.res === res ? p.job.n : 0) + (p.carry && p.carry.res === res ? p.carry.n : 0), 0);

/** ของ res ที่ site ที่กำลังสร้างยังขาด (ราคา − ของที่ใช้ไปแล้วของขั้นก่อน − stock ที่หน้างาน) + ที่อาคารผลิตที่เสร็จแล้วยังขาด */
function siteShortage(w, res) {
  let sum = 0;
  for (const s of w.sites.filter(isBuilding)) {
    const cost = siteDef(s).cost[res] || 0, past = BUILD.stages.indexOf(s.stage) > BUILD.stages.indexOf(STAGE_FRAMING);
    sum += Math.max(0, cost - (past ? Math.ceil(cost * BUILD.frameShare) : 0) - (s.stock[res] || 0));
  }
  return sum + productionShortage(w, res);
}

/** ของ res ที่ยังต้องผลิตเพิ่ม (ไซต์และเตาขาด + ฟืนกันคืนนี้ + STOCKPILE − ในคลัง − ค้างตามที่ทำงาน − กำลังแบกมา) · คนตัดไม้ บ่อดิน ลานหินทำเฉพาะตอน > 0 */
export const rawWanted = (w, res) => Math.max(0, siteShortage(w, res) + fireKeepOf(w, res) + (STOCKPILE[res] || 0) - storedOf(w, res) - spareOf(w, res) - inflightOf(w, res));
/** อาคารผลิตนี้ควรทำต่อไหม : บ่อดิน ลานหิน (gathers) = หมู่บ้านยังต้องการของ (rawWanted) · มี keep (เตาเผา) = ของในคลัง + ค้างที่ทำงานยังไม่ถึง keep · อื่น ๆ = ทำเสมอ */
const gathersWanted = (w, s) => {
  const def = siteDef(s);
  if (def.mines) { const v = mineVein(w, s); return !!v && rawWanted(w, v.res) > 0; }   // เหมือง : สายยังเหลือและเตาหลอมยังต้องการแร่ชนิดนั้น
  if (def.keep) return Object.entries(def.keep).some(([res, n]) => storedOf(w, res) + spareOf(w, res) < n);
  return !def.gathers || Object.keys(def.outputs).some((res) => rawWanted(w, res) > 0);
};

/** อาหารในคลัง + ที่กำลังเก็บมา พอกี่วัน (ต่อหัว) */
const foodDays = (w) => (storedOf(w, FOOD) + inflightOf(w, FOOD)) / Math.max(1, w.people.length);
export const foodUrgent = (w) => foodDays(w) < FOOD_STOCK.urgentDays;
/** อาหารล้น : เกินเป้าของฤดูไป surplusDays วัน · หรือถึงเป้าแล้วและคลังรวมใกล้เต็ม (HUB.warnAt) · นโยบายที่เน้นอาหาร = ผู้เล่นสั่งตุน ไม่นับว่าล้น */
export function foodPlenty(w) {
  if (POLICIES[w.policy].weights.food > 1) return false;
  const over = foodDays(w) - foodTargetDays(w);
  return over >= FOOD_STOCK.surplusDays || (over >= 0 && campInfo(w).fill >= HUB.warnAt);
}
/** ผลผลิตที่คนประจำแบกกลับมา (yields) ยังต้องการไหม : อาหาร = ยังไม่ล้น · ไม้ หนัง = หมู่บ้านยังขาด (หนัง : ผ้าห่ม ลานฟอกหนัง) */
const yieldWanted = (w, res) => (res === FOOD ? !foodPlenty(w) : rawWanted(w, res) > 0);
/** กระท่อมที่ยังล่าตอนอาหารล้น (เอาหนัง) : หลังแรกหลังเดียวของชนิดนั้น */
const firstOfType = (w, s) => w.sites.find((x) => x.type === s.type && isWorking(x)) === s;

/** สิ่งที่ forager ควรเก็บ : { order: [res เรียงตามความเร่ง], trips } · กฎ : (1) อาหารเหลือ < FOOD_STOCK.urgentDays วัน → อาหารก่อน (2) ของที่ site ก่อสร้างยังขาด (ไม้ หิน ดิน) มากสุดก่อน (3) อาหารถึงเป้าของฤดู (foodTargetDays) (4) สำรองไม้/สมุนไพร
 *  ความขาด = ที่ต้องมี − ของในคลัง − ที่กำลังเก็บ · trips = จำนวนเที่ยวที่ยังต้องเก็บ (แต่ละชนิดไม่เกินที่ว่างที่คลังรับชนิดนั้นได้) ใช้ตั้งโควตาอาชีพ */
export function forageNeeds(w) {
  const pop = Math.max(1, w.people.length), extra = { ...RESERVE, [FOOD]: pop * foodTargetDays(w) };
  const deficit = (res, more = 0) => siteShortage(w, res) + fireKeepOf(w, res) + more - storedOf(w, res) - spareOf(w, res) - inflightOf(w, res);
  const wild = wildFoodLeft(w), gatherable = (res, n) => (res === FOOD ? Math.min(n, wild) : n);
  const sites = SITE_RES.filter((r) => deficit(r) > 0).sort((a, b) => deficit(b) - deficit(a) || SITE_RES.indexOf(a) - SITE_RES.indexOf(b));
  const urgent = foodUrgent(w) ? [FOOD] : [];
  const all = [...urgent, ...sites, FOOD, ...Object.keys(RESERVE).filter((r) => r !== SALT || saltReachable(w))];
  const order = all.filter((r, i) => all.indexOf(r) === i && gatherable(r, deficit(r, extra[r] || 0)) > 0);
  const room = Object.fromEntries(order.map((r) => [r, storeRoom(w, r)]));
  const raw = order.reduce((n, r) => n + Math.ceil(Math.min(room[r], gatherable(r, deficit(r, extra[r] || 0))) / GATHER[r].units), 0);
  return { order, trips: Math.min(raw, Math.ceil(Math.max(0, ...Object.values(room)) / GATHER[FOOD].units)), foodShort: deficit(FOOD, pop * FOOD_STOCK.targetDays) > 0 };
}

// ====================== งานผลิต (ย้ายจาก production.js · DESIGN 7) ======================
// รอบผลิตเตา · กองไฟ · ประดิษฐ์ตาม RECIPES · ความต้องการคนประจำ · ความคืบหน้าเดินเฉพาะตอนมีคนยืนทำ (I4) · ผลผลิตและวัตถุดิบลง ledger เสมอ (I1) · แปลงปลูกและคอกสัตว์อยู่ที่ fields.js
/** อาชีพประจำที่ใบ D2 ลงมือได้ เรียงตามลำดับที่เติมก่อน (อาหารก่อน) · ยามและนักสำรวจ (ใบ E3) ทำงานตาม agents.js */
const STAFF_ORDER = Object.freeze(['farmer', 'herder', 'woodcutter', 'forester', 'hunter', 'fisher', 'digger', 'potter', 'warrior', 'smoker', 'salter', 'tanner', 'charburner', 'prospector', 'miner', 'smith', 'scout', 'healer']);
const FUEL = 'wood';

/** เพิ่ม/หักของใน stock แล้วลง ledger[key] ตามจำนวนที่เปลี่ยนจริง (หักได้ไม่เกินที่มี · I1) */
export const ledgerBump = (w, s, res, n, key) => {
  const d = n < 0 ? -Math.min(-n, s.stock[res] || 0) : n;
  bump(s.stock, res, d);
  ledgerAdd(w, res, key, Math.abs(d));
};

// ====================== เตา : รอบผลิต ======================
function finishCycle(w, s, def) {
  for (const [res, n] of Object.entries(def.inputs)) ledgerBump(w, s, res, -n, 'used');
  if (def.mines) { mineCycle(w, s); s.prod.cycle = 0; return; }
  for (const [res, n] of Object.entries(def.outputs)) ledgerBump(w, s, res, n, def.gathers ? 'gathered' : 'made');
  if (def.boost) applyBoost(w, s, def.boost);
  s.prod.cycle = 0;
}
/** ของเสริมครบในกอง (ไม่นับที่ถูกจอง) = ใช้ไปแล้วได้ผลผลิตเพิ่ม · ไม่ครบ = ข้าม */
function applyBoost(w, s, boost) {
  if (!Object.entries(boost.inputs).every(([res, n]) => available(s, res) >= n)) return;
  for (const [res, n] of Object.entries(boost.inputs)) ledgerBump(w, s, res, -n, 'used');
  for (const [res, n] of Object.entries(boost.outputs)) ledgerBump(w, s, res, n, 'made');
}

/** คนประจำลงมือ `minutes` นาทีแรงงาน : วัตถุดิบไม่ครบ/ผลผลิตค้างเต็ม = ไม่คืบ · คืนนาทีที่ใช้จริง · ข้ามรอบต่อได้ในการเรียกเดียว */
export function operateStep(w, s, minutes) {
  const def = siteDef(s);
  let left = minutes, spent = 0;
  while (left > EPS && canOperate(s) && (s.prod.cycle > 0 || gathersWanted(w, s))) {   // บ่อดิน ลานหิน เตาเผา : ของพอแล้วหยุดหลังจบรอบ
    const step = Math.min(left, def.cycleMin - s.prod.cycle);
    s.prod.cycle += step;
    left -= step;
    spent += step;
    if (s.prod.cycle >= def.cycleMin - EPS) finishCycle(w, s, def);
  }
  return spent;
}

// ====================== ประดิษฐ์ ======================
/** ประดิษฐ์ตามใบสั่ง `s.prod.order` : ครบ hours แล้วหักวัตถุดิบ ได้ของ 1 ชิ้น (ลง made) · คืนนาทีที่ใช้จริง */
export function craftStep(w, s, minutes) {
  const order = s.prod.order, recipe = order && RECIPES[order.recipe];
  if (!recipe || order.n <= 0) return 0;
  if (!Object.entries(recipe.inputs).every(([res, n]) => (s.stock[res] || 0) >= n)) return 0;   // วัตถุดิบไม่ครบ = ไม่ลงมือ (I1 · I4)
  const total = recipe.hours * MIN_PER_HOUR, step = Math.min(minutes, total - s.prod.craft);
  s.prod.craft += step;
  if (s.prod.craft < total - EPS) return step;
  for (const [res, n] of Object.entries(recipe.inputs)) ledgerBump(w, s, res, -n, 'used');
  ledgerBump(w, s, order.recipe, 1, 'made');
  s.prod.craft = 0;
  order.n -= 1;
  if (order.n <= 0) s.prod.order = null;
  return step;
}

// ====================== กองไฟ ======================
/** กองไฟนี้มีฟืนให้ติดคืนนี้ : มีท่อนใน stock หรือท่อนที่ไหม้ค้างอยู่ */
export const fireHasFuel = (s) => (s.stock[FUEL] || 0) > 0 || s.prod.burn > EPS;
/** เผา 1 tick : ท่อนฟืนหนึ่งท่อนไหม้ได้ 1 ÷ burnPerDay วัน · ท่อนหมดแล้วหยิบจาก stock ของกองไฟ (ลง used) · ไม่มีท่อน = ดับ
 *  กลางวัน (dark = false) พักไฟ : ดับ ไม่ไหม้ ไม่หยิบฟืน · ท่อนที่ไหม้ค้างเก็บไว้ต่อตอนมืด */
function burn(w, s, rate, dark) {
  const p = s.prod;
  if (!dark) { s.lit = false; return; }
  if (p.burn <= EPS && (s.stock[FUEL] || 0) > 0) {
    ledgerBump(w, s, FUEL, -1, 'used');
    p.burn = 1;
  }
  s.lit = p.burn > EPS;
  if (s.lit) p.burn -= rate;
}

/** เผาฟืนของกองไฟทุกกองที่เสร็จแล้ว (เรียกทุก tick หลังคนทำงาน) · ติดเฉพาะช่วงมืด */
export function stepFires(w) {
  const c = clockOf(w), rate = FIRE.burnPerDay[c.season] / GAME_META.ticksPerDay, dark = isDark(c.minute);
  for (const s of w.sites) if (isFireSite(s) && isDone(s) && !s.cancelled) burn(w, s, rate, dark);
}

// ====================== คนประจำอาคาร ======================
/** วัตถุดิบของเตานี้หาได้ครบในหมู่บ้านไหม (ในกอง + กำลังมา + ในคลัง) */
function inputsReachable(w, s) {
  return Object.entries(siteDef(s).inputs).every(([res, n]) => (s.stock[res] || 0) + (s.coming[res] || 0) + (isTannery(s, res) ? hideSpare(w) : usableStoredOf(w, res)) >= n);
}

/** Path B : จำนวนแหล่งที่คนของที่ทำงานนี้ไปได้ตอนนี้ (แหล่งละคน · เดินถึงได้) · เพิงตกปลา = จุดปลาที่เห็นและยังมีปลา (ฤดูน้ำหลากตกไม่ได้ = 0) · กระท่อมนายพราน = ฝูงกวางในรัศมี · กระท่อมคนตัดไม้ = 0 เมื่อไม่เหลือไม้ให้ทำ (woodNear) ไม่งั้น Infinity · อาคารอื่นและโหมดเดิม = Infinity */
export const PREY_ROLES = Object.freeze(['hunter', 'fisher', 'woodcutter']);
export function preyNear(w, s) {
  const def = siteDef(s), home = w.map.tiles[s.tile];
  if (!isPathB(w) || !w.wild || !PREY_ROLES.includes(def.role)) return Infinity;
  if (def.role === 'woodcutter') return woodNear(w, s) ? Infinity : 0;
  const reach = reachFromStart(w), shore = (at) => [0, 1, 2, 3, 4, 5].some((e) => { const n = neighbor(w.map, w.map.tiles[at], e); return n && reach[n.idx] && isWalkable(w, n); });
  const near = (at) => hexDist(home, w.map.tiles[at]) <= def.workRadius && (!(s.zone && s.zone.length) || s.zone.includes(at));
  if (def.role === 'hunter') return w.wild.herds.filter((h) => h.members.some((m) => near(m.at) && reach[m.at])).length;
  return SEASONS[clockOf(w).seasonIndex].hazard === FISHING.stopHazard ? 0 : w.wild.fish.filter((f) => w.vis[f.tile] === 1 && f.fish > 0 && near(f.tile) && shore(f.tile)).length;
}

/** อาคารนี้ต้องมีคนประจำวันนี้ไหม : กองไฟ = มีผู้สูงอายุหรือมีคนป่วย · แปลง = เสมอ · คอก = มีสัตว์ · เตา = ผลผลิตยังไม่ค้างเต็มและหาวัตถุดิบได้ครบ (บ่อดิน ลานหิน = หมู่บ้านยังต้องการของ)
 *  ที่ทำงานที่แบกของกลับมาวาง (yields) = ยังมีที่วางและของนั้นยังต้องการ (yieldWanted · อาหารล้น = พักคนตกปลา นายพรานเหลือหลังเดียวเมื่อยังขาดหนัง) · โรงตีอาวุธ = เฉพาะใบสั่ง (นับในใบสั่งแล้ว) */
function needsStaff(w, s) {
  const def = siteDef(s);
  if (!def.role || !STAFF_ORDER.includes(def.role) || def.staffOnOrder) return false;
  if (def.cycleMin) return outputOpen(s) && inputsReachable(w, s) && gathersWanted(w, s);
  if (def.keepTrees) return treesNear(w, s) < def.keepTrees || zoneRoom(w, s);
  if (def.prospects) return prospectWanted(w, s);
  if (def.yields) return preyNear(w, s) > 0 && def.yields.some((res) => roomFor(s, res) > 0 && yieldWanted(w, res)) && (!def.yields.includes(FOOD) || !foodPlenty(w) || firstOfType(w, s));
  if (isFireSite(s)) return w.people.some((p) => lifeStageOf(w, p) === 'elder' || p.hp < LIFE_STAGES[lifeStageOf(w, p)].hp * PATIENT_BELOW);
  return s.type === 'pen' ? s.herd > 0 : s.ruin ? !!s.tree : true;
}

/** ลำดับเติมคนประจำ : อาชีพที่ผลิตของที่งานก่อสร้างรออยู่ (ช่างฟอกหนังเมื่อเตาหลอมรอหนังฟอก) และนักหาแร่ (ด่าน 2 ขึ้นไปและยังมีแร่ที่ต้องหา) ขึ้นมาก่อนอาชีพช่างและเตา (หลังอาชีพอาหาร) */
const PROSPECT_STAGE = 2, PROSPECT_AFTER = 'fisher';
export function urgentRoles(w) {
  const urgent = constructionWaits(w).map((x) => producerOf(x.res, w)).filter(Boolean).map((b) => b.role);
  if (w.stage >= PROSPECT_STAGE && !isBuildingRetired(w, 'prospector') && oreToFind(w).length) urgent.push('prospector');
  return STAFF_ORDER.filter((r) => urgent.includes(r));
}
export function staffOrder(w) {
  const urgent = urgentRoles(w);
  if (!urgent.length) return STAFF_ORDER;
  const rest = STAFF_ORDER.filter((r) => !urgent.includes(r)), at = rest.indexOf(PROSPECT_AFTER) + 1;
  return [...rest.slice(0, at), ...STAFF_ORDER.filter((r) => urgent.includes(r)), ...rest.slice(at)];
}

/** อาคารที่ผลิต res (outputs หรือ yields · มีคนประจำ) · ไม่มี = null */
export const producerOf = (res, w = null) => bldgListOf(w).find((b) => b.role && ((b.outputs && res in b.outputs) || (b.yields && b.yields.includes(res)))) || null;
const roleHeld = (w, role) => w.people.some((p) => p.role === role);

/** ของที่งานก่อสร้างรออยู่และคลังไม่มีพอ : [{ site, res, n, why, building }] · why = 'unstaffed' (มีอาคารผลิตแต่ไม่มีคนประจำ) | 'no_producer' (ยังไม่มีอาคารผลิต และคนเก็บของป่าเก็บไม่ได้) | null (รอขน/รอเก็บ)
 *  ใช้บอกผู้เล่นในการ์ดและคำเตือน และให้ staffOrder ดันอาชีพที่ผลิตของนั้นขึ้นก่อน */
export function constructionWaits(w) {
  const out = [];
  for (const s of w.sites.filter((x) => isBuilding(x) && !x.cancelled)) {
    const past = BUILD.stages.indexOf(s.stage) > BUILD.stages.indexOf(STAGE_FRAMING);
    for (const [res, cost] of Object.entries(siteDef(s).cost)) {
      const n = Math.max(0, cost - (past ? Math.ceil(cost * BUILD.frameShare) : 0) - (s.stock[res] || 0) - (s.coming[res] || 0));
      if (n > 0 && usableStoredOf(w, res) < n) out.push({ site: s.id, res, n, ...waitReason(w, res) });
    }
  }
  return out;
}
function waitReason(w, res) {
  const b = producerOf(res, w);
  if (!b) return { why: null, building: null };
  if (w.sites.some((s) => s.type === b.id && isDone(s) && !s.cancelled)) return { why: roleHeld(w, b.role) ? null : 'unstaffed', building: b.id };
  return { why: GATHER[res] ? null : 'no_producer', building: b.id };
}

/** อาคารที่ต้องมีคนประจำแต่ไม่มีใครถืออาชีพนั้นเลย (ผู้ใหญ่ไม่พอ) : [{ role, site }] หนึ่งแถวต่ออาชีพ · site = หลังแรก */
export function unstaffedSites(w) {
  if (w.tick <= tickOfMinute(WAKE_MINUTE) && w.people.every((p) => p.role === null)) return [];
  const out = new Map();
  for (const s of w.sites) {
    const def = siteDef(s);
    if (!isDone(s) || s.cancelled || !def.role || out.has(def.role) || roleHeld(w, def.role) || !needsStaff(w, s)) continue;
    out.set(def.role, { role: def.role, site: s.id });
  }
  return [...out.values()];
}
/** กระท่อมนักหาแร่ที่เคาะครบเขต/รัศมีแล้วแต่แร่ยังหาไม่ครบ (ไม่มีช่องให้เคาะหรือตีนผาให้ส่องเหลือ) */
export const prospectDone = (w, s) => !!siteDef(s).prospects && isDone(s) && !s.cancelled && oreToFind(w).length > 0 && !prospectWanted(w, s);
/** อาคารนี้ต้องมีคนประจำแต่ไม่มีใครถืออาชีพนั้น */
export const lacksHands = (w, s) => { const def = siteDef(s); return isDone(s) && !s.cancelled && !!def.role && !roleHeld(w, def.role) && needsStaff(w, s); };

/** ไร่ของบ้านที่แปลง s สังกัด ใช้ชาวไร่เกินคนแรกอีกกี่คน */
function moreFarmers(w, s) {
  const home = isPathB(w) && s.home != null ? w.sites.find((h) => h.id === s.home) : null;
  return home ? fieldSizeOf(home).hands - 1 + (home.orchard ? TOWN.orchard.sizes[home.orchard].hands : 0) : 0;
}
/** คนประจำที่ต้องมีเช้านี้ : [[role, first, extra]] เรียงตาม STAFF_ORDER · first = คนแรกของแต่ละอาคาร (และใบสั่งประดิษฐ์ที่รออยู่ คนละ 1) · extra = slots ที่เหลือ
 *  agents.js เติม first ของทุกอาชีพก่อน แล้วค่อยเติม extra (หมู่บ้านคนน้อยได้คนประจำครบทุกอาคารก่อนอาคารใดอาคารหนึ่งได้เต็ม slots) */
export function staffNeeds(w) {
  const first = {}, extra = {}, farmHomes = new Set();
  for (const s of w.sites) {
    if (!isDone(s) || s.cancelled || (s.tree && s.home != null)) continue;   // สวนส้ม : ชาวไร่ของบ้านเพาะปลูกดูแล
    if (s.type === 'farm') { if (needsStaff(w, s) && !farmHomes.has(s.home)) { farmHomes.add(s.home); first.farmer = (first.farmer || 0) + 1; extra.farmer = (extra.farmer || 0) + moreFarmers(w, s); } continue; }   // ชาวนา 1 คนต่อบ้านเพาะปลูก (ไร่ขนาดใหญ่ของ Path B เพิ่มตาม PATH_B.fieldSizes.hands) ดูทุกแปลงของบ้าน (ไม่ลงแขก · เจ้าของเกม 2026-12-13)
    const def = siteDef(s), recipe = s.prod.order && RECIPES[s.prod.order.recipe];
    if (needsStaff(w, s)) { first[def.role] = (first[def.role] || 0) + 1; extra[def.role] = (extra[def.role] || 0) + Math.min(def.slots, preyNear(w, s)) - 1; }
    if (recipe) first[recipe.role] = (first[recipe.role] || 0) + 1;
  }
  return staffOrder(w).filter((r) => first[r] > 0).map((r) => [r, first[r], extra[r] || 0]);
}
