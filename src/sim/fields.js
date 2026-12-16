// fields.js — นา บ้านเพาะปลูก และคอกสัตว์ (กิน ออกลูก เชือด · งานประจำเช้าของแปลงกับคอก) : พืชไร่ 3 อย่างและแผนปลูกของ Path B (PATH_B.crops) · งานของนา (หว่าน · นาดำ ตกกล้า ทำเทือก ถอนกล้า ปักดำ · ดูแล เกี่ยว) · นาโตรายวัน · เขตนาของบ้านเพาะปลูก (นาเกิดและเลิกตามเขต) · แปลงบันทึกเก่า · สวนผักหลังบ้านจั่ว
// ไม่รู้จัก DOM · สุ่มผ่าน rand(w) · ค่าสมดุลอยู่ที่ FARM FARM_SOW PADDY PEN SEASONS GARDEN ใน gameDb.js
import { FARM, FARM_SOW, FIELD_DEFAULT, FIELD_OF_TILE, GAME_META, GARDEN, LIFE_STAGES, PADDY, PATH_B, PEN, SEASONS, WORK_ZONE } from './gameDb.js';
import { hexDist } from './map.js';
import { ageOf, clockAt, clockOf, daysPerSeasonOf, isPathB, lifeStageOf, rand, siteDef } from './state.js';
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

/** งานของแปลง : 'sow' (ว่าง · นาข้าวสาลี) · ขั้นของนาดำที่ว่าง (seedbed puddle pull plant · ถอนกล้าได้เมื่อกล้าโตครบ) · 'harvest' (สุก) · 'tend' (โตอยู่และวันนี้ดูแลยังไม่ครบ) · null */
export function cropAction(s, w) {
  if (s.crop === CROP.empty) {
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
  return mult > 0 ? Math.max(1, Math.round(def.yield * mult)) : 0;
}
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
  tireSoil(w, s);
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

/** ชั่วโมงแรงงานของงาน */
const hoursOf = (action) => (action === 'sow' ? FARM.sowHours : action === 'harvest' ? FARM.harvestHours : PADDY.hours[action]);

/** ระหว่างทำ (share = ส่วนที่ทำแล้ว 0..1) : หว่าน/ปักดำ = จุดต้นข้าวเพิ่มตามส่วน · เกี่ยวนาดำ = ข้าวเข้า stock ตามแถว · ตกกล้า = ล้างจุดต้นข้าวรอบก่อน */
function during(w, s, action, share) {
  if (action === 'sow' || action === 'plant') scatterSeeds(w, s, Math.ceil(FARM_SOW.spots * Math.min(1, share)));
  else if (action === 'harvest' && isPaddy(w, s)) reapShare(w, s, share);
  else if (action === 'seedbed' && s.seeds && s.seeds.length) s.seeds = [];
}

/** งานครบเวลา : หว่าน/ปักดำ = ลงนาแล้ว · เกี่ยว · ขั้นอื่นของนาดำ = เลื่อนไปขั้นถัดไป (ตกกล้าเสร็จ = เริ่มนับอายุกล้า) */
function finish(w, s, action) {
  if (action === 'harvest') return harvest(w, s);
  if (action === 'sow') return sow(w, s);
  if (action === 'plant') { s.prod.paddy = 0; delete s.prod.seedAt; return sow(w, s); }
  if (action === 'seedbed') s.prod.seedAt = w.tick;
  s.prod.paddy = PADDY.steps.indexOf(action) + 1;
  return undefined;
}

/** นาดำ : งานเปลี่ยน (เช่นน้ำท่วมล้างนากลางรอบ) = เริ่มนับเวลาของงานใหม่ · บันทึกเก่าไม่มี prod.step = นับต่อจากเดิม */
function paddyKeep(w, s, action) {
  if (!isPaddy(w, s)) return;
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
  if (action === 'sow' && s.prod.cycle <= 0 && isPathB(w)) chooseCrop(w, s);   // เลือกพืชตอนลงมือหว่าน : ภาพระหว่างหว่านถูกชนิด
  const total = hoursOf(action) * MIN_PER_HOUR;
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

/** งานที่ชาวไร่กำลังทำที่นานี้ (ชื่อท่าใน snapshot) : sow seedbed puddle pull plant tend harvest · ไม่มีงาน = 'tend' */
export const farmTask = (w, s) => cropAction(s, w) || 'tend';


// ====================== นาโตรายวัน ======================
const seasonMult = (id) => SEASONS.find((x) => x.id === id).farmMult;

/** แปลงโตของเมื่อวาน : วันละ farmMult ของฤดูนั้น × (ครึ่งเดียวถ้าไม่มีคนดูแล · เต็มเมื่อดูแลครบวัน) · สุกเมื่อสะสมถึง growDays */
export function growCrop(w, s, season) {
  const p = s.prod;
  if (s.crop !== CROP.empty && !(s.seeds && s.seeds.length)) scatterSeeds(w, s, FARM_SOW.spots);   // บันทึกเก่าที่ปลูกไว้ก่อนมีนาหว่าน
  if (s.crop === CROP.sown || s.crop === CROP.growing) {
    const care = UNTENDED_GROWTH + (1 - UNTENDED_GROWTH) * Math.min(1, p.tended / TEND_MIN.farm);
    p.growth = Math.min(FARM.growDays, p.growth + seasonMult(season) * care);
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

/** เขตนาเริ่มต้นของบ้านที่เพิ่งเสร็จ : start ช่องที่รับได้ใกล้บ้านที่สุด (เท่ากัน = idx น้อยกว่า) */
function startZone(w, home) {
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

/** นาให้ตรงเขต (เช้า · หลังคำสั่ง · สร้างเสร็จกลางวัน) : บ้านเสร็จที่ยังไม่เคยมีเขต → เขตเริ่มต้น · ช่องในเขตที่ยังไม่มีนา → วางนา · นาที่หลุดเขตหรือบ้านหายแล้ว → เลิก
 *  นาที่ไม่มีบ้าน (site.home ไม่มีค่า · ฉากเทส) ไม่ถูกแตะ */
export function syncFields(w) {
  const homes = w.sites.filter((s) => s.type === FARMSTEAD && isDone(s) && !s.cancelled);
  for (const home of homes) {
    home.zone ??= startZone(w, home);
    for (const idx of home.zone) if (!fieldAt(w, home, idx)) placeSite(w, FIELD, idx, true, home.id);
  }
  for (const f of w.sites.filter((s) => s.type === FIELD && s.home != null && !s.cancelled)) {
    const home = homes.find((h) => h.id === f.home);
    if (!home || !home.zone.includes(f.tile)) dropField(w, f);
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
    else if (s.garden) growGarden(s, season);   // สวนผักหลังบ้าน
  }
}
