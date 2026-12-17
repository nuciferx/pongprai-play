// fields.js — นา บ้านเพาะปลูก สวนส้ม และคอกสัตว์ (กิน ออกลูก เชือด · งานประจำเช้าของแปลงกับคอก) : พืชไร่ 3 อย่างและแผนปลูกของ Path B (PATH_B.crops) · งานของนา (หว่าน · นาดำ ตกกล้า ทำเทือก ถอนกล้า ปักดำ · ดูแล เกี่ยว) · นาโตรายวัน · เขตนาของบ้านเพาะปลูก (นาเกิดและเลิกตามเขต) · แปลงบันทึกเก่า · สวนผักหลังบ้านจั่ว
// ไม่รู้จัก DOM · สุ่มผ่าน rand(w) · ค่าสมดุลอยู่ที่ FARM FARM_SOW PADDY PEN SEASONS GARDEN ใน gameDb.js
import { FARM, FARM_SOW, FIELD_DEFAULT, FIELD_OF_TILE, GAME_META, GARDEN, LIFE_STAGES, PADDY, PATH_B, PEN, SEASONS, TOWN, WORK_ZONE } from './gameDb.js';
import { HEX_DIRS, hexDist, neighbor } from './map.js';
import { ageOf, clockAt, clockOf, daysPerSeasonOf, hasItem, isPathB, lifeStageOf, rand, siteDef } from './state.js';
import { available, canPlace, isDone, ledgerBump, occupiedTiles, placeSite, retireIfEmpty } from './sites.js';
import { setWorkZone, zoneAccepts, zoneMask as wildZoneMask } from './wildlife.js';
import { endJob, laborPerTick, localMinute } from './agents.js';

const MIN_PER_HOUR = 60, EPS = 1e-9, FOOD = 'food', HIDE = 'hide';
const FIELD = 'farm', FARMSTEAD = 'farmstead', PEN_SITE = 'pen';
const siteById = (w, id) => w.sites.find((s) => s.id === id) || null;
export const CROP = Object.freeze({ empty: 0, sown: 1, growing: 2, ripe: 3 });

/** ค่าที่ไม่อยู่ใน gameDb : โตเท่าไรเมื่อวันนั้นไม่มีคนดูแลเลย (ตามสเปก "ครึ่งเดียว") · โตครบกี่ส่วนของ growDays ถึงเปลี่ยนจาก "หว่าน" เป็น "โต" */
const UNTENDED_GROWTH = 0.5, SPROUT_SHARE = 0.5;
/** นาทีดูแลต่อวันที่ถือว่าครบ (ตาม FARM / PEN) */
const TEND_MIN = { farm: FARM.tendHoursPerDay * MIN_PER_HOUR, pen: PEN.tendHoursPerDay * MIN_PER_HOUR };

// ====================== งานของนา ======================
const PADDY_KIND = 'paddy';
const CROPS = PATH_B.crops, [STAPLE_PLAN, ROTATE_PLAN] = PATH_B.cropPlans;
/** พืชหลักของช่อง (Path B) : ที่ลุ่ม = เผือก · ที่อื่น = หัวมัน */
const stapleOf = (w, s) => (w.map.tiles[s.tile].type === CROPS.taro.tile ? CROPS.taro.id : CROPS.tubers.id);
/** แบบแปลงของ site · โหมดเดิมตามชนิดช่อง : 'paddy' นาดำ | 'wheat' นาข้าวสาลี (gameDb FIELD_OF_TILE) · Path B : พืชที่หว่านไว้ (s.cropKind) หรือพืชหลักของช่อง */
export function fieldKind(w, s) {
  if (!isPathB(w)) return FIELD_OF_TILE[w.map.tiles[s.tile].type] || FIELD_DEFAULT;
  return Object.hasOwn(CROPS, s.cropKind || '') ? s.cropKind : stapleOf(w, s);
}
/** พื้นที่เพาะปลูกของ Path B ไม่ใช่สิ่งปลูกสร้าง : ไม่มีช่างมาสร้าง ชาวไร่ไถเปิดดินเองก่อนลงพืชทุกรอบ (PATH_B.fieldWork) */
const isPlot = (w, s) => isPathB(w) && s.type === FIELD;
const isPaddy = (w, s) => !isPathB(w) && fieldKind(w, s) === PADDY_KIND;
/** แถวของพืชในแปลงนี้ (Path B · PATH_B.crops) · โหมดเดิมหรือไม่ใช่แปลง = null */
export const cropDef = (w, s) => (isPathB(w) && s.type === FIELD ? CROPS[fieldKind(w, s)] : null);
/** แผนปลูกของบ้านเพาะปลูก home ('staple' | 'rotate') */
export const cropPlanOf = (home) => home?.cropPlan || STAPLE_PLAN;
/** เริ่มหว่าน (Path B) : บ้านที่ใช้แผน rotate และดินจืดถึงเกณฑ์ = ถั่ว · นอกนั้น = พืชหลักของช่อง */
function chooseCrop(w, s) {
  const home = s.home == null ? null : w.sites.find((h) => h.id === s.home);
  s.cropKind = cropPlanOf(home) === ROTATE_PLAN && soilAt(w, s.tile) <= PATH_B.soil.rotateBelow ? CROPS.beans.id : stapleOf(w, s);
}
/** คำสั่ง crop_plan { site, plan } (เฉพาะ Path B) : ตั้งแผนปลูกของบ้านเพาะปลูก · มีผลตอนหว่านรอบถัดไป */
export function setCropPlan(w, { site, plan }) {
  const home = w.sites.find((s) => s.id === site && s.type === FARMSTEAD && !s.cancelled);
  if (!home) return { ok: false, reason: 'bad_site' };
  if (!PATH_B.cropPlans.includes(plan)) return { ok: false, reason: 'bad_command' };
  home.cropPlan = plan;
  return { ok: true };
}
/** ขั้นก่อนปักดำของนาดำที่ว่างอยู่ (prod.paddy = ลำดับใน PADDY.steps · บันทึกเก่าไม่มี = ขั้นแรก) */
const paddyStep = (s) => PADDY.steps[s.prod.paddy ?? 0];
/** กล้าโตแล้วกี่ส่วน 0..1 (นับจาก tick ที่ตกกล้าเสร็จ prod.seedAt) */
export const seedlingAge = (w, s) => (s.prod.seedAt == null ? 0 : Math.min(1, ((w.tick - s.prod.seedAt) * GAME_META.minutesPerTick) / (PADDY.seedlingHours * MIN_PER_HOUR)));

/** งานของแปลง : 'plough' (Path B · ว่างและยังไม่ไถ) · 'sow' (ว่าง · นาข้าวสาลี) · ขั้นของนาดำที่ว่าง (seedbed puddle pull plant · ถอนกล้าได้เมื่อกล้าโตครบ) · 'harvest' (สุก) · 'tend' (โตอยู่และวันนี้ดูแลยังไม่ครบ) · null */
export function cropAction(s, w) {
  if (s.crop === CROP.empty) {
    if (isPlot(w, s) && !s.prod.tilled) return 'plough';
    if (!isPaddy(w, s)) return 'sow';
    const step = paddyStep(s);
    return step === 'pull' && seedlingAge(w, s) < 1 - EPS ? null : step;
  }
  if (s.crop === CROP.ripe) return 'harvest';
  return s.prod.tended < TEND_MIN.farm - EPS ? 'tend' : null;
}

// ---------- ดินจืด (PATH_B.soil) : ปลูกซ้ำช่องเดิมได้ข้าวน้อยลง · พักช่องแล้วดินคืน ----------
// w.soil = { [idx ช่อง]: จำนวนรอบเกี่ยวที่ดินยังไม่ฟื้น } (เฉพาะ Path B · ช่องที่ไม่มีในนี้ = ดินเต็ม)
/** ความสมบูรณ์ของดินช่อง idx (PATH_B.soil.min..1) · โหมดเดิม = 1 เสมอ */
export const soilAt = (w, idx) => (isPathB(w) ? Math.max(PATH_B.soil.min, 1 - PATH_B.soil.lossPerHarvest * (w.soil?.[idx] || 0)) : 1);
/** อาหารที่แปลงนี้ได้ต่อรอบเกี่ยว · Path B : yield ของพืช × ดิน (ไม่ต่ำกว่า minSoilMult) · ดินหมดและพืชไม่มีขั้นต่ำ = 0 */
function yieldOf(w, s) {
  if (!isPathB(w)) return FARM.yield;
  const def = cropDef(w, s), mult = Math.max(def.minSoilMult, soilAt(w, s.tile));
  return mult > 0 ? Math.max(1, Math.round(def.yield * mult * (magicSeed(w) ? TOWN.seed.yield : 1))) : 0;
}
/** เมล็ดปริศนาจากซากปลูกอยู่ในเมือง (ต้นแบบเมือง) */
const magicSeed = (w) => hasItem(w, TOWN.ruins.home.item);
/** เกี่ยวแล้วดินเปลี่ยนตาม soilDelta ของพืช : + จืดลง · − ฟื้น (ดินเต็มแล้ว = ไม่เก็บคีย์) */
function tireSoil(w, s) {
  if (!isPathB(w)) return;
  w.soil ??= {};
  w.soil[s.tile] = (w.soil[s.tile] || 0) + cropDef(w, s).soilDelta;
  if (w.soil[s.tile] <= 0) delete w.soil[s.tile];
}
/** ต้นฤดู (Path B) : ช่องที่ไม่มีนาแล้วดินฟื้น restPerSeason รอบ */
function restSoil(w) {
  const planted = new Set(w.sites.filter((s) => s.type === FIELD && !s.cancelled).map((s) => s.tile));
  for (const idx of Object.keys(w.soil || {}).map(Number)) {
    if (planted.has(idx)) continue;
    w.soil[idx] -= PATH_B.soil.restPerSeason;
    if (w.soil[idx] <= 0) delete w.soil[idx];
  }
}
/** ดินของนา หรือค่าเฉลี่ยของนาทุกแปลงในบ้านเพาะปลูก (0..1) · อาคารอื่น โหมดเดิม บ้านที่ยังไม่มีนา = null */
export function soilView(w, s) {
  if (!isPathB(w) || ![FIELD, FARMSTEAD].includes(s.type)) return null;
  const fields = s.type === FIELD ? [s] : w.sites.filter((f) => f.type === FIELD && f.home === s.id && !f.cancelled);
  return fields.length ? fields.reduce((n, f) => n + soilAt(w, f.tile), 0) / fields.length : null;
}

/** เกี่ยวเสร็จ : ข้าวที่ยังไม่เข้า stock ระหว่างเกี่ยว (prod.reaped) เข้าทั้งหมด รวมทั้งรอบ = yieldOf */
function harvest(w, s) {
  const rest = yieldOf(w, s) - (s.prod.reaped || 0);
  if (rest > 0) ledgerBump(w, s, FOOD, rest, 'made');
  if ('reaped' in s.prod) s.prod.reaped = 0;   // นาข้าวสาลีไม่มีค่านี้ (ไม่เพิ่มช่องในบันทึก)
  s.crop = CROP.empty;
  s.prod.growth = 0;
  s.seeds = [];
  if (isPlot(w, s)) clearTilth(s);
  tireSoil(w, s);
}

/** ดินที่ไถไว้ใช้ไม่ได้แล้ว (เกี่ยวเสร็จ น้ำท่วม) : ต้องไถใหม่ก่อนลงพืช · worn = พืชรอบก่อน (ภาพ : ร่องเก่ากับซากพืชยังเห็นจนไถใหม่) */
export function clearTilth(s) {
  if (s.prod.tilled) s.prod.worn = s.cropKind || 1;
  delete s.prod.tilled;
}

function sow(w, s) {
  scatterSeeds(w, s, FARM_SOW.spots);
  s.crop = CROP.sown;
  s.prod.growth = 0;
}

/** นาดำเกี่ยวไปแล้ว share ส่วน : ข้าวเข้า stock ตามแถวที่เกี่ยวแล้ว (ปัดลง) */
function reapShare(w, s, share) {
  const due = Math.floor(yieldOf(w, s) * share), add = due - (s.prod.reaped || 0);
  if (add <= 0) return;
  ledgerBump(w, s, FOOD, add, 'made');
  s.prod.reaped = due;
}

const PLOT_HOURS = PATH_B.fieldWork.hours;
/** ชั่วโมงแรงงานของงาน */
const hoursOf = (w, s, action) => (isPlot(w, s) && action in PLOT_HOURS ? PLOT_HOURS[action] : action === 'sow' ? FARM.sowHours : action === 'harvest' ? FARM.harvestHours : PADDY.hours[action]);

/** ระหว่างทำ (share = ส่วนที่ทำแล้ว 0..1) : หว่าน/ปักดำ = จุดต้นข้าวเพิ่มตามส่วน · เกี่ยวนาดำ = ข้าวเข้า stock ตามแถว · ตกกล้า = ล้างจุดต้นข้าวรอบก่อน */
function during(w, s, action, share) {
  if (action === 'sow' || action === 'plant') scatterSeeds(w, s, Math.ceil(FARM_SOW.spots * Math.min(1, share)));
  else if (action === 'harvest' && isPaddy(w, s)) reapShare(w, s, share);
  else if (action === 'seedbed' && s.seeds && s.seeds.length) s.seeds = [];
}

/** งานครบเวลา : หว่าน/ปักดำ = ลงนาแล้ว · เกี่ยว · ขั้นอื่นของนาดำ = เลื่อนไปขั้นถัดไป (ตกกล้าเสร็จ = เริ่มนับอายุกล้า) */
function finish(w, s, action) {
  if (action === 'harvest') return harvest(w, s);
  if (action === 'plough') { s.prod.tilled = 1; return undefined; }
  if (action === 'sow') return sow(w, s);
  if (action === 'plant') { s.prod.paddy = 0; delete s.prod.seedAt; return sow(w, s); }
  if (action === 'seedbed') s.prod.seedAt = w.tick;
  s.prod.paddy = PADDY.steps.indexOf(action) + 1;
  return undefined;
}

/** นาดำและแปลงของ Path B : งานเปลี่ยน (เช่นน้ำท่วมล้างนากลางรอบ) = เริ่มนับเวลาของงานใหม่ · บันทึกเก่าไม่มี prod.step = นับต่อจากเดิม */
function paddyKeep(w, s, action) {
  if (!isPaddy(w, s) && !isPlot(w, s)) return;
  if (s.prod.step != null && s.prod.step !== action) { s.prod.cycle = 0; s.prod.reaped = 0; }
  s.prod.step = action;
}

// ---------- นาหว่าน (H7) : จุดต้นข้าวเก็บใน s.seeds = [[ox, oy, size]] · ox oy = ระยะจากกึ่งกลางช่อง (หน่วยผัง) ----------
const TWO_PI = Math.PI * 2, WOBBLE_WAVES = 3, SEED_DIGITS = 1000;
const round3 = (v) => Math.round(v * SEED_DIGITS) / SEED_DIGITS;

/** จุดต้นข้าว 1 จุดตกที่ไหน : มุมสุ่ม · รัศมีสุ่มแล้วดึงเข้ากลาง (centerBias) · ขอบแปลงผันผวนตามมุม (wobble 2 คลื่น + เฟสสุ่มประจำแปลง) ทำให้ขอบนาไม่เป็นวงกลมหรือสี่เหลี่ยม */
function seedSpot(w, phase) {
  const ang = rand(w) * TWO_PI, r = rand(w) ** FARM_SOW.centerBias, [lo, hi] = FARM_SOW.size;
  const edge = 1 + FARM_SOW.edgeWobble * (Math.sin(ang * 2 + phase) * 0.6 + Math.sin(ang * WOBBLE_WAVES + phase * 2) * 0.4);
  const reach = FARM_SOW.radius * edge * r;
  return [round3(Math.cos(ang) * reach), round3(Math.sin(ang) * reach), round3(lo + rand(w) * (hi - lo))];
}

/** หว่านเพิ่มจนมีจุดครบ target (ไม่เกิน FARM_SOW.spots) · เฟสขอบแปลงสุ่มครั้งแรกแล้วจำไว้ใน s.prod.sowPhase */
function scatterSeeds(w, s, target) {
  s.seeds ??= [];
  if (s.seeds.length >= target) return;
  s.prod.sowPhase ??= round3(rand(w) * TWO_PI);
  while (s.seeds.length < Math.min(target, FARM_SOW.spots)) s.seeds.push(seedSpot(w, s.prod.sowPhase));
}

/** งานของแปลง : หว่าน (FARM.sowHours) หรือขั้นของนาดำ (PADDY.hours) · เกี่ยว (harvestHours) · ดูแล (นับนาทีของวัน) · คืนนาทีที่ใช้จริง */
export function farmStep(w, s, minutes) {
  const action = cropAction(s, w);
  if (!action) return 0;
  if (action === 'tend') return addTended(s, minutes);
  paddyKeep(w, s, action);
  if (action === 'plough' && s.prod.cycle <= 0) chooseCrop(w, s);   // เลือกพืชตอนลงมือไถ : ร่องถูกแบบของพืช (ยกร่อง · ร่องน้ำ)
  const total = hoursOf(w, s, action) * MIN_PER_HOUR;
  const step = Math.max(0, Math.min(minutes, total - s.prod.cycle));
  s.prod.cycle += step;
  during(w, s, action, s.prod.cycle / total);
  if (s.prod.cycle < total - EPS) return step;
  s.prod.cycle = 0;
  finish(w, s, action);
  return step;
}

/** ภาพนาดำของแปลงที่เสร็จแล้ว (snapshot) : step = ขั้นที่กำลังอยู่ก่อนปักดำเสร็จ (null = ลงนาแล้ว) · done = ส่วนที่ทำแล้วของขั้นนั้น 0..1
 *  seedling = อายุกล้า 0..1 · sheaves = ฟ่อนข้าวที่ยังอยู่ใน stock ของนา · ไม่ใช่นาดำ = null */
export function paddyView(w, s) {
  if (s.type !== FIELD || !isPaddy(w, s)) return null;
  const step = s.crop === CROP.empty ? paddyStep(s) : null, food = s.stock[FOOD] || 0;
  const done = step ? Math.min(1, s.prod.cycle / (PADDY.hours[step] * MIN_PER_HOUR)) : 0;
  return { step, done: Math.round(done * SEED_DIGITS) / SEED_DIGITS, seedling: Math.round(seedlingAge(w, s) * SEED_DIGITS) / SEED_DIGITS, sheaves: Math.ceil(food / PADDY.sheafFood) };
}

/** งานที่ชาวไร่กำลังทำที่นานี้ (ชื่อท่าใน snapshot) : Path B = plough sow tend และวิธีเก็บของพืช (reap : dig lift pick) · โหมดเดิม = sow seedbed puddle pull plant tend harvest · ไม่มีงาน = 'tend' */
export function farmTask(w, s) {
  const action = cropAction(s, w) || 'tend';
  return action === 'harvest' && isPlot(w, s) ? cropDef(w, s).reap : action;
}

/** ช่องข้างที่เป็นแปลงของบ้านเดียวกันและพื้นสูงเท่ากัน (บิต e = ด้าน e ของ HEX_DIRS) : ภาพวาดดินต่อกันเป็นผืนเดียว */
function plotJoins(w, s) {
  const t = w.map.tiles[s.tile];
  return HEX_DIRS.reduce((mask, _, e) => {
    const n = neighbor(w.map, t, e), f = n && n.type === t.type && n.h === t.h && w.sites.find((x) => x.tile === n.idx && x.type === s.type && x.home === s.home && !x.cancelled);
    return f ? mask | (1 << e) : mask;
  }, 0);
}
/** ภาพแปลงของ Path B (snapshot) : task = งานที่แปลงรออยู่ · done = ส่วนที่ทำแล้วของงานนั้น 0..1 · tilled = ไถแล้ว · worn = พืชรอบก่อนที่ทิ้งร่องกับซากไว้ (null = ยังไม่เคยไถ) · lay = เลขที่แปลงบ้านเดียวกันใช้ร่วม (ทิศร่อง)
 *  planted = ลงพืชครบแล้ว · grow = ระยะโต 0..1 · ripe · joins = ด้านที่ต่อกับแปลงข้าง ๆ · โหมดเดิม = null */
export function plotView(w, s) {
  if (!isPlot(w, s)) return null;
  const task = cropAction(s, w), same = s.prod.step == null || s.prod.step === task, r = (v) => Math.round(Math.max(0, Math.min(1, v)) * SEED_DIGITS) / SEED_DIGITS;
  const done = task === 'tend' ? s.prod.tended / TEND_MIN.farm : task && same ? s.prod.cycle / (hoursOf(w, s, task) * MIN_PER_HOUR) : 0;
  return { task, done: r(done), tilled: !!s.prod.tilled, worn: s.prod.worn || null, lay: s.home ?? s.id, planted: s.crop !== CROP.empty, grow: r(s.prod.growth / FARM.growDays), ripe: s.crop === CROP.ripe, joins: plotJoins(w, s) };
}


// ====================== นาโตรายวัน ======================
const seasonMult = (id) => SEASONS.find((x) => x.id === id).farmMult;

/** แปลงโตของเมื่อวาน : วันละ farmMult ของฤดูนั้น × (ครึ่งเดียวถ้าไม่มีคนดูแล · เต็มเมื่อดูแลครบวัน) · สุกเมื่อสะสมถึง growDays */
export function growCrop(w, s, season) {
  const p = s.prod;
  if (s.crop !== CROP.empty && !(s.seeds && s.seeds.length)) scatterSeeds(w, s, FARM_SOW.spots);   // บันทึกเก่าที่ปลูกไว้ก่อนมีนาหว่าน
  if (s.crop === CROP.sown || s.crop === CROP.growing) {
    const care = UNTENDED_GROWTH + (1 - UNTENDED_GROWTH) * Math.min(1, p.tended / TEND_MIN.farm);
    p.growth = Math.min(FARM.growDays, p.growth + seasonMult(season) * care * (magicSeed(w) ? TOWN.seed.growth : 1));
    s.crop = p.growth >= FARM.growDays - EPS ? CROP.ripe : p.growth >= FARM.growDays * SPROUT_SHARE ? CROP.growing : CROP.sown;
  }
  p.tended = 0;
}


// ---------- เขตนา : บ้านเพาะปลูก (farmstead) เป็นเจ้าของนา (farm · auto · site.home = id บ้าน) ----------
/** นาของบ้าน home ที่ช่อง idx (ยังไม่ยกเลิก) · ไม่มี = null */
export function fieldAt(w, home, idx) {
  if (!WORK_ZONE[home.type]?.fields) return null;
  return w.sites.find((s) => s.type === FIELD && s.home === home.id && s.tile === idx && !s.cancelled) || null;
}

/** ช่อง idx วางนาของบ้าน home ได้จริงไหม (Path B) : zoneAccepts ไม่ดูขอบลาด ช่องแบบนั้นอยู่ในเขตแล้วไม่มีวันได้นา · มีนาของบ้านนี้อยู่แล้ว = ได้ · โหมดเดิมและอาคารอื่น = true */
const fieldFits = (w, home, idx, occ) => !isPathB(w) || home?.type !== FARMSTEAD || fieldAt(w, home, idx) !== null || canPlace(w, FIELD, idx, occ, true).ok;
/** zoneMask ที่ตัดช่องวางนาไม่ได้ออก (มาสก์ที่ UI ไฮไลต์) */
export function zoneMask(w, siteId) {
  const mask = wildZoneMask(w, siteId), home = w.sites.find((s) => s.id === siteId), occ = occupiedTiles(w);
  if (mask) mask.forEach((ok, idx) => { if (ok && !fieldFits(w, home, idx, occ)) mask[idx] = 0; });
  return mask;
}
/** คำสั่ง work_zone : ช่องที่วางนาไม่ได้ถูกข้ามและนับเหมือนช่องอื่นที่ไม่รับ */
export function orderZone(w, cmd) {
  if (!isPathB(w) || !Array.isArray(cmd.tiles)) return setWorkZone(w, cmd);
  const home = w.sites.find((s) => s.id === cmd.site), occ = occupiedTiles(w), asked = new Set(cmd.tiles), tiles = [...asked].filter((idx) => fieldFits(w, home, idx, occ));
  const r = setWorkZone(w, { ...cmd, tiles });
  return r.ok ? { ...r, skipped: asked.size - r.kept } : r;
}

/** เลือกช่องทำไร่ n ช่องให้ติดกันเป็นผืน (Path B) : เริ่มจาก keep (ช่องที่มีอยู่) แล้วต่อทีละช่อง เอาช่องที่ติดกับผืนเดิมหลายด้านและพื้นแบบเดียวกันก่อน แล้วใกล้บ้าน */
function growParcel(w, home, n, keep = []) {
  const at = w.map.tiles[home.tile], occ = occupiedTiles(w), got = new Set(keep);
  const free = w.map.tiles.filter((t) => hexDist(t, at) <= siteDef(home).workRadius && zoneAccepts(w, home, t.idx) && fieldFits(w, home, t.idx, occ));
  const score = (t) => HEX_DIRS.reduce((k, _, e) => { const q = neighbor(w.map, t, e); return k + (q && got.has(q.idx) ? (q.type === t.type && q.h === t.h ? 2 : 1) : 0); }, 0);
  while (got.size < n) {
    const next = free.filter((t) => !got.has(t.idx)).map((t) => ({ t, k: score(t) })).sort((a, b) => b.k - a.k || hexDist(a.t, at) - hexDist(b.t, at) || a.t.idx - b.t.idx)[0];
    if (!next) break;
    got.add(next.t.idx);
  }
  return [...got].sort((a, b) => a - b);
}
/** ขนาดไร่ตามจำนวนช่อง : ขนาดเล็กสุดที่ครอบจำนวนช่องนั้น */
export const fieldSizeOf = (home) => Object.values(PATH_B.fieldSizes).find((z) => (home.zone?.length || 0) <= z.tiles) || PATH_B.fieldSizes.large;
/** คำสั่ง field_size { site, size } (Path B) : ขยาย = ต่อจากผืนเดิม · ลด = คืนช่องที่ยังไม่ได้ปลูกและไกลบ้านก่อน (ช่องที่ปลูกอยู่คืนทีหลังสุด) */
export function setFieldSize(w, { site, size }) {
  const home = w.sites.find((s) => s.id === site && s.type === FARMSTEAD && isDone(s) && !s.cancelled), want = Object.hasOwn(PATH_B.fieldSizes, size || '') ? PATH_B.fieldSizes[size].tiles : 0;
  if (!home || !want) return { ok: false, reason: home ? 'bad_command' : 'bad_site' };
  const at = w.map.tiles[home.tile], planted = (idx) => (fieldAt(w, home, idx)?.crop ? 1 : 0), far = (idx) => hexDist(w.map.tiles[idx], at);
  const keep = [...(home.zone || [])].sort((a, b) => planted(b) - planted(a) || far(a) - far(b) || a - b).slice(0, want), zone = growParcel(w, home, want, keep);
  if (zone.length <= keep.length && want > keep.length) return { ok: false, reason: 'no_land' };
  return setWorkZone(w, { site, tiles: zone });
}

/** เขตนาเริ่มต้นของบ้านที่เพิ่งเสร็จ : start ช่องที่รับได้ใกล้บ้านที่สุด (เท่ากัน = idx น้อยกว่า) */
function startZone(w, home) {
  if (isPathB(w)) return growParcel(w, home, siteDef(home).fields.start);
  const at = w.map.tiles[home.tile], near = (t) => hexDist(t, at), occ = occupiedTiles(w);
  return w.map.tiles.filter((t) => near(t) <= siteDef(home).workRadius && zoneAccepts(w, home, t.idx) && fieldFits(w, home, t.idx, occ))
    .sort((a, b) => near(a) - near(b) || a.idx - b.idx).slice(0, siteDef(home).fields.start).map((t) => t.idx).sort((a, b) => a - b);
}

/** เลิกนา : ยกเลิก (ข้าวที่ค้างหาย) แล้วลบเมื่อของในกองหมด */
function dropField(w, f) {
  f.cancelled = true;
  f.workers = [];
  retireIfEmpty(w, f);
}

/** แปลงของ Path B เป็นที่ดิน ไม่ต้องก่อสร้าง : พร้อมให้ชาวไร่มาไถทันที (โหมดเดิม = ช่างสร้างนาตามเดิม) */
function openField(w, id) {
  const f = id == null ? null : siteById(w, id);
  if (!f || !isPathB(w)) return;
  Object.assign(f, { stage: 'done', progress: 1, need: {} });
  w.rolesDirty = true;
}

/** นาให้ตรงเขต (เช้า · หลังคำสั่ง · สร้างเสร็จกลางวัน) : บ้านเสร็จที่ยังไม่เคยมีเขต → เขตเริ่มต้น · ช่องในเขตที่ยังไม่มีนา → วางนา · นาที่หลุดเขตหรือบ้านหายแล้ว → เลิก
 *  นาที่ไม่มีบ้าน (site.home ไม่มีค่า · ฉากเทส) ไม่ถูกแตะ */
export function syncFields(w) {
  const homes = w.sites.filter((s) => s.type === FARMSTEAD && isDone(s) && !s.cancelled);
  for (const home of homes) {
    home.zone ??= startZone(w, home);
    for (const idx of home.zone) if (!fieldAt(w, home, idx)) openField(w, placeSite(w, FIELD, idx, true, home.id).siteId);
  }
  for (const f of w.sites.filter((s) => s.type === FIELD && s.home != null && !s.cancelled)) {
    const home = homes.find((h) => h.id === f.home) || (isPathB(w) && w.sites.find((h) => h.id === f.home && h.wrecked && h.zone && !h.cancelled));   // บ้านโดนน้ำท่วมรอซ่อม : ที่ดินกับพืชยังอยู่
    if (!home || !home.zone.includes(f.tile)) dropField(w, f);
  }
}

/** ต้นแบบเมือง : บ้านเพาะปลูกที่มีมาแต่แรกมีแปลงปลูกไว้แล้ว TOWN.sown.fields แปลง โตแล้ว TOWN.sown.growth วัน (ครั้งเดียวตอนเริ่ม) */
export function prepareFields(w) {
  if (!w.town || w.town.sown) return;
  w.town.sown = true;
  for (const s of w.sites) if (s.type === FARMSTEAD) s.cropPlan = ROTATE_PLAN;   // ปลูกซ้ำอย่างเดียวดินหมดใน 25 วัน แล้วเมืองอดทั้งเมือง
  syncFields(w);
  for (const f of w.sites.filter((s) => s.type === FIELD).slice(0, TOWN.sown.fields)) {
    chooseCrop(w, f);
    f.prod.tilled = 1;
    sow(w, f);
    f.prod.growth = TOWN.sown.growth;
    f.crop = CROP.growing;
  }
}
/** ปลูกเมล็ดปริศนา : แปลงที่ปลูกอยู่โตขึ้นทันที TOWN.seed.boost วัน (เห็นผลตอนนั้นเลย) */
export function boostFields(w) {
  for (const f of w.sites) {
    if (f.type !== FIELD || (f.crop !== CROP.sown && f.crop !== CROP.growing)) continue;
    f.prod.growth = Math.min(FARM.growDays, f.prod.growth + TOWN.seed.boost);
    f.crop = f.prod.growth >= FARM.growDays - EPS ? CROP.ripe : CROP.growing;
  }
}

/** บันทึกก่อนมีบ้านเพาะปลูก (ไม่มี w.fieldsV) : แปลงเดิมทุกแปลงกลายเป็นบ้านเพาะปลูกบนช่องเดิม (ข้าวที่ปลูกค้างหาย) · เขตนาเริ่มต้นตั้งตอน syncFields · ทำครั้งเดียว */
export function migrateFarms(w) {
  if ('fieldsV' in w) return;
  w.fieldsV = 1;
  for (const s of w.sites) {
    if (s.type !== FIELD) continue;
    Object.assign(s, { type: FARMSTEAD, crop: null, workers: [] });
    delete s.seeds;
  }
}


// ====================== สวนส้ม (TOWN.orchard) : ปลูกครั้งเดียว เก็บทุกปี ======================
// บ้านเพาะปลูก home.orchard = ขนาดสวน ('small' ...) · แปลงสวน = site 'orchard' (home = id บ้าน) · ต้นเก่า = ซากสวนส้มร้างที่ค้นแล้ว
// s.tree = { n ต้น, phase, work นาทีของงานที่ค้าง, water นาทีรดน้ำวันนี้, age วันโต (young), days care = วันและส่วนที่ดูแลของรอบผลนี้, covered, rough (ปีนี้ยังไม่ได้ตัดแต่ง), old, quick = วันที่เหลือจนผลรอบฟื้นต้นสุก, got ผลที่เก็บแล้ว }
// phase : dig → plant → young → rest → bloom → green → ripe → picked → rest … · ต้นเก่าเริ่มที่ wild
const ORCHARD = 'orchard', OR = TOWN.orchard;
const TREE_JOB = Object.freeze({ dig: 'dig', plant: 'plant', ripe: 'pick', picked: 'prune', wild: 'prune' });
const newTree = (n, old = false) => ({ n, phase: old ? 'wild' : 'dig', work: 0, water: 0, age: 0, days: 0, care: 0, ...(old ? { old: 1 } : {}) });
const waterMin = (t) => t.n * OR.hours.water * MIN_PER_HOUR;
const frostNear = (w) => { const c = clockOf(w); return c.season === 'winter' || (c.season === 'rain' && c.day >= OR.frost.coverDay); };
/** งานของต้นส้มที่ site นี้ : dig plant cover water pick prune · ไม่มี = null */
export function orchardAction(w, s) {
  const t = s.tree;
  if (TREE_JOB[t.phase]) return TREE_JOB[t.phase];
  if (t.phase === 'young' && !t.covered && frostNear(w)) return 'cover';
  return t.phase !== 'rest' && t.water < waterMin(t) - EPS ? 'water' : null;
}
const treeMinutes = (t, job) => (t.phase === 'wild' ? OR.old.prune : t.old && job === 'pick' ? OR.old.pick : t.n * OR.hours[job]) * MIN_PER_HOUR;
/** ผลของรอบนี้ทั้งช่อง : ดูแลครบทุกวัน = เต็ม */
const fruitOf = (t) => Math.round((t.old ? OR.old.fruit : t.n * OR.fruit) * (OR.poor + (1 - OR.poor) * (t.days ? t.care / t.days : 0)) * (t.rough ? OR.unpruned : 1));
function noteTree(w, s, type, extra = {}) {
  if (!w.history.some((h) => h.type === type && w.tick - h.tick < GAME_META.ticksPerDay * 2)) w.history.push({ tick: w.tick, type, site: s.id, ...extra });
}
/** งานหนึ่งเสร็จทั้งช่อง → ระยะถัดไป */
function treeDone(w, s, job) {
  const t = s.tree;
  t.work = 0;
  if (job === 'dig') t.phase = 'plant';
  else if (job === 'plant') { t.phase = 'young'; noteTree(w, s, 'orchard_plant'); }
  else if (job === 'cover') t.covered = 1;
  else if (job === 'pick') { t.phase = 'picked'; t.got = 0; noteTree(w, s, 'orchard_pick'); }
  else if (t.phase === 'wild' && !s.picked) Object.assign(t, { phase: 'green', quick: OR.old.ripeDays, days: 0, care: 0 });
  else { t.phase = 'rest'; t.trim = 1; delete t.rough; }
}
function orchardStep(w, s, minutes) {
  const t = s.tree, job = orchardAction(w, s);
  if (!job) return 0;
  if (job === 'water') { const step = Math.min(minutes, waterMin(t) - t.water); t.water += step; return step; }
  const total = treeMinutes(t, job), step = Math.max(0, Math.min(minutes, total - t.work));
  t.work += step;
  if (job === 'pick') {   // ผลเข้ากองของสวนทีละต้นตามที่เก็บแล้ว
    const due = Math.floor(fruitOf(t) * Math.min(1, t.work / total) + EPS);
    if (due > (t.got || 0)) { ledgerBump(w, s, FOOD, due - (t.got || 0), 'made'); t.got = due; }
  }
  if (t.work >= total - EPS) treeDone(w, s, job);
  return step;
}
/** ต้นส้มของเมื่อวาน (season = ฤดูของเมื่อวาน) : ต้นเล็กโตตามน้ำ หน้าหนาวที่ไม่ได้คลุม = ถอยหลัง · ต้นโตแล้วเปลี่ยนระยะตามฤดู */
function growTree(w, s, season, newSeason) {
  const t = s.tree, cared = Math.min(1, t.water / waterMin(t)), now = clockOf(w).season;
  t.water = 0;
  if (t.phase === 'young') {
    const step = OR.dry + (1 - OR.dry) * cared;
    if (season !== 'winter') t.age += step; else if (t.covered) t.age += step * OR.frost.covered; else { t.age = Math.max(0, t.age - OR.frost.loss); noteTree(w, s, 'orchard_frost'); }
    if (newSeason && now === 'spring') delete t.covered;
    if (t.age >= OR.growDays - EPS) { t.phase = 'rest'; delete t.covered; }
    else return;
  }
  if (t.phase === 'bloom' || t.phase === 'green') { t.days += 1; t.care += cared; }
  if (t.quick != null) { t.quick -= 1; if (t.quick <= 0) { delete t.quick; t.phase = 'ripe'; } return; }
  const next = OR.season[now];
  if (next === 'bloom' && ['rest', 'ripe', 'picked'].includes(t.phase)) {   // ผลที่ไม่มีใครเก็บร่วงหมดก่อนออกดอกใหม่
    if (t.phase === 'picked') t.rough = 1;
    delete t.trim;
    Object.assign(t, { phase: 'bloom', work: 0, days: 0, care: 0, got: 0 });
    noteTree(w, s, 'orchard_bloom');
  } else if ((t.phase === 'bloom' && next === 'green') || (t.phase === 'green' && next === 'ripe')) t.phase = next;
}
/** ซากสวนส้มร้างถูกค้นแล้ว : ต้นเก่าหนึ่งต้นกลับมามีคนดูแลได้ */
export const wakeGrove = (w, s) => { s.tree ??= newTree(1, true); w.rolesDirty = true; };
const orchardsOf = (w, home) => w.sites.filter((s) => s.type === ORCHARD && s.home === home.id && !s.cancelled);
/** ช่องปลูกส้มถัดไปของบ้าน : ติดสวนเดิมและพื้นแบบเดียวกันก่อน แล้วใกล้บ้าน · วงใกล้ไม่มีที่ = ขยายวง · ไม่มีเลย = null */
function orchardSpot(w, home) {
  const at = w.map.tiles[home.tile], occ = occupiedTiles(w), own = new Set(orchardsOf(w, home).map((s) => s.tile));
  const near = (t) => HEX_DIRS.reduce((k, _, e) => { const q = neighbor(w.map, t, e); return k + (q && own.has(q.idx) ? (q.h === t.h ? 2 : 1) : 0); }, 0);
  for (const r of OR.radius) {
    const free = w.map.tiles.filter((t) => hexDist(t, at) <= r && canPlace(w, ORCHARD, t.idx, occ, true).ok);
    if (free.length) return free.map((t) => ({ t, k: near(t) })).sort((a, b) => b.k - a.k || hexDist(a.t, at) - hexDist(b.t, at) || a.t.idx - b.t.idx)[0].t.idx;
  }
  return null;
}
/** คำสั่ง orchard_size { site, size } (เมืองที่มีกล้าส้มแล้ว) : ใหญ่ขึ้น = ชาวไร่ลงกล้าเพิ่มในช่องถัดไป · เล็กลง = เลิกช่องที่ปลูกหลังสุดก่อน */
export function setOrchardSize(w, { site, size }) {
  const home = w.sites.find((s) => s.id === site && s.orchard && !s.cancelled);
  if (!home || !Object.hasOwn(OR.sizes, size || '')) return { ok: false, reason: home ? 'bad_command' : 'bad_site' };
  return plantOrchard(w, home, size);
}
/** ตั้งสวนส้มของบ้าน home ให้ได้ขนาด size (ชื่อใน TOWN.orchard.sizes) */
export function plantOrchard(w, home, size = OR.sizes.small.id) {
  const want = OR.sizes[size].tiles, have = orchardsOf(w, home);
  for (const s of have.slice(want)) dropField(w, s);
  let n = Math.min(want, have.length);
  for (; n < want; n++) {
    const idx = orchardSpot(w, home), id = idx === null ? null : placeSite(w, ORCHARD, idx, true, home.id).siteId;
    if (id == null) break;
    openField(w, id);
    siteById(w, id).tree = newTree(OR.perTile);
  }
  if (n < want && n === have.length && n > 0) return { ok: false, reason: 'no_land' };
  home.orchard = size;
  w.rolesDirty = true;
  return { ok: true };
}
/** ภาพและการ์ดของต้นส้ม (snapshot) : n ต้น · phase · task งานที่รอ · done ส่วนที่ทำแล้ว 0..1 · age ระยะโต 0..1 (โตแล้ว = 1) · covered · old · wait = อีกกี่วันผลสุก (ยังบอกไม่ได้ = null) */
export function orchardView(w, s) {
  const t = s.tree;
  if (!t) return s.ruin === TOWN.ruins.grove.id ? { n: 1, phase: 'wild', task: null, done: 0, age: 1, covered: false, old: true, trimmed: false, wait: null } : null;   // ยังไม่ค้น : เห็นต้นเก่ารกอยู่กลางสวน
  const task = orchardAction(w, s), c = clockOf(w), left = SEASONS.length * daysPerSeasonOf(w) - (c.seasonIndex * daysPerSeasonOf(w) + c.day - 1) - daysPerSeasonOf(w);
  const r = (v) => Math.round(Math.max(0, Math.min(1, v)) * SEED_DIGITS) / SEED_DIGITS, total = task && task !== 'water' ? treeMinutes(t, task) : 0;
  return { n: t.n, phase: t.phase, task, done: r(total ? t.work / total : task === 'water' ? t.water / waterMin(t) : 0), age: ['dig', 'plant'].includes(t.phase) ? 0 : t.phase === 'young' ? r(t.age / OR.growDays) : 1, covered: !!t.covered, old: !!t.old, trimmed: !!t.trim, ...(s.type === ORCHARD ? { joins: plotJoins(w, s) } : {}), wait: t.quick != null ? Math.ceil(t.quick) : t.phase === 'bloom' || t.phase === 'green' ? left : null };
}

// ====================== สวนผักหลังบ้าน (GARDEN · บ้านจั่ว) ======================
// แปลงผักเป็นส่วนหนึ่งของช่องบ้านเอง (site.garden) ไม่กินช่องอื่น ไม่ต้องวาง ไม่ขวางทาง · บ้านที่ไม่มี site.garden (บันทึกเก่า บ้านที่เพิ่งเสร็จ) = แปลงว่างรอหว่าน
// site.garden = { crop (CROP), work (นาทีแรงงานของหว่าน/เก็บที่ทำไปแล้ว), tended (นาทีดูแลวันนี้), growth (วันโตสะสม) }
// ความคืบหน้าเดินเฉพาะตอนมีคนลงมือ (กฎเหล็ก 3) : หว่าน/เก็บ = นาทีแรงงาน · โตรายเช้าตามส่วนที่ดูแลเมื่อวาน (ไม่มีใครดูแลเลย = ไม่โต) · ผลผลิตเข้า site.stock ของบ้าน แล้วคนขนไปคลัง (คำขอ store)
const GARDEN_KEEPER = Object.freeze({ kid: 'kid', mother: 'mother' });
const KID_AGE = LIFE_STAGES.child.workFromAge, FEMALE = 'f';

/** บ้านนี้มีแปลงผักที่ใช้ได้ (ชนิดอยู่ใน GARDEN.homes · เสร็จแล้ว · ไม่ถูกยกเลิก) */
export const hasGarden = (s) => GARDEN.homes.includes(s.type) && isDone(s) && !s.cancelled;
const gardenState = (s) => (s.garden ??= { crop: CROP.empty, work: 0, tended: 0, growth: 0 });

/** งานของแปลงผัก : 'sow' (ว่าง) · 'harvest' (สุก) · 'tend' (โตอยู่และวันนี้ดูแลยังไม่ครบ GARDEN.tendMin) · null */
export function gardenAction(s) {
  const g = s.garden;
  if (!g || g.crop === CROP.empty) return 'sow';
  if (g.crop === CROP.ripe) return 'harvest';
  return g.tended < GARDEN.tendMin - EPS ? 'tend' : null;
}

/** ผู้ดูแลลงมือ `minutes` นาทีแรงงาน : ดูแล = นับนาทีของวัน · หว่าน/เก็บ = ครบเวลาแล้วเปลี่ยนขั้น (เก็บเสร็จ = อาหาร GARDEN.yield เข้า stock ของบ้าน ลง ledger.made) · คืนนาทีที่ใช้จริง */
export function gardenStep(w, s, minutes) {
  const action = gardenAction(s), g = gardenState(s);
  if (!action) return 0;
  if (action === 'tend') { const step = Math.max(0, Math.min(minutes, GARDEN.tendMin - g.tended)); g.tended += step; return step; }
  const total = action === 'sow' ? GARDEN.sowMin : GARDEN.harvestMin, step = Math.max(0, Math.min(minutes, total - g.work));
  g.work += step;
  if (g.work < total - EPS) return step;
  g.work = 0;
  g.growth = 0;
  g.crop = action === 'sow' ? CROP.sown : CROP.empty;
  if (action === 'harvest') { ledgerBump(w, s, FOOD, GARDEN.yield, 'made'); w.gardenMade = (w.gardenMade || 0) + GARDEN.yield; }   // gardenMade = อาหารจากสวนผักทั้งเกม (สถิติ · ชุด long พิมพ์)
  return step;
}

/** แปลงผักโตของเมื่อวาน (dailyProduction) : วันละ farmMult ของฤดู × ส่วนที่ดูแลครบ (ไม่ดูแล = ไม่โต) · สุกเมื่อสะสมถึง GARDEN.growDays */
export function growGarden(s, season) {
  const g = s.garden;
  if (!g) return;
  if (g.crop === CROP.sown || g.crop === CROP.growing) {
    g.growth = Math.min(GARDEN.growDays, g.growth + seasonMult(season) * Math.min(1, g.tended / GARDEN.tendMin));
    g.crop = g.growth >= GARDEN.growDays - EPS ? CROP.ripe : g.growth >= GARDEN.growDays * SPROUT_SHARE ? CROP.growing : CROP.sown;
  }
  g.tended = 0;
}

/** ครอบครัวเจ้าของบ้าน : ครอบครัวที่มีสมาชิกอยู่บ้านนี้มากที่สุด (เสมอกัน = เลขครอบครัวน้อย) · คืนสมาชิกที่อยู่บ้านนี้ · บ้านว่าง = [] */
function houseFamily(w, s) {
  const home = w.people.filter((p) => p.home === s.id), count = new Map();
  for (const p of home) count.set(p.family, (count.get(p.family) || 0) + 1);
  const fam = [...count.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  return fam ? home.filter((p) => p.family === fam[0]) : [];
}

/** ผู้ดูแลแปลงของบ้าน (เฉพาะครอบครัวเจ้าของบ้าน · คนที่มาอาศัยเตียงที่เหลือไม่ดูแล) : เด็กโต (อายุ ≥ workFromAge) ก่อน · ไม่มี = ผู้หญิงผู้ใหญ่ (แม่) · { kind: 'kid' | 'mother', people } | null */
export function gardenKeepers(w, s) {
  const home = houseFamily(w, s);
  const kids = home.filter((p) => lifeStageOf(w, p) === 'child' && ageOf(w, p) >= KID_AGE);
  if (kids.length) return { kind: GARDEN_KEEPER.kid, people: kids };
  const moms = home.filter((p) => p.sex === FEMALE && lifeStageOf(w, p) === 'adult');
  return moms.length ? { kind: GARDEN_KEEPER.mother, people: moms } : null;
}

/** แม่ดูแลแปลงได้ตอนนี้ไหม : นาทีของวันของคนนั้น (เหลื่อมแล้ว) อยู่ในช่วงใดช่วงหนึ่งของ GARDEN.motherWindows */
export const motherHours = (minute) => GARDEN.motherWindows.some(([from, to]) => minute >= from && minute < to);

const GARDEN_DIGITS = 100;
/** ภาพแปลงผัก (snapshot) : crop · grow = ระยะโต 0..1 · shown = ส่วนของกอผักที่เห็น 0..1 (ระหว่างหว่านค่อย ๆ เพิ่ม · ระหว่างเก็บค่อย ๆ หาย) · ไม่มีแปลง = null */
export function gardenView(s) {
  if (!hasGarden(s)) return null;
  const g = s.garden || { crop: CROP.empty, work: 0, growth: 0 }, r = (v) => Math.round(Math.max(0, Math.min(1, v)) * GARDEN_DIGITS) / GARDEN_DIGITS;
  const shown = g.crop === CROP.empty ? g.work / GARDEN.sowMin : g.crop === CROP.ripe ? 1 - g.work / GARDEN.harvestMin : 1;
  return { crop: g.crop, grow: g.crop === CROP.ripe ? 1 : r(g.growth / GARDEN.growDays), shown: r(shown) };
}

// ---------- งานแปลงผักของผู้ดูแล (agents.js เรียก) ----------
export const GARDEN_KIND = 'garden';
const GARDEN_TASK = 'garden_', ROLE_FARMER = 'farmer';
/** ดูแลแปลงของบ้าน house ได้ตอนนี้ไหม : ต้องเป็นผู้ดูแลของบ้านนั้น (gardenKeepers) · เด็กโต = ช่วงทำงาน · แม่ = ช่วงสั้น GARDEN.motherWindows (เช้าก่อนงาน · เย็นท้ายงาน) */
export function mayGarden(w, p, behavior, house) {
  if (!house || !hasGarden(house) || p.home !== house.id) return false;
  const k = gardenKeepers(w, house);
  if (!k || !k.people.includes(p)) return false;
  return k.kind === 'kid' ? behavior === 'WORK' : motherHours(localMinute(w, p));
}
/** งานแปลงผักของบ้านตัวเอง : มีงานในแปลง และยังไม่มีคนอื่นทำอยู่ · ไม่มี = null */
export function pickGarden(w, p, behavior, near = null) {
  const house = p.home === null ? null : siteById(w, p.home);
  if (!house || (near && !near(house.tile)) || !gardenAction(house) || !mayGarden(w, p, behavior, house)) return null;
  if (w.people.some((q) => q !== p && q.job && q.job.kind === GARDEN_KIND && q.job.site === house.id)) return null;
  return { kind: GARDEN_KIND, site: house.id };
}
/** ผู้ดูแลลงมือ 1 tick ที่แปลง (ฝีมือชาวไร่) · ไม่มีงานเหลือ = จบงาน */
export function runGarden(w, p, j) {
  const site = siteById(w, j.site), task = site ? gardenAction(site) : null, spent = task ? gardenStep(w, site, laborPerTick(w, p, ROLE_FARMER)) : 0;
  if (spent <= 0) return endJob(p);
  p.state = 'work';
  p.task = GARDEN_TASK + task;
  return undefined;
}

// ====================== คอกสัตว์ ======================
/** จำนวนวันอาหารสัตว์ที่ขนไว้ในคอก (ไม่อยู่ใน gameDb) และอาหารสัตว์ที่คอกควรมีไว้ในกอง */
const PEN_FEED_DAYS = 2;
export const PEN_FEED_KEEP = Math.ceil(PEN.maxHerd * PEN.foodPerAnimalDay * PEN_FEED_DAYS);
/** วันที่ดูแลคอกครบในฤดูหนึ่ง ๆ ขั้นต่ำเพื่อให้สัตว์ออกลูก */
const breedTendDays = (w) => Math.ceil(daysPerSeasonOf(w) / 2);

/** คอกนี้มีงานดูแลเหลือของวันนี้ไหม : มีสัตว์และวันนี้ดูแลยังไม่ครบ */
export const penWants = (s) => s.herd > 0 && s.prod.tended < TEND_MIN.pen - EPS;

/** สัตว์กินอาหารจาก stock ของคอก (ลง eaten · เศษเก็บใน feedDebt · จ่ายไม่ครบ = วันนั้นหิว) */
function feedHerd(w, s) {
  const p = s.prod;
  p.feedDebt += s.herd * PEN.foodPerAnimalDay;
  const whole = Math.floor(p.feedDebt + EPS), eat = Math.min(whole, available(s, FOOD));
  if (eat > 0) ledgerBump(w, s, FOOD, -eat, 'eaten');
  p.fed = eat >= whole;
  p.feedDebt -= whole;
}

/** ต้นฤดู : ลูกเกิดตาม breedPerSeason แต่ไม่เกิน maxHerd ส่วนที่เกินถูกเชือด (slaughter) · ต้องกินครบเมื่อวานและดูแลครบอย่างน้อย breedTendDays วันในฤดูที่แล้ว */
function breedHerd(w, s) {
  const p = s.prod;
  const ok = s.herd >= 2 && p.fed && p.tendDays >= breedTendDays(w);
  p.tendDays = 0;
  if (!ok) return;
  const total = s.herd + PEN.breedPerSeason, excess = Math.max(0, total - PEN.maxHerd);
  s.herd = total - excess;
  if (excess > 0) {
    ledgerBump(w, s, FOOD, PEN.slaughter.food * excess, 'made');
    ledgerBump(w, s, HIDE, PEN.slaughter.hide * excess, 'made');
  }
}

function dayPen(w, s, newSeason) {
  const p = s.prod;
  feedHerd(w, s);
  if (p.tended >= TEND_MIN.pen - EPS) p.tendDays += 1;
  p.tended = 0;
  if (newSeason) breedHerd(w, s);
}

// ====================== งานดูแลและงานประจำเช้าของแปลงกับคอก ======================
/** เพิ่มนาทีดูแลของวันนี้ (ไม่เกินที่ครบวัน) · คืนนาทีที่ใช้จริง */
function addTended(s, minutes) {
  const step = Math.max(0, Math.min(minutes, TEND_MIN[s.type] - s.prod.tended));
  s.prod.tended += step;
  return step;
}

/** ชาวไร่/คนเลี้ยงสัตว์ลงมือ `minutes` นาที (งาน tend) · ไม่มีอะไรให้ทำ = 0 */
export function tendStep(w, s, minutes) {
  if (s.type === FIELD) return farmStep(w, s, minutes);
  if (s.tree) return orchardStep(w, s, minutes);
  return s.herd > 0 ? addTended(s, minutes) : 0;
}

/** งานประจำเช้า (ก่อนแบ่งอาชีพ) : แปลงโต · สัตว์กิน · ออกลูกต้นฤดู · วันแรกของเกมยังไม่มีเมื่อวานให้นับ */
export function dailyProduction(w) {
  if (w.tick < GAME_META.ticksPerDay) return;
  const season = clockAt(w, w.tick - GAME_META.ticksPerDay).season, newSeason = clockOf(w).day === 1;
  if (newSeason) restSoil(w);
  for (const s of w.sites) {
    if (!isDone(s) || s.cancelled) continue;
    if (s.type === FIELD) growCrop(w, s, season);
    else if (s.type === PEN_SITE) dayPen(w, s, newSeason);
    else if (s.tree) growTree(w, s, season, newSeason);
    else if (s.garden) growGarden(s, season);   // สวนผักหลังบ้าน
  }
}
