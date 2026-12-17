// summary.js — ทางอ่านโลกทางเดียวของ render / ui / บอท : buildRenderSnapshot · buildWorldSummary
// Pure JS · import ได้เฉพาะใน src/sim · ไม่เปลี่ยนโลก · รูปของผลลัพธ์ตาม docs/settlers/DESIGN.md หัวข้อ 10
import { BIOME_TILES, BUILDINGS, FARM, FARM_SOW, HOMES, GAME_META, HUB, LIFE_STAGES, PATH_B, POLICIES, PROTO, ROLE_GROUP, SEASONS, START, WORK_ZONE } from './gameDb.js';
import { ageOf, bldgDef, bldgListOf, clockOf, daysPerSeasonOf, isDark, isPathB, isProto, isTown, lifeStageOf, mealMultOf, onTrip, resourceIdsOf, siteDef, stagesOf, tribeBefriendCostOf } from './state.js';
import { forestSnapshot, mineView, wildlifeSnapshot, zoneList } from './wildlife.js';
import { coatsOn, foesOf, hoursToStorm, stormLosses, stormOn, waterShort, weatherToday } from './hazards.js';
import { cropDef, cropPlanOf, farmTask, fieldKind, fieldSizeOf, gardenAction, gardenKeepers, gardenView, hasGarden, orchardAction, orchardView, paddyView, plotView, soilAt, soilView, zoneMask } from './fields.js';
import { appealOf, heirRows, migrantForecast, orderTile, pioneerOf, tileGoods, tileOrder } from './life.js';
import { lotCard, suburbSnap, townRuinCard, townView } from './step.js';
import { campStartMask, reachFromStart, tilesWithin } from './map.js';
import { blockedBy, campInfo, canPlace, isFireSite, constructionWaits, CROP, fireHasFuel, isDone, lacksHands, roomFor, storageCapOf, prospectDone, unstaffedSites, lockedByShelter, occupiedTiles, shelterReady, stageNeed, stageProgress, siteBeds } from './sites.js';

const publicClock = (w) => {
  const { year, season, day, minute, phase, light } = clockOf(w);
  return { year, season, day, minute, phase, light, dark: isDark(minute), daysPerSeason: daysPerSeasonOf(w), ...(isProto(w) ? { protoDays: PROTO.days } : {}) };   // dark = ช่วงมืดของ sim (กองไฟติด คนถือคบ) ภาพใช้จุดไฟริมทางและไฟส่องสว่างของอาคารให้ตรงกัน
};
const hasCrossing = (w) => w.sites.some((s) => s.type === 'bridge' && isDone(s));

/** ท่าที่ render วาด : walk | stand | sit | sleep | work:<task> */
const POSE_OF_STATE = { walk: 'walk', sit: 'sit', sleep: 'sleep', inside: 'sleep' };
/** ชาวไร่ที่ทำงานอยู่ที่นา (task tend) ส่งงานจริงของนาเป็น work:farm_<งาน> (fields.js farmTask) · siteOf(id) → site */
const FARM_TASK = 'farm_', TREE_TASK = 'tree_';
function workOf(w, p, siteOf) {
  const site = p.task === 'tend' && p.job && siteOf ? siteOf(p.job.site) : null;
  if (site?.tree) return TREE_TASK + (orchardAction(w, site) || 'water');
  return site && site.type === 'farm' ? FARM_TASK + farmTask(w, site) : p.task;
}
const poseOf = (w, p, siteOf) => (p.state === 'work' ? `work:${workOf(w, p, siteOf)}` : POSE_OF_STATE[p.state] || 'stand');
const siteFinder = (w) => { const m = new Map(w.sites.map((s) => [s.id, s])); return (id) => m.get(id); };
/** อยู่ในอาคาร (ไม่วาดตัวบนจอ) : หลบภัยอยู่ในป้อม หรือหลับอยู่บนช่องของอาคารที่มีเตียง · หลับนอกบ้าน (รอบกองไฟ/กองของ) ยังวาดนอนอยู่บนพื้น */
const isInside = (p, bedTiles) => p.state === 'inside' || (p.state === 'sleep' && bedTiles.has(p.at));

/** ขั้นก่อสร้างของ site เป็น 0..1 · ขั้น done = 1 */
const progressOf = stageProgress;

/** นาหว่านของแปลงที่เสร็จแล้ว (H7) : { spots: [[ox, oy, size]], grow } · spots = จุดต้นข้าวที่ควรเห็นตอนนี้ (ช่วงหว่านค่อย ๆ เพิ่ม ช่วงเกี่ยวค่อย ๆ หาย) · ox oy = ระยะจากกึ่งกลางช่อง (หน่วยผัง) · size = ขนาดต้น · grow = ระยะโต 0..1 (growth ÷ growDays) · ไม่ใช่แปลง/ยังว่าง = null */
function sowOf(s) {
  if (s.type !== 'farm' || !isDone(s) || !s.seeds || !s.seeds.length) return null;
  const harvesting = s.crop === CROP.ripe && s.prod.cycle > 0, left = harvesting ? 1 - s.prod.cycle / (FARM.harvestHours * 60) : 1;
  const spots = s.seeds.slice(0, Math.max(0, Math.ceil(FARM_SOW.spots * left)));
  return { spots, grow: Math.min(1, s.prod.growth / FARM.growDays) };
}

const treeOf = (orchard) => (orchard ? { orchard } : {});
/** แปลงของ Path B (fields.js plotView) · อาคารอื่นและโหมดเดิม = ไม่มีคีย์นี้ */
function plotOf(w, s) {
  const plot = isDone(s) ? plotView(w, s) : null;
  return plot ? { plot } : s.tree || s.ruin ? treeOf(orchardView(w, s)) : {};
}

/** ตัวฉัน (Path B) ที่ภาพต้องรู้ : id · บ้าน · ช่องเป้าของคำสั่ง (null = ไม่มี) · โลกที่ไม่มีตัวฉัน = ไม่มีคีย์นี้ */
const pioneerSnap = (w) => ({ id: w.pioneer.id, homeId: pioneerOf(w)?.home ?? null, orderTile: orderTile(w), ...(w.pioneer.manual ? { manual: w.pioneer.manual } : {}) });   // manual = ตัวจริงที่ขยับทุกเฟรม (อ่านอย่างเดียว)
const hasPioneer = (w) => isPathB(w) && !!w.pioneer;

/** ข้อมูลที่ render ใช้วาดหนึ่งเฟรม · array ขนาดใหญ่ส่งตัวเดิม (อ่านอย่างเดียว) */
export function buildRenderSnapshot(w) {
  const bedTiles = new Set(w.sites.filter((s) => isDone(s) && !s.cancelled && siteDef(s).beds).map((s) => s.tile)), siteOf = siteFinder(w), coats = coatsOn(w);
  return {
    seed: w.seed, tick: w.tick, map: w.map, clock: publicClock(w),
    weather: weatherToday(w), ...(isPathB(w) ? { pathB: true } : {}), ...(isProto(w) || isTown(w) ? { proto: true } : {}),   // proto = หน้าต่างบ้านสว่างตามไฟ
    people: w.people.map((p) => ({
      id: p.id, kind: lifeStageOf(w, p), role: p.role, look: p.look, sex: p.sex, ...(onTrip(w, p) ? { trip: true } : {}), ...(coats.has(p.id) ? { coat: true } : {}), at: p.at, to: p.to, t: p.moveT,
      pose: poseOf(w, p, siteOf), carry: p.carry ? { ...p.carry } : null, inside: isInside(p, bedTiles), sick: !!p.sick, torch: !!p.torch, aim: p.job && p.job.aim != null ? p.job.aim : null,
    })),
    animals: w.animals.filter((a) => w.vis[a.at] === 1 || w.vis[a.to] === 1).map((a) => ({ id: a.id, type: a.type, look: a.look, at: a.at, to: a.to, t: a.moveT, pose: a.state, carry: !!a.carry })),
    ...suburbSnap(w),   // ชานเมืองเก่า (ต้นแบบเมือง) : ถนน ป้ายทาง
    sites: w.sites.filter((s) => !s.cancelled).map((s) => ({
      id: s.id, type: s.type, ...(s.ruleset ? { ruleset: s.ruleset } : {}), tile: s.tile, face: s.face ?? null, level: s.type === START.hub ? s.level || 1 : 0, stage: s.stage, progress: progressOf(s),
      occupied: w.people.some((p) => p.home === s.id),
      need: { ...s.need }, stock: { ...s.stock }, ...mineView(w, s), ...(s.installed ? { installed: s.installed } : {}), ...(s.lot ? { front: s.lot.front, searched: !!s.searched } : {}), lit: isDone(s) && s.lit, crop: isDone(s) ? s.crop : null, sow: sowOf(s), field: s.type === 'farm' ? fieldKind(w, s) : null, paddy: isDone(s) ? paddyView(w, s) : null, ...plotOf(w, s), herd: isDone(s) ? s.herd : 0, damaged: !isDone(s) && !!s.wrecked, ...(s.find ? { upgradeFrom: s.upgradeFrom || null } : {}), garden: gardenView(s),
    })),
    wildlife: wildlifeSnapshot(w),
    camps: (w.camps || []).filter((c) => w.vis[c.tile] === 1).map((c) => ({ id: c.id, tile: c.tile, n: c.members.length })),   // แคมป์กลางคืน (เฉพาะช่องที่เห็น)
    zones: zoneList(w),   // เขตทำงานรายอาคาร [{ site, tiles }] เฉพาะช่องที่เห็น (ภาพวาดเฉพาะของอาคารที่เปิดการ์ดอยู่)
    signs: (w.oreSigns || []).filter((s) => s.res.length && w.vis[s.tile] === 1).map((s) => ({ tile: s.tile, res: s.res })),   // ป้ายแร่ที่นักหาแร่ปักไว้ตีนผา (ชนิดแร่ที่ประเมินว่าอยู่ชั้นบน)
    ore: w.ore.filter((v) => v.found && w.vis[v.tile] === 1).map((v) => ({ tile: v.tile, res: v.res, left: v.left })),   // สายแร่ที่เคาะเจอแล้วและช่องที่เห็น
    forest: forestSnapshot(w),   // H13 : กล้า (ระยะโต) ตอ ต้นที่ล้ม ท่อนไม้ ซากกวาง ต่อช่องที่เห็น · ต้นโตเต็มอยู่ใน trees
    trees: w.trees, oldTrees: w.oldTrees, oldTier: w.oldTier, rocks: w.rocks, cover: w.cover, wear: w.wear, vis: w.vis,
    rev: { ...w.rev }, hasCrossing: hasCrossing(w),
    pickingCamp: !!w.pickingCamp, campSpots: w.map.campSpots || [], ...(hasPioneer(w) ? { pioneer: pioneerSnap(w) } : {}),   // กำลังเลือกจุดตั้งแคมป์ · ทำเลแนะนำ [{ tile, kind }]
  };
}

// ====================== summary ======================
const storages = (w) => w.sites.filter((s) => isDone(s) && siteDef(s).storageCap);

function stockOf(w) {
  const out = Object.fromEntries(resourceIdsOf(w).map((r) => [r, 0]));
  for (const s of storages(w)) for (const [r, n] of Object.entries(s.stock)) out[r] += n;
  return out;
}

function popOf(w) {
  const count = { child: 0, adult: 0, elder: 0 }, byRole = {};
  for (const p of w.people) {
    count[lifeStageOf(w, p)] += 1;
    if (p.role) byRole[p.role] = (byRole[p.role] || 0) + 1;
  }
  return {
    total: w.people.length, adults: count.adult, children: count.child, elders: count.elder, byRole,
    unhoused: w.people.filter((p) => p.home === null).length,
  };
}

/** อาหารที่หมู่บ้านกินต่อวัน (หน่วย food = ผู้ใหญ่ 1 คน 1 วัน) */
const foodPerDay = (w) => w.people.reduce((sum, p) => sum + LIFE_STAGES[lifeStageOf(w, p)].mealsPerDay, 0) * mealMultOf(w);

function bedsOf(w) {
  const total = w.sites.filter(isDone).reduce((sum, s) => sum + (siteDef(s).beds || 0), 0);
  const used = w.people.filter((p) => p.home !== null).length;
  return { total, used, free: total - used };
}

function fireOf(w) {
  const fires = w.sites.filter((s) => isDone(s) && !s.cancelled && isFireSite(s));
  return { lit: fires.some((s) => s.lit), fuel: fires.some(fireHasFuel), wood: fires.reduce((sum, s) => sum + (s.stock.wood || 0), 0) };   // fuel = มีฟืนให้ติดคืนนี้ (กลางวันพักไฟ lit = false)
}

function revealedRatio(w) {
  let seen = 0;
  for (const v of w.vis) if (v === 1) seen += 1;
  return seen / w.vis.length;
}

/** แถวเป้าด่าน { key, have, need, done } จาก stagesOf(w)[].goals · ด่านไม่จำกัด = ไม่มีแถว */
function goalRows(w, stats) {
  const g = (stagesOf(w).find((s) => s.id === w.stage) || {}).goals || {};
  const rows = [];
  if (g.minYear) rows.push({ key: 'minYear', have: stats.year, need: g.minYear });
  if (g.minPop) rows.push({ key: 'minPop', have: stats.pop, need: g.minPop });
  if (g.campLevel) rows.push({ key: 'campLevel', have: campInfo(w).level, need: g.campLevel });
  for (const [id, n] of Object.entries(g.buildings || {})) {
    rows.push({ key: `building:${id}`, have: w.sites.filter((s) => s.type === id && isDone(s)).length, need: n });
  }
  for (const [r, n] of Object.entries(g.minRes || {})) rows.push({ key: `res:${r}`, have: stats.stock[r], need: n });
  if (g.minRevealedRatio) rows.push({ key: 'minRevealedRatio', have: revealedRatio(w), need: g.minRevealedRatio });
  if (g.hasCrossing) rows.push({ key: 'hasCrossing', have: hasCrossing(w) ? 1 : 0, need: 1 });
  return rows.map((r) => ({ ...r, done: r.have >= r.need }));
}

/** แถวเป้าของด่านปัจจุบันจากโลกตรง ๆ (step.js ใช้ตรวจผ่านด่านทุกเช้า) */
export function stageGoalRows(w) {
  return goalRows(w, { year: clockOf(w).year, pop: w.people.length, stock: stockOf(w) });
}

/** อาคารที่วางได้ตามด่านปัจจุบัน (ไม่นับถ้ำเริ่มต้นที่ผู้เล่นสร้างเองไม่ได้ · ก่อนที่พักหลังแรกเสร็จ เหลือเฉพาะที่พักด่านแรก) */
/** บ้านเป็นงานของชาวบ้าน (HOMES.playerPlaces ปิด) : ผู้เล่นวางอาคารที่มีเตียงไม่ได้ */
const selfBuiltType = (id) => !HOMES.playerPlaces && !!BUILDINGS[id]?.beds && !BUILDINGS[id].town;
const unlockedOf = (w) => bldgListOf(w).filter((b) => b.stage <= w.stage && !b.auto && !lockedByShelter(w, b.id) && !selfBuiltType(b.id)).map((b) => b.id);

/** ศัตรูที่อยู่ในโลกตอนนี้ [{ type, n }] (คนป่านับเมื่อเป็นศัตรู) เรียงตามชื่อชนิด */
function threatsOf(w) {
  const count = {};
  for (const a of foesOf(w)) count[a.type] = (count[a.type] || 0) + 1;
  return Object.keys(count).sort().map((type) => ({ type, n: count[type] }));
}

/** คนป่า : camp (ช่อง | null) · relation (unknown | hostile | friendly) · giftPending = มีคำสั่งของกำนัลค้างอยู่ · cost = ราคาของกำนัล { [ของ]: n } */
const tribeOf = (w) => ({ camp: w.tribe.camp, relation: w.tribe.relation, giftPending: !!w.gift, cost: { ...tribeBefriendCostOf(w) } });

/** พงศาวดาร : เหตุขโมย (theft) เติมชนิดอาคารที่ถูกขโมย (building) จาก site id ที่จดไว้ · อาคารหายไปแล้ว = ไม่ใส่ */
function historyOf(w) {
  return w.history.map((h) => {
    const site = h.type === 'theft' ? w.sites.find((s) => s.id === h.site) : null;
    return site ? { ...h, building: site.type } : { ...h };
  });
}

// ====================== คำเตือน ======================
/** ชนิดคำเตือน (strings.js ใช้เป็นคีย์ข้อความ) */
export const WARNING = Object.freeze({ fireOut: 'fire_out', foodLow: 'food_low', noBed: 'no_bed', waterShort: 'water_short', clothesShort: 'clothes_short', foe: 'foe', stalled: 'stalled', shortHands: 'short_hands', oreMissed: 'ore_missed', storeFull: 'store_full', policyIdle: 'policy_idle', soilPoor: 'soil_poor' });
/** อาหารเหลือน้อยกว่านี้ (วัน) = เตือน */
const FOOD_WARN_DAYS = 2;
const COLD = 'cold', DROUGHT = 'drought', FLOOD = 'flood', CLOTHES = 'clothes';
const seasonAhead = (w, n) => SEASONS[(clockOf(w).seasonIndex + n) % SEASONS.length];

/** คำเตือนที่ยืนอยู่ตอนนี้ [{ kind, tile? }] · หายเองเมื่อเงื่อนไขหาย
 *  ไฟดับ : มีกองไฟที่เสร็จแล้วแต่ไม่มีฟืนสักกอง (กลางวันพักไฟไม่นับ) · อาหาร < 2 วัน · คนไม่มีเตียงเมื่อฤดูถัดไปคือฤดูหนาว · โอ่งไม่พอเมื่อฤดูนี้หรือถัดไปคือฤดูแล้ง · ศัตรูอยู่ในช่องที่มองเห็น
 *  stalled : งานก่อสร้างรอของที่ไม่มีใครทำ { building, res, why, from } (ทีละแถวต่อ site) · short_hands : อาคารที่ต้องมีคนประจำแต่ไม่มีใครถืออาชีพนั้น { roles } (ผู้ใหญ่ไม่พอ) */
function warningsOf(w, foodDays) {
  if (w.pickingCamp) return [];   // ยังไม่มีหมู่บ้านให้เตือน
  const out = [], fires = w.sites.filter((s) => isDone(s) && !s.cancelled && isFireSite(s));
  if (fires.length && !fires.some(fireHasFuel)) out.push({ kind: WARNING.fireOut, tile: fires[0].tile });
  if (w.people.length && foodDays < FOOD_WARN_DAYS) out.push({ kind: WARNING.foodLow });
  if (seasonAhead(w, 1).hazard === COLD && w.people.some((p) => p.home === null)) out.push({ kind: WARNING.noBed });
  const dry = [seasonAhead(w, 0), seasonAhead(w, 1)].find((s) => s.hazard === DROUGHT);
  if (dry && waterShort(w, dry)) out.push({ kind: WARNING.waterShort });
  if (clothesShort(w)) out.push({ kind: WARNING.clothesShort });
  const foe = foesOf(w).find((a) => w.vis[a.at] === 1);
  if (foe) out.push({ kind: WARNING.foe, tile: foe.at });
  return [...out, ...storeWarning(w), ...policyWarning(w), ...stallWarnings(w), ...handsWarning(w), ...oreWarning(w), ...soilWarning(w)];
}
/** ชุดกันหนาวในคลังไม่พอผู้ใหญ่ (Path B · เตือนช่วงฤดูฝนก่อนหนาวและฤดูหนาว) */
const clothesShort = (w) => isPathB(w) && [FLOOD, COLD].includes(seasonAhead(w, 0).hazard) && stockOf(w)[CLOTHES] < popOf(w).adults;
/** คลังใกล้เต็ม (HUB.warnAt) : state = upgrading (ชาวบ้านกำลังขยายแคมป์) · locked (ระดับถัดไปรอด่าน stage) · waiting (รอเช้าวันใหม่) · max (เต็มขั้น สร้างคลังเพิ่ม) */
function storeWarning(w) {
  const c = campInfo(w);
  if (!c.hub || c.fill < HUB.warnAt) return [];
  const need = c.next ? bldgDef(w, c.next.up).stage : null;
  const state = c.upgrading ? 'upgrading' : !c.next ? 'max' : w.stage < need ? 'locked' : 'waiting';
  return [{ kind: WARNING.storeFull, tile: c.hub.tile, state, stage: need, level: c.level }];
}
/** นโยบายที่เน้นกลุ่มงานหนึ่ง แต่ไม่มีใครได้ทำงานกลุ่มนั้นเลย : why = no_room (อาหาร : คลังไม่มีที่วางอาหาร) · no_work (ไม่มีอาคารหรืองานของกลุ่มนี้) */
function policyWarning(w) {
  const wt = POLICIES[w.policy].weights, group = Object.keys(wt).sort((a, b) => wt[b] - wt[a])[0];
  if (wt[group] <= 1 || w.people.some((p) => p.role && ROLE_GROUP[p.role] === group)) return [];
  const noRoom = group === 'food' && w.sites.filter((s) => isDone(s) && !s.cancelled && siteDef(s).storageCap).every((s) => roomFor(s, 'food') < 1);
  return [{ kind: WARNING.policyIdle, policy: w.policy, why: noRoom ? 'no_room' : 'no_work' }];
}
/** ทุกกระท่อมนักหาแร่เคาะครบเขตแล้วแต่ยังไม่เจอแร่ครบ : ชี้ไปกระท่อมแรก */
function oreWarning(w) {
  const huts = w.sites.filter((s) => siteDef(s).prospects && isDone(s) && !s.cancelled);
  return huts.length && huts.every((s) => prospectDone(w, s)) ? [{ kind: WARNING.oreMissed, tile: huts[0].tile }] : [];
}
/** บ้านเพาะปลูกที่ดินนาเฉลี่ยจืดกว่า PATH_B.soil.warnBelow (Path B) : ชี้หลังที่แย่สุด */
function soilWarning(w) {
  const poor = w.sites.filter((s) => s.type === 'farmstead' && !s.cancelled).map((s) => ({ s, soil: soilView(w, s) })).filter((x) => x.soil !== null && x.soil < PATH_B.soil.warnBelow).sort((a, b) => a.soil - b.soil || a.s.id - b.s.id);
  return poor.length ? [{ kind: WARNING.soilPoor, tile: poor[0].s.tile, soil: poor[0].soil }] : [];
}
const siteOf = (w, id) => w.sites.find((s) => s.id === id);
function stallWarnings(w) {
  const seen = new Set();
  return constructionWaits(w).filter((x) => x.why && !seen.has(x.site) && seen.add(x.site)).map((x) => {
    const s = siteOf(w, x.site);
    return { kind: WARNING.stalled, tile: s.tile, building: s.type, res: x.res, why: x.why, from: x.building };
  });
}
function handsWarning(w) {
  const list = unstaffedSites(w);
  return list.length ? [{ kind: WARNING.shortHands, tile: siteOf(w, list[0].site).tile, roles: list.map((x) => x.role) }] : [];
}

/** แคมป์กลาง : ระดับ ชื่อ ที่เก็บ ระดับถัดไป (ชื่อ ราคา ด่านที่ปลด) งานขยายที่ค้าง */
function campView(w) {
  const c = campInfo(w), up = c.next && bldgDef(w, c.next.up);
  return { level: c.level, name: HUB.levels[c.level - 1].name, cap: c.hub ? storageCapOf(c.hub) : 0, held: c.held, fill: c.fill, upgrading: c.upgrading ? c.upgrading.id : null, locked: !!up && w.stage < up.stage,
    next: up ? { level: c.level + 1, name: c.next.name, cost: { ...up.cost }, stage: up.stage, cap: c.next.cap } : null };
}

/** คนเร่ร่อนที่รอคำตอบ (Path B) : { id, size, role, skill, daysLeft, foodDaysNow, foodDaysIfAccepted, bedsFreeNow } · ไม่มี = null */
function pendingOf(w) {
  const m = w.pendingMigrants, perDay = GAME_META.ticksPerDay;
  if (!m) return null;
  const { role, skill } = m.people[0], left = m.atTick + PATH_B.migrants.waitDays * perDay - w.tick;
  return { id: m.id, size: m.people.length, role, skill, daysLeft: Math.max(0, Math.ceil(left / perDay)), ...migrantForecast(w) };
}

/** ตัวฉัน (Path B) : คนที่ผู้เล่นตาม คำสั่งที่ค้าง และรายชื่อผู้สืบทอด (heirRows) · ตายแล้ว = alive false · needsHeir = รอผู้เล่นเลือกผู้สืบทอด */
function pioneerSummary(w) {
  const { id, name, order, needsHeir } = w.pioneer, p = pioneerOf(w);
  return {
    id, name, alive: !!p, homeId: p?.home ?? null, at: p ? p.at : null, role: p ? p.role : null, hp: p ? p.hp : 0, maxHp: p ? LIFE_STAGES[lifeStageOf(w, p)].hp : 0,
    order: order ? { ...order } : null, orderTile: orderTile(w), needsHeir, heirCandidates: heirRows(w),
  };
}

/** ต้นแบบ 5 วัน : วันที่เท่าไร พายุอีกกี่ชั่วโมง ใครปลอดภัยถ้าพายุมาตอนนี้ (safe ในบ้าน · hold ทนได้ · risk ไม่รอด) จำนวนซากแต่ละแบบ และจบหรือยัง */
function protoView(w) {
  const hp = new Map(w.people.map((p) => [p.id, p.hp])), lit = fireOf(w).fuel, rows = stormLosses(w, () => lit), n = (type) => w.sites.filter((s) => s.find && isDone(s) && s.type === type).length;
  const safe = rows.filter((r) => r.why === 'home').length, risk = rows.filter((r) => r.loss >= hp.get(r.id)).length;
  return {
    id: w.proto.id, day: Math.min(PROTO.days, clockOf(w).dayIndex + 1), days: PROTO.days, stormHours: hoursToStorm(w), storm: stormOn(w), ended: w.proto.ended,
    start: w.proto.start, alive: w.people.length, safe, risk, hold: rows.length - safe - risk,
    ruins: n(PROTO.ruin), homes: n(PROTO.home), bare: n(PROTO.bare), working: w.sites.filter((s) => s.find && !isDone(s)).length,
    houses: w.sites.filter((s) => s.find).map((s) => ({ id: s.id, tile: s.tile, find: s.find, state: ruinState(s) })),
  };
}
const ruinState = (s) => (s.type === PROTO.ruin ? 'ruin' : `${s.type === PROTO.home ? 'home' : 'bare'}${isDone(s) ? '' : '_work'}`);
/** การ์ดซากบ้าน : state = ruin | home_work | home | bare_work | bare · ของที่รื้อได้ ราคาซ่อม แรงงาน (ชั่วโมงของคนเดียว) */
function ruinCard(w, s) {
  const home = bldgDef(w, PROTO.home), bare = bldgDef(w, PROTO.bare), find = PROTO.finds[s.find];
  return { state: ruinState(s), name: find.name, gives: { ...find.gives }, cost: { ...home.cost }, beds: home.beds, repairHours: home.workTime, stripHours: bare.workTime };
}

export function buildWorldSummary(w) {
  const clock = publicClock(w), stock = stockOf(w), pop = popOf(w), need = foodPerDay(w);
  const stages = stagesOf(w), stageDef = stages.find((s) => s.id === w.stage) || stages[stages.length - 1];
  return {
    ruleset: w.ruleset || 'legacy', ...(isProto(w) ? { proto: protoView(w) } : {}), ...(isTown(w) ? { town: townView(w) } : {}), clock, policy: w.policy, pop, stock,
    stockCap: storages(w).reduce((sum, s) => sum + storageCapOf(s), 0), camp: campView(w),
    foodDays: need > 0 ? stock.food / need : 0, beds: bedsOf(w), fire: fireOf(w),
    stage: { id: stageDef.id, name: stageDef.name, goals: goalRows(w, { year: clock.year, pop: pop.total, stock }) },
    unlocked: unlockedOf(w), selfBuilt: !HOMES.playerPlaces, expandStop: !!w.expandStop, shelterFirst: !shelterReady(w), warnings: warningsOf(w, need > 0 ? stock.food / need : 0), threats: threatsOf(w), tribe: tribeOf(w), history: historyOf(w),
    extinct: !w.pickingCamp && w.people.length === 0, pendingMigrants: pendingOf(w), ...(hasPioneer(w) ? { pioneer: pioneerSummary(w) } : {}),
    mapV: w.mapV, pickingCamp: !!w.pickingCamp, campSpots: w.map.campSpots || [],
    appeal: appealOf(w),   // ความน่าอยู่ : { chance (โอกาสคนย้ายเข้าต่อฤดู 0..1), factors [{ key: base|food|jobs|tribe|townhall|stage, value, add }], blocked: beds|food|null, freeBeds, foodDays }
  };
}

// ====================== วางและการ์ด ======================
export { zoneMask };   // มาสก์ช่องที่คำสั่ง work_zone ของอาคารรับ (UI ไม่ import wildlife.js ตรง)
export { soilAt };   // ความสมบูรณ์ของดินช่องหนึ่ง (Path B · fields.js)
export { campStartMask };   // มาสก์ช่องที่คำสั่ง settle_camp รับ (map.js)

/** ของในระยะเห็นเริ่มต้นถ้าตั้งแคมป์ที่ช่อง tile (นับฝั่งเดียวกัน) : จำนวนช่องป่า (ไม้ ฟืน) และตลิ่ง (ดินเหนียว) */
export function campSight(w, tile) {
  const c = w.map.tiles[tile], seen = tilesWithin(w.map, c, START.visionRadius).filter((t) => t.side === c.side), count = (type) => seen.filter((t) => t.type === type).length;
  return { forest: count('forest'), clay: count('lowland') };
}

/** ช่องที่วางอาคารนี้ได้ : 1 = วางได้ · 0 = ไม่ได้ (ใช้ไฮไลต์ตอนเลือกช่อง) · ชนิดอาคารผิด = ทั้งแผนที่เป็น 0 */
export function placementMask(w, building) {
  const mask = new Uint8Array(w.map.tiles.length), occ = occupiedTiles(w);
  if (selfBuiltType(building)) return mask;   // บ้าน : ชาวบ้านเลือกที่เอง
  for (const t of w.map.tiles) if (canPlace(w, building, t.idx, occ).ok) mask[t.idx] = 1;
  return mask;
}

/** เหตุผลระดับแผนที่ที่วางอาคารนี้ไม่ได้สักช่อง (ใช้บอกผู้เล่นทันทีที่เลือกอาคาร) · มีช่องวางได้ = null
 *  locked / shelter_first = เหตุของ sim ตรง ๆ · no_vein_found = เหมืองที่ยังไม่มีสายแร่ที่เจอและเหลือแร่ · none_on_map = ไม่มีพื้นชนิดนี้เลย
 *  across_river / out_of_reach = พื้นชนิดนี้ทุกช่องอยู่นอกทางเดินจากค่าย (อีกฝั่งแม่น้ำ / บนผา) · fog_all = ช่องที่เดินถึงยังเป็นหมอกหมด · no_spot = เห็นแล้วแต่ไม่มีช่องว่างที่ใช้ได้ */
export function placementBlock(w, building) {
  const def = bldgDef(w, building);
  if (!def || placementMask(w, building).some(Boolean)) return null;
  if (def.stage > w.stage) return 'locked';
  if (selfBuiltType(building)) return 'self_built';
  if (lockedByShelter(w, building)) return 'shelter_first';
  if (def.faces && def.faces.needsVein && !(w.ore || []).some((v) => v.found && v.left > 0)) return 'no_vein_found';
  const types = new Set(def.biomes.flatMap((b) => BIOME_TILES[b] || [])), spots = w.map.tiles.filter((t) => types.has(t.type));
  if (!spots.length) return 'none_on_map';
  const reach = reachFromStart(w), near = spots.filter((t) => reach[t.idx]);
  if (!near.length) return spots.some((t) => t.side === 'far') ? 'across_river' : 'out_of_reach';
  return near.every((t) => w.vis[t.idx] !== 1) ? 'fog_all' : 'no_spot';
}

/** ความคืบหน้าของงานผลิตที่เสร็จแล้ว 0..1 : เตา = รอบผลิต · แปลง = ที่โตสะสมถึง growDays · อื่น ๆ = 0 */
function cycleOf(s) {
  const def = siteDef(s);
  if (!isDone(s)) return 0;
  if (def.cycleMin) return Math.min(1, s.prod.cycle / def.cycleMin);
  return s.type === 'farm' ? Math.min(1, s.prod.growth / FARM.growDays) : 0;
}

/** การ์ดของ site ตอนผู้เล่นกดดู : ขั้น ความคืบหน้า วัสดุที่ขั้นนี้ต้องการ/มีอยู่/กำลังมา จำนวนช่าง และสิ่งที่ทำให้รอ · ไฟติด ระยะพืช จำนวนสัตว์ รอบผลิต · ไม่พบ = null */
export function siteCard(w, id) {
  const s = w.sites.find((x) => x.id === id);
  if (!s) return null;
  const def = siteDef(s), hub = s.type === START.hub;
  return {
    camp: hub ? campView(w) : null,   // แคมป์กลาง : ระดับ ที่เก็บ ระดับถัดไป (การ์ดแสดงและปุ่มขยาย)
    id: s.id, type: s.type, name: hub ? HUB.levels[(s.level || 1) - 1].name : def.name, tile: s.tile, stage: s.stage, progress: stageProgress(s),
    cost: { ...def.cost }, need: stageNeed(s), stock: { ...s.stock }, coming: { ...s.coming },
    workers: s.workers.length, blocked: blockedBy(s), cancelled: s.cancelled, done: isDone(s),
    lit: isDone(s) && s.lit, fuel: isFireSite(s) && fireHasFuel(s), crop: isDone(s) ? s.crop : null, paddy: isDone(s) ? paddyView(w, s) : null, ...plotOf(w, s), herd: isDone(s) ? s.herd : 0, cycle: cycleOf(s),
    zone: WORK_ZONE[s.type] ? [...(s.zone || [])] : [],   // เขตทำงาน (idx ช่อง) ของอาคารที่เลือกเขตได้ · ว่าง = ทั่วรัศมี
    waits: constructionWaits(w).filter((x) => x.site === s.id).map(({ res, n, why, building }) => ({ res, n, why, building })),   // ของที่งานก่อสร้างรอและเหตุ
    noHands: lacksHands(w, s),   // ต้องมีคนประจำแต่ไม่มีใครถืออาชีพนี้ (ผู้ใหญ่ไม่พอ)
    tapped: prospectDone(w, s),   // กระท่อมนักหาแร่เคาะครบเขต/รัศมีแล้ว แร่ยังหาไม่ครบ
    soil: soilView(w, s),   // ดินของนา/ค่าเฉลี่ยของบ้านเพาะปลูก 0..1 (Path B) · อื่น ๆ = null
    house: houseCard(w, s),   // บ้าน (มีเตียง) : ครอบครัว คนอยู่ เตียง ชาวบ้านสร้างเอง ยกระดับ/ย้าย · ไม่ใช่บ้าน = null
    garden: gardenCard(w, s),   // สวนผักหลังบ้าน (บ้านจั่ว) · ไม่มีแปลง = null
    ...(isPathB(w) ? pathBCard(w, s) : {}),
    ...(s.find ? { ruin: ruinCard(w, s) } : {}), ...(s.ruin ? { townRuin: townRuinCard(w, s) } : {}), ...(s.lot ? { lot: lotCard(w, s) } : {}), ...(s.installed ? { installed: s.installed } : {}),   // ซากบ้าน (ต้นแบบ 5 วัน)
  };
}

/** ส่วนของการ์ดที่มีเฉพาะ Path B : cropKind = พืชของแปลง · cropPlan = แผนปลูกของบ้านเพาะปลูก · canHelp = ตัวฉันไปช่วยที่นี่ได้ (กำลังสร้าง หรือมีงานประจำ คลัง แปลง) · helping = กำลังช่วยอยู่ */
function pathBCard(w, s) {
  const def = siteDef(s), home = s.type === 'farmstead', works = !isDone(s) || home || !!def.role || !!def.storageCap, o = w.pioneer?.order;
  return { cropKind: cropDef(w, s)?.id ?? null, cropPlan: home ? cropPlanOf(s) : null, fieldSize: home && isDone(s) ? { now: fieldSizeOf(s).id, tiles: s.zone?.length || 0 } : null, orchardSize: s.orchard || null, canHelp: !s.cancelled && works && !!pioneerOf(w), helping: o?.kind === 'site' && o.site === s.id };
}

/** การ์ดช่องว่างที่ตัวฉันไปเก็บของได้ (Path B) : { tile, type, goods { wood, stone, food }, mode, reason (เหตุที่สั่งไม่ได้), ordered } · ไม่มีของให้เก็บ/โหมดเดิม = null */
export function tileCard(w, tile) {
  if (!hasPioneer(w) || w.pickingCamp || !w.map.tiles[tile]) return null;
  const goods = tileGoods(w, tile), { mode = null, reason = null } = tileOrder(w, tile), o = w.pioneer.order;
  return goods.wood + goods.stone + goods.food > 0 ? { tile, type: w.map.tiles[tile].type, goods, mode, reason, ordered: o?.kind === 'tile' && o.tile === tile } : null;
}

/** การ์ดบ้าน : family = เลขครอบครัวเจ้าของ (null = บ้านว่าง) · residents · beds (siteBeds) · selfBuilt · upgradeFrom (กำลังขยายจากชนิดนี้) · moving (กำลังสร้างหลังใหม่ไว้ย้าย) */
function houseCard(w, s) {
  if (!siteDef(s).beds || s.cancelled) return null;
  const moving = w.sites.some((o) => o.moveFrom === s.id && !o.cancelled);
  return { family: s.family ?? null, residents: w.people.filter((p) => p.home === s.id).length, beds: siteBeds(s), selfBuilt: !!s.selfBuilt, upgradeFrom: s.upgradeFrom || null, moving };
}

/** ช่องที่ย้ายบ้าน siteId ไปได้ (คำสั่ง move_home) : กติกาวางเดียวกับชาวบ้านสร้างเอง · Uint8Array ตามช่อง · ไม่ใช่บ้าน = null */
export function homeMoveMask(w, siteId) {
  const s = w.sites.find((x) => x.id === siteId);
  if (!s || s.cancelled || !siteDef(s).beds) return null;
  const mask = new Uint8Array(w.map.tiles.length), occ = occupiedTiles(w);
  for (const t of w.map.tiles) if (canPlace(w, s.type, t.idx, occ, true).ok) mask[t.idx] = 1;
  return mask;
}

/** การ์ดแปลงผักของบ้าน : ภาพ (gardenView) + action (sow | tend | harvest | null) · keeper = 'kid' | 'mother' | null (ผู้ดูแลตามกฎ) · keepers = [{ id, age }] · working = id คนที่กำลังลงมืออยู่ | null · ไม่มีแปลง = null */
function gardenCard(w, s) {
  if (!hasGarden(s)) return null;
  const k = gardenKeepers(w, s), busy = w.people.find((p) => p.job && p.job.kind === 'garden' && p.job.site === s.id);
  return { ...gardenView(s), action: gardenAction(s), keeper: k ? k.kind : null, keepers: k ? k.people.map((p) => ({ id: p.id, age: Math.floor(ageOf(w, p)) })) : [], working: busy ? busy.id : null };
}

/** การ์ดคน : id · age (ปีทศนิยม) · stage · role · home { id, type, name } | null · family (จำนวนคนในครอบครัวที่ยังอยู่ รวมตัวเอง) · skill { [อาชีพ]: 0..1 } · hp · hpMax · doing (ท่าเดียวกับ snapshot : walk | sit | work:<งาน> ...) · ไม่พบ = null */
export function personCard(w, id) {
  const p = w.people.find((q) => q.id === id);
  if (!p) return null;
  const stage = lifeStageOf(w, p), house = p.home === null ? null : w.sites.find((s) => s.id === p.home && !s.cancelled);
  return {
    id: p.id, age: ageOf(w, p), stage, role: p.role,
    home: house ? { id: house.id, type: house.type, name: siteDef(house).name } : null,
    family: w.people.filter((q) => q.family === p.family).length,
    skill: { ...p.skill }, hp: p.hp, hpMax: LIFE_STAGES[stage].hp, doing: poseOf(w, p, siteFinder(w)),
    ...(hasPioneer(w) && w.pioneer.id === p.id ? { pioneer: w.pioneer.name } : {}),   // ตัวฉัน (Path B) : ชื่อที่ผู้เล่นตั้ง
  };
}
