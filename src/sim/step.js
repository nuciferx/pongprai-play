// step.js — จังหวะของโลก : stepTick (เดิน 1 tick) · command (ทางเดียวที่ผู้เล่นและบอทเปลี่ยนโลก)
// Pure JS : 0 DOM · ticket ถัดไปเพิ่มงานเข้ารายการ MORNING_JOBS และต่อท้าย stepTick
import { GAME_META, HOMES, PATH_B, POLICIES, SUBURB, TOWN } from './gameDb.js';
import { bldgDef, clockOf, foundCamp, hasItem, isDawn, isPathB, isProto, isTown, lifeStageOf, makeSite, onTrip, rand, stagesOf } from './state.js';
import { assignRoles, releaseJob, stepAgents } from './agents.js';
import { clearRouteCache, hasSite, hexDist, revealAround, settleWear, updateFog } from './map.js';
import { bump, cancelSite, consumeStored, dailyProduction, isDone, ledgerAdd, storedOf, noteShelter, placeSite, planScaffold, stepFires } from './sites.js';
import { campStartMask, stageGoalRows } from './summary.js';
import { dailyForest, dailyWildlife, migratePlantZones, stepWildlife } from './wildlife.js';
import { boostFields, migrateFarms, plantOrchard, wakeGrove, orderZone, prepareFields, setCropPlan, setFieldSize, setOrchardSize, syncFields } from './fields.js';
import { dailyHides, armWarriors, assignHomes, demolishHome, moveHome, planCamp, planHomes, setExpand, upgradeCamp, dailyLife, dailyNeeds, dailyThreats, dailyWeather, giftCommand, stepExposure, stepMeals, stepStorm, stepTeaching, stepThreats, treatPatients, gatherSite } from './hazards.js';
import { answerMigrants, chooseHeir, dailyForage, endProto, namePioneer, orderPioneer, pickEdge, spawnMigrants, walkPioneer, waterCapOf, workRuin } from './life.js';

/** ผ่านด่าน : เป้าด่านปัจจุบันครบทุกข้อ (ตรวจทุกเช้า) → w.stage ขยับไปด่านถัดไป (อาคารปลดล็อกตาม BUILDINGS[].stage ซึ่งตรงกับ stagesOf(w)[].unlocks) และจดลง history · ด่านสุดท้าย (ไม่จำกัด) ไม่มีเป้า */
function checkStage(w) {
  if (isTown(w)) return;   // ต้นแบบเมืองไม่มีด่าน
  const stages = stagesOf(w), i = stages.findIndex((s) => s.id === w.stage), def = stages[i], next = stages[i + 1];
  if (!def || !def.goals || !next) return;
  const rows = stageGoalRows(w);
  if (!rows.length || !rows.every((r) => r.done)) return;
  w.stage = next.id;
  w.stageSince = w.tick;
  w.history.push({ tick: w.tick, type: 'stage', stage: def.id, to: next.id, unlocks: [...def.unlocks] });
}

/** ทางเดินสึกกลับเป็นหญ้าตามฤดู : map.js นับฤดูจาก tick ด้วยปฏิทินเดิม → Path B ส่งมุมมองของโลกที่ tick ตรงฤดูปัจจุบัน (settleWear เขียนแค่ในอาร์เรย์ของโลก) */
function wearDaily(w) {
  const at = isPathB(w) ? clockOf(w).seasonIndex * GAME_META.daysPerSeason * GAME_META.ticksPerDay : w.tick;
  settleWear(isPathB(w) ? Object.create(w, { tick: { value: at } }) : w);
}

/** ต้นแบบ 5 วันไม่มีโจรและสัตว์ร้าย : แข่งกับพายุอย่างเดียว */
const dailyThreatsOn = (w) => { if (!isProto(w) && !isTown(w)) dailyThreats(w); };

/** งานประจำเช้า : เรียกตอน tick แรกของช่วงตื่น (แต่ละงานรับ w) · ตรวจว่าทุกคนมีเตียงแล้วหรือยัง (noteShelter) · ล้างแคชเส้นทางก่อน แล้วเดินแปลง/คอก (วันที่ผ่านมา) สุ่มน้ำท่วมของวันนี้ ประเมินความเป็นอยู่ของเมื่อวาน ชีวิต (โต แก่ เกิด ย้ายเข้า) จัดบ้าน โจรและใบสั่งหอก แบ่งอาชีพ นักรบหยิบหอก แล้วหมอยารักษา กล้าไม้โตและตอผุ (ต้นไม้ไม่งอกเอง) สัตว์ป่าเล็ก (ปลาโต กวางออกลูก ฝูงใหม่) อาหารป่างอกและหนังดิบเกินเน่า (Path B) */
const MORNING_JOBS = Object.freeze([noteShelter, wearDaily, clearRouteCache, planScaffold, dailyProduction, dailyWeather, dailyNeeds, dailyLife, assignHomes, planHomes, planCamp, dailyThreatsOn, syncFields, assignRoles, armWarriors, treatPatients, dailyForest, dailyWildlife, dailyForage, dailyHides, checkStage]);

/** เดินโลก 1 tick : งานประจำเช้า (ถ้าถึงเวลา) · คนทำงาน · กองไฟเผาฟืน แล้วเลื่อนนาฬิกา · ยังเลือกจุดตั้งแคมป์อยู่ = เวลาไม่เดิน */
export function stepTick(w) {
  if (w.pickingCamp || (isProto(w) && endProto(w))) return;
  migratePlantZones(w);
  migrateFarms(w);
  prepareFields(w);
  if (isDawn(w)) for (const job of MORNING_JOBS) job(w);
  if (w.homesDirty) { w.homesDirty = false; assignHomes(w); }   // ที่พักเพิ่งเสร็จ : จัดเตียงทันที ไม่รอเช้า (ทุกคนที่ได้เตียงเข้านอนในบ้านคืนนี้)
  if (w.rolesDirty) { delete w.rolesDirty; syncFields(w); assignRoles(w); }   // วาง/ยกเลิก/สร้างเสร็จกลางวัน : แบ่งอาชีพใหม่ทันที (คนเดิมคงอาชีพตาม fillRole · งานที่ถืออยู่ เช่นของที่แบก ทำให้จบก่อน)
  syncTrip(w);
  stepAgents(w);
  updateFog(w);
  if (!isProto(w) && !isTown(w)) stepThreats(w);
  stepWildlife(w);
  stepExposure(w);
  stepStorm(w);
  stepMeals(w);
  stepTeaching(w);
  stepFires(w);
  w.tick += 1;
}

/** คำสั่งที่เปลี่ยนงานของหมู่บ้านสำเร็จ : ขอแบ่งอาชีพใหม่ใน tick ถัดไป (ไม่รอเช้า) */
const markRoles = (w, r) => { if (r.ok) w.rolesDirty = true; return r; };

const setPolicy = (w, cmd) => {
  if (!Object.hasOwn(POLICIES, cmd.id)) return { ok: false, reason: 'unknown_policy' };
  w.policy = cmd.id;
  return { ok: true };
};

/** บ้านเป็นงานของชาวบ้าน (HOUSING ข้อ 5) : HOMES.playerPlaces ปิด = ผู้เล่นวางอาคารที่มีเตียงไม่ได้ · null = วางต่อได้ */
const placeHome = (w, building) => (!HOMES.playerPlaces && bldgDef(w, building)?.beds && !isTown(w) ? { ok: false, reason: 'self_built' } : null);

/** settle_camp { tile } : ตั้งแคมป์ที่ช่องที่ campStartMask รับ แล้วโลกเริ่มเดิน (ใช้ได้ครั้งเดียว ตอน w.pickingCamp) */
function settleCamp(w, tile) {
  if (!w.pickingCamp) return { ok: false, reason: 'camp_settled' };
  if (!Number.isInteger(tile) || campStartMask(w)[tile] !== 1) return { ok: false, reason: 'bad_camp' };
  const pile = foundCamp(w, tile);
  w.rev.vis += 1;
  w.rev.nature += 1;
  return { ok: true, siteId: pile.id };
}

/** คำสั่งของ Path B (โหมดเดิมไม่รู้จัก) */
const PATH_B_COMMANDS = Object.freeze({
  pioneer_name: (w, cmd) => namePioneer(w, cmd.name),
  pioneer_order: (w, cmd) => markRoles(w, orderPioneer(w, cmd)),
  pioneer_walk: (w, cmd) => walkPioneer(w, cmd, releaseJob),
  pioneer_heir: chooseHeir,
  crop_plan: setCropPlan,
  field_size: (w, cmd) => markRoles(w, setFieldSize(w, cmd)),
});
/** คำสั่งที่ต้นแบบ (5 วัน และเมือง) ไม่ใช้ */
const PROTO_OFF = Object.freeze(['demolish', 'move_home', 'camp_up', 'expand', 'gift', 'migrants']);

/** คำสั่งผู้เล่น → { ok, reason?, siteId? } · รับ settle_camp { tile } (ระหว่างเลือกจุดรับคำสั่งนี้อย่างเดียว) · policy · place { building, tile } · cancel { site } · work_zone { site, tiles } (ชื่อเดิม plant_zone) · expand { on } (หยุด/ขยายหมู่บ้าน) · demolish { site } (รื้อบ้าน) · move_home { site, tile } (ย้ายบ้าน) · gift (ส่งของกำนัลให้คนป่า) · migrants { accept } (รับ/ปฏิเสธคนเร่ร่อน · Path B) · pioneer_name { name } · pioneer_order { site | tile | clear } · pioneer_heir { personId, name? } · crop_plan { site, plan } (Path B) · ชนิดอื่นรอ ticket ของมัน */
export function command(w, cmd) {
  if (!cmd || typeof cmd.type !== 'string') return { ok: false, reason: 'bad_command' };
  if (cmd.type === 'settle_camp') return settleCamp(w, cmd.tile);
  if (w.pickingCamp) return { ok: false, reason: 'picking_camp' };
  if (isProto(w)) {
    if (w.proto.ended) return { ok: false, reason: 'proto_ended' };
    if (cmd.type === 'ruin') return markRoles(w, workRuin(w, cmd));
    if (PROTO_OFF.includes(cmd.type)) return { ok: false, reason: 'proto_off' };
  }
  if (isTown(w)) {
    if (cmd.type === 'trip_choice') return w.town.team?.sub ? chooseSub(w, cmd.to) : chooseTrip(w, !!cmd.deep);
    if (cmd.type === 'scout') return markRoles(w, startScout(w));
    if (cmd.type === 'orchard_size') return markRoles(w, setOrchardSize(w, cmd));
    if (cmd.type === 'explore') return markRoles(w, startTrip(w, cmd.site, releaseJob));
    if (PROTO_OFF.includes(cmd.type)) return { ok: false, reason: 'proto_off' };
  }
  migratePlantZones(w);
  migrateFarms(w);
  if (cmd.type === 'policy') return setPolicy(w, cmd);
  if (cmd.type === 'place') return markRoles(w, placeHome(w, cmd.building) || placeSite(w, cmd.building, cmd.tile));
  if (cmd.type === 'cancel') return markRoles(w, cancelSite(w, cmd.site));
  if (cmd.type === 'gift') return giftCommand(w);
  if (cmd.type === 'migrants') return answerMigrants(w, !!cmd.accept);
  if (cmd.type === 'expand') return setExpand(w, cmd.on !== false);
  if (cmd.type === 'demolish') return markRoles(w, demolishHome(w, cmd.site));
  if (cmd.type === 'move_home') return markRoles(w, moveHome(w, cmd.site, cmd.tile));
  if (cmd.type === 'camp_up') return markRoles(w, upgradeCamp(w));
  if (cmd.type === 'work_zone' || cmd.type === 'plant_zone') return markRoles(w, orderZone(w, cmd));
  if (isPathB(w) && Object.hasOwn(PATH_B_COMMANDS, cmd.type)) return PATH_B_COMMANDS[cmd.type](w, cmd);
  return { ok: false, reason: 'not_ready' };
}

// ====================== ต้นแบบเมือง : ทีมสำรวจซาก (TOWN) ======================
// team.ask = tick ที่เจอของแล้วรอผู้เล่นเลือก · team.deep = นาทีแรงงานที่ค้นต่อ (มีค่านี้ = เลือกค้นต่อแล้ว)
// w.town.team = { site (id ซาก), members [id คน], leg : 'go' เดินไปและค้นหา | 'back' แบกกลับและติดตั้ง, work, install (นาทีแรงงาน), placed } · ทีมเดียวในเวลาเดียว
const FOOD = 'food', STAGE = Object.freeze({ adult: 'adult' }), siteById = (w, id) => w.sites.find((s) => s.id === id) || null, live = (s) => !!s && isDone(s) && !s.cancelled;
const TRIP = TOWN.trip, SCRAP = 'scrap', LEG_GO = 'go', LEG_BACK = 'back';
const TRIP_REASON = Object.freeze({ none: 'no_ruin', busy: 'team_out', done: 'ruin_done', hands: 'few_hands', food: 'no_ration', hands2: 'hands_full', road: 'no_road' });
const ruinKind = (s) => TOWN.ruins[s.ruin];
const logTown = (w, type, ruin) => w.town.log.push({ tick: w.tick, type, ruin });
const tripSize = (w) => (hasItem(w, TOWN.ruins.diner.item) ? { team: TRIP.teamBig, food: TRIP.foodDry } : { team: TRIP.team, food: TRIP.food });

/** แผนของทีมถัดไป : { team (คน), food (เสบียงรวม), reason (เหตุที่ยังไปไม่ได้ | null) } · s = ซาก */
export function tripPlan(w, s) {
  return planOf(w, !s?.ruin && !s?.lot ? TRIP_REASON.none : s.searched ? TRIP_REASON.done : null);
}
function planOf(w, refused) {
  const { team: want, food } = tripSize(w), adults = w.people.filter((p) => lifeStageOf(w, p) === STAGE.adult && !p.sick), team = Math.min(want, adults.length);
  const reason = refused || (w.town.team ? TRIP_REASON.busy : team < TRIP.team ? TRIP_REASON.hands : storedOf(w, FOOD) < team * food ? TRIP_REASON.food : null);
  return { team, food: team * food, reason };
}

/** คำสั่ง explore { site } : ตัวฉันนำผู้ใหญ่ที่มือว่างไปที่ซาก · หยิบเสบียงจากคลังตอนออก · drop(p) ปล่อยงานเดิมของคน (step.js ส่ง releaseJob มา) */
export function startTrip(w, id, drop) {
  const s = siteById(w, id), plan = tripPlan(w, s);
  if (plan.reason) return { ok: false, reason: plan.reason };
  const crew = sendCrew(w, plan, drop, { site: s.id, ...(s.lot ? subTeam(null) : { leg: LEG_GO, work: 0, install: 0, placed: false }) });
  if (s.lot) w.history.push({ tick: w.tick, type: 'sub_depart', part: null, kind: s.lot.kind, size: crew.length });
  else {
    logTown(w, 'depart', s.ruin);
    w.history.push({ tick: w.tick, type: 'town_depart', site: s.id, ruin: s.ruin, size: crew.length });
  }
  return { ok: true, siteId: s.id };
}
/** ตั้งทีม : ตัวฉันนำผู้ใหญ่ที่มือว่าง หยิบเสบียงจากคลัง · goal = ส่วนของทีมที่ต่างตามที่หมาย · คืนคนในทีม */
function sendCrew(w, plan, drop, goal) {
  const rank = (p) => (p.id === w.pioneer?.id ? 0 : p.carry ? 2 : 1);
  const crew = w.people.filter((p) => lifeStageOf(w, p) === STAGE.adult && !p.sick).sort((a, b) => rank(a) - rank(b) || a.id - b.id).slice(0, plan.team);
  consumeStored(w, FOOD, plan.food, gatherSite(w).tile, 'eaten');
  const { site, ...rest } = goal;
  w.town.team = { site, members: crew.map((p) => p.id), ...rest };
  if (onTrip(w, { id: w.pioneer?.id })) w.pioneer.order = null;
  for (const p of crew) if (!p.carry) drop(w, p);   // แบกของอยู่ = ส่งให้ถึงก่อนแล้วค่อยตามไป
  return crew;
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
  if (t.sub) return syncSub(w, t);
  if (t.members.length && ((t.leg === LEG_GO && (t.ask == null || ruinKind(siteById(w, t.site)).fruit)) || holderOf(w))) return;
  siteById(w, t.site).searched = false;
  const hub = w.sites.find((s) => s.type === CAMP_HUB);
  for (const p of w.people) if (onTrip(w, p) && p.carry) p.job = { kind: 'haul', res: p.carry.res, n: p.carry.n, from: null, to: hub.id, leg: 1 };   // เศษเหล็กที่แบกอยู่ส่งให้ถึงแคมป์
  w.town.team = null;
  w.rolesDirty = true;
}

/** site ที่คนในทีมต้องไปตอนนี้ : ขาไป = ซาก · ขากลับ = แบกเศษเหล็กไปแคมป์ก่อน แล้วไปอาคารที่จะติดตั้ง */
export function tripSite(w, p) {
  if (w.town.team.sub) return subGoal(w, w.town.team);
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
  if (t.sub) return runSub(w, p, t, minutes, night);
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
    id: TOWN.id, suburb: suburbView(w), team: t?.sub ? subView(w, t) : t ? { ...t, members: [...t.members], ask: t.ask != null && t.deep == null, deeper: t.deep != null, progress: t.deep != null ? t.deep / (TOWN.deeper.hours * 60) : t.leg === LEG_GO ? Math.min(1, t.work / (searchHoursOf(siteById(w, t.site)) * 60)) : t.install / (TRIP.installHours * 60), fruit: !!t.fruit, there: t.leg === LEG_GO ? t.work > 0 : t.placed } : null,
    ruins: w.sites.filter((s) => s.ruin).map((s) => ({ id: s.id, tile: s.tile, kind: s.ruin, state: stateOf(s), dist: hexDist(hub, w.map.tiles[s.tile]) })),
    items: w.sites.flatMap((s) => [...(s.installed ? [s.installed] : []), ...(s.orchard ? [TOWN.ruins.grove.item] : [])].map((item) => ({ item, site: s.id, building: s.type }))),
    water: waterCapOf(w), done: installs.length === w.sites.filter((s) => s.ruin).length, log: w.town.log.map((x) => ({ ...x })),
  };
}
/** การ์ดซาก : state ชนิดของที่คาดว่าจะเจอ (ไม่บอกชื่อ) แผนของทีม */
export function townRuinCard(w, s) {
  const v = townView(w), row = v.ruins.find((r) => r.id === s.id);
  return { ...row, item: s.searched ? ruinKind(s).item : null, scrap: ruinKind(s).scrap, plan: tripPlan(w, s), hours: searchHoursOf(s), picked: !!s.picked, team: row.state === 'team' ? v.team : null };
}

// ====================== ชานเมืองเก่า (SUBURB · docs/settlers/SUBURB.md) ======================
// w.town.suburb = ผังจาก state.js planSuburb · site.lot = { kind, part, front, got : { res, n } | null, deep : ค้นลึกไปแล้ว }
// ทีมชานเมือง = { sub, site (หลังที่ไปค้น | null), part (ช่วงถนนที่ไปเปิด | null), members, leg, work (นาทีแรงงาน), ask : tick ที่เริ่มรอเลือก | null, deep : นาทีค้นลึก | null, loads : [{ id คน, res, n }], home : [id ที่ถึงกองไฟแล้ว] }
const subTeam = (part) => ({ sub: true, part, leg: LEG_GO, work: 0, ask: null, deep: null, loads: [], home: [] });
const lotKind = (s) => SUBURB.kinds[s.lot.kind], lotHours = (s) => lotKind(s).hours ?? SUBURB.searchHours, lotsOf = (w) => w.sites.filter((s) => s.lot);
const partTile = (w, part) => w.town.suburb.street[part * SUBURB.partTiles + 1], hubOf = (w) => w.sites.find((s) => s.type === CAMP_HUB);
const freeHands = (t) => t.members.filter((id) => !t.loads.some((l) => l.id === id));
const roadLeft = (w) => !!w.town.suburb && w.town.suburb.open < SUBURB.parts;
const scoutPlan = (w) => planOf(w, roadLeft(w) ? null : TRIP_REASON.road);

/** คำสั่ง scout : ส่งทีมตามถนนเก่าไปเปิดช่วงถัดไป */
function startScout(w) {
  const plan = scoutPlan(w), part = w.town.suburb?.open;
  if (plan.reason) return { ok: false, reason: plan.reason };
  const crew = sendCrew(w, plan, releaseJob, { site: null, ...subTeam(part) });
  w.history.push({ tick: w.tick, type: 'sub_depart', part, kind: null, size: crew.length });
  return { ok: true };
}

/** ที่ยืนของทีม : ขากลับ = กองไฟ · ไปเปิดถนน = จุดถนนทรุดก่อน (ครั้งแรก) แล้วกลางช่วงถนน (ไม่ใช่อาคาร) · ไปค้น = อาคารหลังนั้น */
const atSlump = (w, t) => t.site === null && t.part === 0 && w.town.suburb.slumpSeen === false;
const subGoal = (w, t) => (t.leg === LEG_BACK ? hubOf(w) : t.site === null ? { type: CAMP_HUB, tile: atSlump(w, t) ? w.town.suburb.slump : partTile(w, t.part) } : siteById(w, t.site));

/** คนในทีมหายไป : ของที่คนนั้นแบกตกตามกติกาเดิม (removePerson) · ไม่เหลือใคร = ยุบทีม */
function syncSub(w, t) {
  t.loads = t.loads.filter((l) => t.members.includes(l.id));
  t.home = t.home.filter((id) => t.members.includes(id));
  if (!t.members.length) w.town.team = null;
}

/** อาคารหรือราวเหล็กของชานเมืองเกิดในโลก · ช่องมีของผู้เล่นอยู่แล้ว = ไม่เกิด · คืน site หรือ null */
function addLot(w, { kind, tile, part = null, front = null }) {
  if (hasSite(w, w.map.tiles[tile])) return null;
  const site = makeSite(w, SUBURB.kinds[kind].type, tile, 'done');
  site.need = {};
  site.lot = { kind, part, front, got: null, deep: !!SUBURB.kinds[kind].strip };
  for (const arr of [w.trees, w.oldTrees, w.oldTier, w.rocks]) arr[tile] = 0;
  w.sites.push(site);
  w.rev.nature += 1;
  clearRouteCache(w);
  return site;
}
/** ทีมถึงจุดถนนทรุดครั้งแรก : หมอกเปิดตามถนนที่เดินมา เห็นราวเหล็ก รอเลือกว่ารื้อหรือเดินต่อ (มีของผู้เล่นตั้งทับ = เดินต่อเลย) */
function openSlump(w, t) {
  const S = w.town.suburb, site = addLot(w, { kind: 'rail', tile: S.slump });
  S.slumpSeen = true;
  for (const i of S.road.slice(0, S.road.indexOf(S.slump) + 1)) revealAround(w, i, 1);
  revealAround(w, S.slump, SUBURB.sight);
  if (!site) return;
  t.ask = w.tick;
  w.history.push({ tick: w.tick, type: 'sub_slump', site: site.id, kind: site.lot.kind });
}

/** ทีมถึงถนนช่วงใหม่ : หมอกเปิดทั้งช่วง (ช่วงแรกเปิดถนนเก่าที่เดินมาด้วย) อาคารของช่วงนั้นเกิดในโลก */
function openPart(w, t) {
  const S = w.town.suburb, from = t.part * SUBURB.partTiles, lots = S.lots.filter((l) => l.part === t.part && addLot(w, l));
  for (const i of S.street.slice(from, from + SUBURB.partTiles)) revealAround(w, i, SUBURB.sight);
  if (!t.part) for (const i of S.road) revealAround(w, i, 1);
  S.open = t.part + 1;
  t.ask = w.tick;
  w.history.push({ tick: w.tick, type: 'sub_open', part: t.part, kinds: lots.map((l) => l.kind) });
}

/** ค้นหนึ่งหลังครบเวลา : สุ่มของหนึ่งกองตามน้ำหนัก คนมือว่างที่อยู่ตรงนั้นแบก · ไม่มีใครมือว่างอยู่ตรงนั้น = รอ */
function lotFound(w, t, s) {
  const holder = w.people.find((p) => freeHands(t).includes(p.id) && !p.carry && p.at === s.tile), { loot } = lotKind(s);
  if (!holder) return;
  let roll = rand(w) * loot.reduce((n, row) => n + row[2], 0);
  const [res, n] = loot.find((row) => (roll -= row[2]) < 0) || loot[0];
  holder.carry = { res, n };
  t.loads.push({ id: holder.id, res, n });
  ledgerAdd(w, res, 'gathered', n);
  s.searched = true;
  s.lot.got = { res, n };
  t.ask = w.tick;
  w.history.push({ tick: w.tick, type: 'sub_found', site: s.id, kind: s.lot.kind, res, n });
}

/** ค้นลึกหลังเดิมครบเวลา : อาจได้ของชนิดเดิมเพิ่ม (คนเดิมแบก) · อาจมีคนเจ็บ ไม่ถึงตาย */
function lotDeep(w, t, s) {
  const { res, n } = s.lot.got, load = t.loads.findLast((l) => l.res === res), holder = w.people.find((p) => p.id === load?.id), more = rand(w) < SUBURB.luck && holder ? Math.max(1, Math.round(n * SUBURB.bonus)) : 0;
  const hurt = rand(w) < SUBURB.hurt ? w.people.find((p) => p.id === t.members[Math.floor(rand(w) * t.members.length)]) : null;
  if (more) { holder.carry.n += more; load.n += more; s.lot.got.n += more; ledgerAdd(w, res, 'gathered', more); }
  if (hurt) hurt.hp = Math.max(1, hurt.hp - SUBURB.hp);
  s.lot.deep = true;
  t.deep = null;
  t.ask = w.tick;
  w.history.push({ tick: w.tick, type: 'sub_deep', site: s.id, kind: s.lot.kind, res, n: more, hurt: hurt ? hurt.id : null });
}

/** ทางเลือกของทีมตอนนี้ */
function subCan(w, t) {
  const here = t.site === null ? null : siteById(w, t.site);
  return { on: roadLeft(w), deep: !!here?.lot.got && !here.lot.deep && t.loads.some((l) => l.res === here.lot.got.res), sites: freeHands(t).length ? lotsOf(w).filter((s) => !s.searched).sort((a, b) => !!lotKind(a).strip - !!lotKind(b).strip).map((s) => s.id) : [] };   // ราวเหล็กอยู่ท้ายรายการ
}
/** คำสั่ง trip_choice { to } ของทีมชานเมือง : 'on' | 'home' | 'deep' | id ของหลังที่จะค้น */
function chooseSub(w, to) {
  const t = w.town.team, can = subCan(w, t), go = (goal) => { Object.assign(t, { ask: null, work: 0 }, goal); return { ok: true }; };
  if (t.ask === null) return { ok: false, reason: 'no_choice' };
  if (to === 'home') return go({ leg: LEG_BACK });
  if (to === 'on') return can.on ? go({ site: null, part: w.town.suburb.open }) : { ok: false, reason: TRIP_REASON.road };
  if (to === 'deep') return can.deep ? go({ deep: 0 }) : { ok: false, reason: 'no_choice' };
  if (can.sites.includes(to)) return go({ site: to, part: null });
  const s = siteById(w, to);
  return { ok: false, reason: !s?.lot ? TRIP_REASON.none : s.searched ? TRIP_REASON.done : TRIP_REASON.hands2 };
}

/** ถึงกองไฟ : ของเข้าคลัง · ครบทุกคน = ทีมสลาย */
function subHome(w, p, t) {
  if (t.home.includes(p.id)) return;
  if (t.loads.some((l) => l.id === p.id) && p.carry) { bump(hubOf(w).stock, p.carry.res, p.carry.n); p.carry = null; }
  t.home.push(p.id);
  if (t.home.length < t.members.length) return;
  w.history.push({ tick: w.tick, type: 'sub_home', loads: t.loads.map(({ res, n }) => ({ res, n })) });
  w.town.team = null;
  w.rolesDirty = true;
}

/** คนในทีมชานเมืองถึงที่หมายแล้ว ลงมือหนึ่ง tick */
function runSub(w, p, t, minutes, night) {
  if (t.leg === LEG_BACK) return subHome(w, p, t);
  if (t.ask !== null) { if ((w.tick - t.ask) * GAME_META.minutesPerTick >= SUBURB.waitHours * 60) chooseSub(w, 'home'); else if (night) p.state = 'sleep'; return; }
  if (t.site === null) return atSlump(w, t) ? openSlump(w, t) : openPart(w, t);
  if (night) { p.state = 'sleep'; return; }   // นอนในซาก เช้าค้นต่อ
  const s = siteById(w, t.site);
  p.state = 'work';
  p.task = 'gather';
  if (t.deep !== null) { t.deep += minutes; if (t.deep >= SUBURB.deepHours * 60) lotDeep(w, t, s); return; }
  t.work += minutes;
  if (t.work >= lotHours(s) * 60) lotFound(w, t, s);
}

// ---------- หน้าต่างอ่านของ summary.js ----------
/** ป้ายทาง : ถนนเก่าช่องไกลสุดที่เห็น หรือปลายถนนช่วงที่เปิดแล้ว · เปิดครบ = null */
function leadTile(w) {
  const S = w.town.suburb, open = (i) => w.vis[i] === 1 && !hasSite(w, w.map.tiles[i]);
  if (!roadLeft(w)) return null;
  return S.open ? S.street[S.open * SUBURB.partTiles - 1] : S.road.findLast(open) ?? S.road[0];
}
export const suburbSnap = (w) => (w.town?.suburb ? { suburb: { road: w.town.suburb.road, street: w.town.suburb.street, slump: w.town.suburb.slump ?? null, lead: leadTile(w) } } : {});
const lotRow = (w, s) => ({ id: s.id, tile: s.tile, kind: s.lot.kind, part: s.lot.part, dist: hexDist(w.map.start, w.map.tiles[s.tile]), state: s.searched ? 'done' : w.town.team?.sub && w.town.team.site === s.id ? 'team' : 'ruin', got: s.lot.got ? { ...s.lot.got } : null });
function suburbView(w) {
  const S = w.town.suburb, tile = S && leadTile(w);
  if (!S) return null;
  return { open: S.open, parts: SUBURB.parts, lots: lotsOf(w).map((s) => lotRow(w, s)), lead: tile === null ? null : { tile, part: S.open, dist: hexDist(w.map.start, w.map.tiles[partTile(w, S.open)]), road: S.open === 0, plan: scoutPlan(w) } };
}
function subView(w, t) {
  const here = t.site === null ? null : siteById(w, t.site), doing = t.leg === LEG_BACK ? 'back' : t.ask !== null ? 'ask' : t.deep !== null ? 'deep' : t.work > 0 ? 'search' : 'walk';
  const progress = doing === 'deep' ? t.deep / (SUBURB.deepHours * 60) : doing === 'search' ? Math.min(1, t.work / (lotHours(here) * 60)) : 0;
  return { sub: true, members: [...t.members], doing, part: t.part, site: t.site, kind: here?.lot.kind ?? null, progress, free: freeHands(t).length, loads: t.loads.map(({ res, n }) => ({ res, n })), can: subCan(w, t) };
}
/** การ์ดอาคารชานเมือง */
export function lotCard(w, s) {
  const row = lotRow(w, s), t = w.town.team;
  return { ...row, likely: lotKind(s).loot.map(([res]) => res), plan: tripPlan(w, s), hours: lotHours(s), team: t?.sub && t.site === s.id ? subView(w, t) : null };
}
