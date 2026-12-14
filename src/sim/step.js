// step.js — จังหวะของโลก : stepTick (เดิน 1 tick) · command (ทางเดียวที่ผู้เล่นและบอทเปลี่ยนโลก)
// Pure JS : 0 DOM · ticket ถัดไปเพิ่มงานเข้ารายการ MORNING_JOBS และต่อท้าย stepTick
import { BUILDINGS, HOMES, POLICIES, STAGES } from './gameDb.js';
import { foundCamp, isDawn } from './state.js';
import { assignRoles, stepAgents } from './agents.js';
import { clearRouteCache, settleWear, updateFog } from './map.js';
import { cancelSite, dailyProduction, noteShelter, placeSite, planScaffold, stepFires } from './sites.js';
import { campStartMask, stageGoalRows } from './summary.js';
import { dailyForest, dailyWildlife, migratePlantZones, setWorkZone, stepWildlife } from './wildlife.js';
import { migrateFarms, syncFields } from './fields.js';
import { armWarriors, assignHomes, demolishHome, moveHome, planCamp, planHomes, setExpand, upgradeCamp, dailyLife, dailyNeeds, dailyThreats, dailyWeather, giftCommand, stepExposure, stepMeals, stepTeaching, stepThreats, treatPatients } from './hazards.js';

/** ผ่านด่าน : เป้าด่านปัจจุบันครบทุกข้อ (ตรวจทุกเช้า) → w.stage ขยับไปด่านถัดไป (อาคารปลดล็อกตาม BUILDINGS[].stage ซึ่งตรงกับ STAGES[].unlocks) และจดลง history · ด่านสุดท้าย (ไม่จำกัด) ไม่มีเป้า */
function checkStage(w) {
  const i = STAGES.findIndex((s) => s.id === w.stage), def = STAGES[i], next = STAGES[i + 1];
  if (!def || !def.goals || !next) return;
  const rows = stageGoalRows(w);
  if (!rows.length || !rows.every((r) => r.done)) return;
  w.stage = next.id;
  w.stageSince = w.tick;
  w.history.push({ tick: w.tick, type: 'stage', stage: def.id, to: next.id, unlocks: [...def.unlocks] });
}

/** งานประจำเช้า : เรียกตอน tick แรกของช่วงตื่น (แต่ละงานรับ w) · ตรวจว่าทุกคนมีเตียงแล้วหรือยัง (noteShelter) · ล้างแคชเส้นทางก่อน แล้วเดินแปลง/คอก (วันที่ผ่านมา) สุ่มน้ำท่วมของวันนี้ ประเมินความเป็นอยู่ของเมื่อวาน ชีวิต (โต แก่ เกิด ย้ายเข้า) จัดบ้าน โจรและใบสั่งหอก แบ่งอาชีพ นักรบหยิบหอก แล้วหมอยารักษา กล้าไม้โตและตอผุ (ต้นไม้ไม่งอกเอง) สัตว์ป่าเล็ก (ปลาโต กวางออกลูก ฝูงใหม่) */
const MORNING_JOBS = Object.freeze([noteShelter, settleWear, clearRouteCache, planScaffold, dailyProduction, dailyWeather, dailyNeeds, dailyLife, assignHomes, planHomes, planCamp, dailyThreats, syncFields, assignRoles, armWarriors, treatPatients, dailyForest, dailyWildlife, checkStage]);

/** เดินโลก 1 tick : งานประจำเช้า (ถ้าถึงเวลา) · คนทำงาน · กองไฟเผาฟืน แล้วเลื่อนนาฬิกา · ยังเลือกจุดตั้งแคมป์อยู่ = เวลาไม่เดิน */
export function stepTick(w) {
  if (w.pickingCamp) return;
  migratePlantZones(w);
  migrateFarms(w);
  if (isDawn(w)) for (const job of MORNING_JOBS) job(w);
  if (w.homesDirty) { w.homesDirty = false; assignHomes(w); }   // ที่พักเพิ่งเสร็จ : จัดเตียงทันที ไม่รอเช้า (ทุกคนที่ได้เตียงเข้านอนในบ้านคืนนี้)
  if (w.rolesDirty) { delete w.rolesDirty; syncFields(w); assignRoles(w); }   // วาง/ยกเลิก/สร้างเสร็จกลางวัน : แบ่งอาชีพใหม่ทันที (คนเดิมคงอาชีพตาม fillRole · งานที่ถืออยู่ เช่นของที่แบก ทำให้จบก่อน)
  stepAgents(w);
  updateFog(w);
  stepThreats(w);
  stepWildlife(w);
  stepExposure(w);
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
const placeHome = (building) => (!HOMES.playerPlaces && BUILDINGS[building]?.beds ? { ok: false, reason: 'self_built' } : null);

/** settle_camp { tile } : ตั้งแคมป์ที่ช่องที่ campStartMask รับ แล้วโลกเริ่มเดิน (ใช้ได้ครั้งเดียว ตอน w.pickingCamp) */
function settleCamp(w, tile) {
  if (!w.pickingCamp) return { ok: false, reason: 'camp_settled' };
  if (!Number.isInteger(tile) || campStartMask(w)[tile] !== 1) return { ok: false, reason: 'bad_camp' };
  const pile = foundCamp(w, tile);
  w.rev.vis += 1;
  w.rev.nature += 1;
  return { ok: true, siteId: pile.id };
}

/** คำสั่งผู้เล่น → { ok, reason?, siteId? } · รับ settle_camp { tile } (ระหว่างเลือกจุดรับคำสั่งนี้อย่างเดียว) · policy · place { building, tile } · cancel { site } · work_zone { site, tiles } (ชื่อเดิม plant_zone) · expand { on } (หยุด/ขยายหมู่บ้าน) · demolish { site } (รื้อบ้าน) · move_home { site, tile } (ย้ายบ้าน) · gift (ส่งของกำนัลให้คนป่า) · ชนิดอื่นรอ ticket ของมัน */
export function command(w, cmd) {
  if (!cmd || typeof cmd.type !== 'string') return { ok: false, reason: 'bad_command' };
  if (cmd.type === 'settle_camp') return settleCamp(w, cmd.tile);
  if (w.pickingCamp) return { ok: false, reason: 'picking_camp' };
  migratePlantZones(w);
  migrateFarms(w);
  if (cmd.type === 'policy') return setPolicy(w, cmd);
  if (cmd.type === 'place') return markRoles(w, placeHome(cmd.building) || placeSite(w, cmd.building, cmd.tile));
  if (cmd.type === 'cancel') return markRoles(w, cancelSite(w, cmd.site));
  if (cmd.type === 'gift') return giftCommand(w);
  if (cmd.type === 'expand') return setExpand(w, cmd.on !== false);
  if (cmd.type === 'demolish') return markRoles(w, demolishHome(w, cmd.site));
  if (cmd.type === 'move_home') return markRoles(w, moveHome(w, cmd.site, cmd.tile));
  if (cmd.type === 'camp_up') return markRoles(w, upgradeCamp(w));
  if (cmd.type === 'work_zone' || cmd.type === 'plant_zone') return markRoles(w, setWorkZone(w, cmd));
  return { ok: false, reason: 'not_ready' };
}
