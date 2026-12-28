// huntingBrain.js — สมองสัตว์หนึ่งตัว : ประสาทสัมผัส (เห็น ได้ยิน) ค่าระวัง A และสถานะ feed suspect watch flee hide return restWalk taken
// ไม่รู้จักชนิดเฉพาะ : อ่านค่าจาก def (ANIMALS) · ชนิดที่มี def.threat (หมูป่า หมาป่า) ต่อท่าขู่-พุ่งผ่าน huntingThreat.js / huntingPack.js · วิ่งทีละ tick 1/60 วินาที · ไม่รู้จัก DOM Three และไม่สุ่ม · ไม่มีลม (smell 0)
// T = บริบทหนึ่ง tick { S, min, day, hero:{x,z}, covered, crouch, moving, running, ride, noise:Set(id), flock?:Set(id) หนีตามเพื่อน, alert?:Map(id → {x,z}) ข่าวจากเพื่อน } · spec = { id, kind, def, clear, slot, always?, still? } (always = กินทั้งวัน · still = ไม่เดินสลับ ใช้กับรอบสอน)
import { FLEE, FLOCK, SENSE } from './configHuntPlay.js';
import { flightClip, liftOf } from './huntingFlight.js';
import { HSTATE } from './configHunt7.js';
import { MODE, PSTATE } from './configPredators.js';
import { BSTATE, HEAD_DOWN, ROAM, SUB } from './configRoam.js';
import { blockedAt, followPath, planFlee } from './huntingEscape.js';
import { wolfTick } from './huntingPack.js';
import { enterStop, feedTick, firstSub, inHours, napping, nearestHaunt, restIdx, spotsOf, startIndex, ticks, trekPath } from './huntingRoam.js';
import { avoidsBox, wolfRoute } from './huntingPreyMove.js';
import { bindApi, boarTick } from './huntingThreat.js';

/** + stalk chase warn charge recover hit (ภัย · ดู configPredators.js) + prowl dash maul howl join wait eat (หมาป่าล่าสัตว์ · ดู configHunt7.js) */
export const STATE = Object.freeze({ ...BSTATE, ...PSTATE, ...HSTATE });
export { SUB, inHours, spotsOf };
const ST = STATE, FAR = 1e9, DT = 1 / 60;
/** หมูป่าที่กำลังสู้หมาป่า (a.foe · huntingPreyFight.js ทำเอง) ข้ามสมองหมูป่าต่อคน */
const THREAT = { boar: (a, spec, T, ev, sensed) => (a.foe ? MODE.done : boarTick(a, spec, T, ev, sensed)), wolf: wolfTick };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const digit = (id) => Number(String(id).match(/\d+$/)?.[0] ?? 0);

/* ---------- ตำแหน่งประจำ (จุดประจำอยู่ที่ huntingRoam.js · ตัวเลขที่ configRoam.js) ---------- */
const anchor = (spec, a) => { const s = spotsOf(spec, a); return a.phase ? s.alt : s.home; };

/* ---------- เกิด ---------- */
/** ตัวใหม่ของวัน : จุดเริ่มตามเลขวัน (รอบสอน = จุดแรก) · ในช่วงกิน = ประจำที่จุดนั้น · นอกช่วง = นอนที่จุดนอน (กวาง หมูป่า หมาป่า) หรือพักที่ H1 (กระต่าย ไก่ป่า) · คนอยู่ใกล้จุดกิน 5 = เกิดที่ H ที่ไกลกว่า */
export function newAnimal(spec, T) {
  const grazing = inHours(spec.def, T.min, spec.always), nap = !grazing && restIdx(spec) >= 0 && !spec.always;
  const h = nap ? restIdx(spec) : spec.always ? 0 : startIndex(spec, T.day ?? 1), { home, hides } = spotsOf(spec, { h });
  const a = { id: spec.id, kind: spec.kind, x: home.x, z: home.z, yaw: Math.PI / 2, state: ST.feed, sub: SUB.graze, subT: 0, phase: 0, h, rt: 0, mv: 0, cyc: 0, A: 0, lift: 0, guard: false, t: 0, path: [], hideIndex: -1, closeLatch: false, takenDay: null, sx: home.x, sz: home.z, retry: 0, best: FAR, stall: 0, speed: 0 };
  firstSub(a, spec, (spec.def.stagger ?? 0) * digit(spec.id));
  if (spec.def.hp) Object.assign(a, { hp: spec.def.hp, wounded: false });
  const shy = dist(T.hero, home) < SENSE.spawnAway;
  if ((grazing || nap) && !shy) return a;
  const far = hides.length > 1 && dist(hides[1], T.hero) > dist(hides[0], T.hero) ? 1 : 0, i = grazing ? far : 0;
  Object.assign(a, { x: hides[i].x, z: hides[i].z, state: ST.hide, hideIndex: i, t: ticks(spec.def.hideMin), closeLatch: dist(hides[i], T.hero) <= spec.def.close });
  return a;
}
/** ถูกล่า : ปิดโมเดลและการรับรู้ถึงเปลี่ยนวัน */
export function takeAnimal(a, day) { Object.assign(a, { state: ST.taken, takenDay: day, path: [], lift: 0, aim: null, speed: 0 }); }

/* ---------- ประสาทสัมผัส ---------- */
const cellOf = (S, p) => S.field?.cellAt(p) ?? null;
/** ลำต้นตัดเส้น 2 มิติตามรัศมีจริง */
function trunkBlocks(S, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, len2 = dx * dx + dz * dz || 1e-9;
  return S.trees.some((t) => { const k = Math.max(0, Math.min(1, ((t.x - a.x) * dx + (t.z - a.z) * dz) / len2)); return Math.hypot(a.x + dx * k - t.x, a.z + dz * k - t.z) < t.r; });
}
/** เส้นสายตาตาสัตว์→อกคน : บังด้วยลำต้นหรือสันเนิน · คืนความยาวต่อเนื่องที่สุดของหญ้าสูงที่ยอดถึงแนวตา (null = บังขาด) */
function sightLine(S, eye, from, to, chest) {
  const d = dist(from, to), n = Math.max(1, Math.ceil(d / SENSE.step)), y0 = S.height(from.x, from.z) + eye, y1 = S.footY(to.x, to.z) + chest;
  if (trunkBlocks(S, from, to)) return null;
  let run = 0, best = 0;
  for (let i = 1; i < n; i++) {
    const p = { x: from.x + (to.x - from.x) * i / n, z: from.z + (to.z - from.z) * i / n }, y = y0 + (y1 - y0) * i / n, ground = S.height(p.x, p.z), c = cellOf(S, p);
    if (ground >= y) return null;
    run = c?.cover && ground + c.heightU >= y ? run + d / n : 0;
    best = Math.max(best, run);
  }
  return best;
}
/** เห็นผู้เล่นไหม : ระยะ (ตัวคูณต่ำสุด) มุมรวม แนวสายตา · ชะเง้อ/จ้องใช้เต็มระยะ ก้มกิน ×0.85 */
function seesHero(a, def, T) {
  const d = dist(a, T.hero);
  if (d > def.see) return false;
  const u = d < 1e-9 ? 1 : (Math.sin(a.yaw) * (T.hero.x - a.x) + Math.cos(a.yaw) * (T.hero.z - a.z)) / d;
  if (u < Math.cos(def.arc * Math.PI / 360) - 1e-12) return false;
  const run = sightLine(T.S, def.size.h * SENSE.eye, a, T.hero, T.crouch ? SENSE.chestLow : SENSE.chest);
  if (run === null) return false;
  let mul = 1;
  if (T.covered && !T.running) mul = SENSE.hideMul;
  else if (!T.covered && run >= SENSE.thinRun) mul = SENSE.thinMul;
  if (a.state === ST.feed) mul *= HEAD_DOWN.has(a.sub) ? SENSE.grazeMul : a.sub === SUB.rest ? SENSE.restMul : 1;
  return d <= def.see * mul;
}
function hearsHero(a, T) {
  if (!T.moving) return false;
  const h = SENSE.hear, r = T.ride ? h.ride : T.running ? h.run : T.crouch ? h.sneak : h.walk;
  return dist(a, T.hero) <= r;
}
/** อัปเดต A ตามสัญญาณ · → { seen, heard } ของรอบนี้ */
function sense(a, def, T) {
  const seen = seesHero(a, def, T), heard = hearsHero(a, T), gain = (seen ? SENSE.rise.see : 0) + (heard ? SENSE.rise.hear : 0);
  a.A = Math.min(SENSE.max, Math.max(0, a.A + (gain ? gain : -SENSE.fall) * DT));
  if (seen || heard) { a.sx = T.hero.x; a.sz = T.hero.z; }
  return { seen, heard };
}

/** ข่าวจากเพื่อนในฝูง : A เพิ่ม FLOCK.news ครั้งเดียว และหันไปทางต้นเสียง (ตัวที่หลบอยู่ไม่รับ) */
function hearNews(a, T) {
  const src = T.alert?.get(a.id);
  if (!src || a.state === ST.hide) return;
  a.A = Math.min(SENSE.max, a.A + FLOCK.news); a.sx = src.x; a.sz = src.z;
}

/** คนอยู่นอกมุมตา (ข้างหลัง) */
function behind(a, def, p) {
  const d = dist(a, p);
  return d > 1e-9 && (Math.sin(a.yaw) * (p.x - a.x) + Math.cos(a.yaw) * (p.z - a.z)) / d < Math.cos(def.arc * Math.PI / 360);
}
/** ชิดจนหนีไหม : ย่อในพงเข้าข้างหลัง = เข้าได้ใกล้กว่าปกติ */
const tooClose = (a, def, T) => dist(a, T.hero) <= def.close * (T.crouch && behind(a, def, T.hero) ? SENSE.stalk : 1);

/* ---------- เปลี่ยนสถานะ ---------- */
function enter(a, state, ev, type) {
  a.state = state; a.t = 0; a.path = [];
  if (type) ev.push({ type, id: a.id });
}
function enterHide(a, spec, T) {
  Object.assign(a, { state: ST.hide, t: 0, A: SENSE.hideA, path: [], speed: 0, lift: 0, slow: 0 });
  a.closeLatch = tooClose(a, spec.def, T);
}
function startFlee(a, spec, T, ev, exclude = -1) {
  const first = a.state !== ST.flee;
  if (a.state !== ST.hide) a.h = nearestHaunt(spec, a);   // หนีไปที่หลบของจุดที่ใกล้ตัวที่สุด (กลางทางย้ายก็ใช้จุดที่ใกล้)
  enter(a, ST.flee, ev, first ? 'flee' : null);
  const hides = spotsOf(spec, a).hides, plan = wolfPlan(T.S, spec.def, a, T.hero, hides, exclude) ?? planFlee(T.S, spec.def, a, T.hero, hides, exclude);
  a.best = FAR; a.stall = 0;
  if (plan) { a.path = wolfWay(T.S, spec.def, a, plan, spotsOf(spec, a).hides); a.hideIndex = plan.index; a.retry = 0; } else a.retry = FLEE.lost;
}
/** หมาป่าหนี : ไปที่หลบที่ไกลคนที่สุดด้วยเส้นกราฟอ้อมกรอบ (ถูกกว่า A* ข้ามแผนที่ และไม่เฉียดกรอบห้าม) · ไม่มีเส้น = null ให้ใช้การวางทางหนีเดิม */
function wolfPlan(S, def, a, hero, hides, exclude) {
  if (def.threat !== 'wolf') return null;
  const list = hides.map((p, i) => ({ x: p.x, z: p.z, i })).filter((p) => !blockedAt(S, def.radius, p)).sort((p, q) => (p.i === exclude) - (q.i === exclude) || dist(q, hero) - dist(p, hero) || p.i - q.i);
  for (const c of list) { const path = wolfRoute(S, def, a, c); if (path) return { index: c.i, path }; }
  return null;
}
/** หมาป่าหนี : ทางที่ตัดกรอบกลางไม่ได้ = ไปที่หลบด้วยเส้นอ้อมกรอบ (ไม่มีเส้น = ใช้ทางเดิม) */
function wolfWay(S, def, a, plan, hides) {
  if (def.threat !== 'wolf' || avoidsBox(a, plan.path) || plan.index < 0) return plan.path;
  return wolfRoute(S, def, a, hides[plan.index]) ?? plan.path;
}
/** กลับกิจกรรมเดิมเมื่อสงบ : นอกช่วงกิน = ไปนอน/ไปที่หลบ · ในช่วงกิน = กลับจุดประจำปัจจุบัน */
function resume(a, spec, T) {
  a.path = []; a.t = 0; spec.loan = null;   // กลับถิ่นตัวเอง : คืนเขตที่ยืมมา
  if (!inHours(spec.def, T.min, spec.always)) return toRest(a, spec, T);
  const at = anchor(spec, a);
  if (dist(a, at) < ROAM.arrive) return enterStop(a, spec);
  planWalk(a, spec, T, ST.back, at);
}
function planWalk(a, spec, T, state, to) {
  a.state = state; a.best = FAR; a.stall = 0;
  const path = trekPath(T.S, spec.def, a, to, T);
  if (path) { a.path = path; a.retry = 0; } else { a.path = []; a.retry = path === undefined ? 1 : FLEE.lost; }   // undefined = รอคิว A* ลองใหม่ tick ถัดไป
}
/** ไปพักนอกช่วงกิน : ชนิดที่มีจุดนอน (กวาง หมูป่า หมาป่า) เดินไปนอนให้เห็น · กระต่ายกับไก่ป่าเดินเข้าที่หลบ H1 */
function toRest(a, spec, T) {
  const R = restIdx(spec);
  if (R < 0) { const to = spotsOf(spec, a).hides[0]; return dist(a, to) < 0.05 ? restHere(a, spec, T, 0) : planWalk(a, spec, T, ST.rest, to); }
  Object.assign(a, { h: R, phase: 0, rt: 0 });
  const { home } = spotsOf(spec, a);
  if (dist(a, home) < ROAM.arrive) return enterStop(a, spec);
  planWalk(a, spec, T, ST.rest, home);
}
/** ปลายทางของการเดินกลับ/ไปพัก (คำนวณใหม่ได้เสมอ ไม่ต้องเก็บในเซฟ) */
const goalOf = (a, spec) => (a.state === ST.rest && restIdx(spec) < 0 ? spotsOf(spec, a).hides[0] : anchor(spec, a));
/** ถึงที่พักแล้ว : ชนิดที่นอนให้เห็นเข้าท่านอน · ที่เหลือหลบที่ H1 */
const restArrive = (a, spec, T) => (restIdx(spec) >= 0 ? enterStop(a, spec) : restHere(a, spec, T, 0));
/** ถึงที่พัก : หลบอยู่ได้ทันที A ต่ำ ออกได้เมื่อถึงเวลากิน */
function restHere(a, spec, T, index) {
  a.hideIndex = index; enterHide(a, spec, T);
  a.A = Math.min(a.A, SENSE.suspectOff - 1); a.t = ticks(spec.def.hideMin);
}

/* ---------- เคลื่อนที่ ---------- */
const follow = followPath;
/** ทางปิดหมด : หยุดรอแล้ววางใหม่ */
function retry(a, replan) {
  a.speed = 0;
  if (--a.retry <= 0) replan();
}
function fleeTick(a, spec, T, ev) {
  if (a.path.length) { if (follow(a, spec.def.flee * (a.slow || 1))) enterHide(a, spec, T); else a.lift = liftOf(a, spec.def); return; }   // a.slow = โดนหมาป่างับแล้ววิ่งช้าลง
  a.lift = 0;
  retry(a, () => startFlee(a, spec, T, ev));
}
function walkTick(a, spec, T, arrive) {
  if (a.path.length) { if (follow(a, spec.def.walk)) arrive(); return; }
  retry(a, () => planWalk(a, spec, T, a.state, goalOf(a, spec)));
}

/* ---------- กิจวัตร (วงจรกินอยู่ที่ huntingRoam.js feedTick) ---------- */
function suspectTick(a) {
  a.speed = 0;
  const want = Math.atan2(a.sx - a.x, a.sz - a.z), turn = wrap(want - a.yaw), max = SENSE.turn * DT;
  a.yaw += Math.abs(turn) <= max ? turn : Math.sign(turn) * max;
}
/** รอครบเวลาแล้วออกจาก hide ได้เมื่อ A ต่ำ คนห่าง H และ C และถึงเวลากิน (ชนิดที่นอนให้เห็นออกได้นอกเวลากิน : ไปนอนที่จุดนอน) */
function hideTick(a, spec, T, close, ev) {
  a.speed = 0;
  if (!close) a.closeLatch = false; else if (!a.closeLatch) return startFlee(a, spec, T, ev, a.hideIndex);
  const { home, hides } = spotsOf(spec, a), h = hides[a.hideIndex] ?? a, may = inHours(spec.def, T.min, spec.always) || restIdx(spec) >= 0;
  if (a.t >= ticks(spec.def.hideMin) && a.A < SENSE.suspectOff && may && dist(T.hero, h) >= SENSE.hideAway && dist(T.hero, home) >= SENSE.hideAway) resume(a, spec, T);
}
/** feed/return/restWalk/suspect/watch : ตรวจ A แล้วเลือกสถานะ */
function calm(a, spec, T, ev) {
  const hours = inHours(spec.def, T.min, spec.always);
  if (a.state === ST.watch) {
    if (a.t >= ticks(spec.def.peek) && a.A < SENSE.watchOff) { if (a.A < SENSE.suspectOff) resume(a, spec, T); else { a.state = ST.suspect; a.t = 0; } }
    return;
  }
  if (a.A >= SENSE.watch) return enter(a, ST.watch, ev, 'alert');
  if (a.state === ST.suspect) { if (a.A < SENSE.suspectOff) resume(a, spec, T); return; }
  if (a.A >= SENSE.suspect) return enter(a, ST.suspect);
  if (hours && a.state === ST.rest) return planWalk(a, spec, T, ST.back, anchor(spec, a));
  if (!hours && (a.state === ST.feed || a.state === ST.back) && !napping(a, spec)) return toRest(a, spec, T);
}
function move(a, spec, T) {
  if (a.state === ST.feed) feedTick(a, spec, T);
  else if (a.state === ST.back) walkTick(a, spec, T, () => resume(a, spec, T));
  else if (a.state === ST.rest) walkTick(a, spec, T, () => restArrive(a, spec, T));
  else if (a.state === ST.suspect) suspectTick(a);
  else if (a.state === ST.watch) a.speed = 0;
}

/** หนึ่ง tick ของสัตว์หนึ่งตัว → เหตุการณ์ [{ type:'flee'|'alert', id }] */
export function tickAnimal(a, spec, T) {
  const ev = [];
  if (a.state === ST.taken) return ev;
  a.t++;
  if (a.state === ST.flee) { fleeTick(a, spec, T, ev); return ev; }
  const sensed = sense(a, spec.def, T);
  hearNews(a, T);
  const mode = spec.def.threat ? THREAT[spec.def.threat](a, spec, T, ev, sensed) : MODE.shy;
  if (mode === MODE.done) return ev;
  const bold = mode === MODE.bold, close = !bold && tooClose(a, spec.def, T);   // bold = ภัยที่สงบอยู่ ไม่หนีเพราะคนชิดหรือเห็นนาน
  if (T.noise.has(a.id) || (a.state !== ST.hide && T.flock?.has(a.id))) { startFlee(a, spec, T, ev); return ev; }
  if (a.state === ST.hide) { hideTick(a, spec, T, close, ev); return ev; }
  if (close || (!bold && a.A >= SENSE.flee)) { startFlee(a, spec, T, ev); return ev; }
  calm(a, spec, T, ev);
  move(a, spec, T);
  return ev;
}

/* ---------- ภาพ ---------- */
/** ท่ากินตาม sub (ตามสัญญา v7 : sniff ใช้คลิป graze) */
const SUBCLIP = { graze: 'graze', peek: 'alert', walk: 'walk', guard: 'alert', drink: 'drink', scratch: 'scratch', root: 'root', rest: 'rest', sniff: 'graze', howl: 'howl', eat: 'eat' };
const CLIPS = { [ST.feed]: SUBCLIP, [ST.suspect]: 'idle', [ST.watch]: 'alert', [ST.flee]: 'flee', [ST.back]: 'walk', [ST.rest]: 'walk', [ST.taken]: 'idle', [ST.stalk]: 'stalk', [ST.chase]: 'run', [ST.warn]: 'warn', [ST.charge]: 'charge', [ST.recover]: 'idle', [ST.hit]: 'hit', [ST.prowl]: 'stalk', [ST.dash]: 'run', [ST.maul]: 'fight', [ST.howl]: 'howl', [ST.join]: 'run', [ST.wait]: 'idle', [ST.eat]: 'eat' };
/** คลิปที่ภาพต้องเล่น (ชื่อตรงกับ glb) */
export function clipOf(a, def) {
  if (a.state === ST.hide) return def.hideClip ?? 'idle';
  if (a.state === ST.flee && !a.path.length) return 'alert';
  if (a.state === ST.flee && def.fly) return flightClip(a, def);
  if (a.state === ST.suspect && def.suspectClip) return def.suspectClip;
  if (a.state === ST.wait && a.speed > 0) return 'stalk';   // รอพวกแต่เดินตามเหยื่อห่าง ๆ : ขาต้องก้าว ไม่ใช่ยืนนิ่งแล้วเลื่อน
  const c = CLIPS[a.state];
  return typeof c === 'string' ? c : c[a.sub];
}
/** ลอยสูงกว่านี้ = บินอยู่ ไม่เป็นเป้า */
export const AIR = 0.05;
/** ยืนบนพื้น ไม่ซ่อน และไม่ได้ลอยอยู่ = เป็นเป้าได้ */
export const groundedAnimal = (a) => a.state !== ST.hide && a.state !== ST.taken && !((a.lift ?? 0) > AIR);
/** ตีระยะประชิดได้ : เหมือนเป้าหอก แต่ตัวที่หมอบซ่อนก็ตีได้ (ย่องตามไปถึงที่หลบ) */
export const strikable = (a) => a.state !== ST.taken && !((a.lift ?? 0) > AIR);
export const placeOk = (S, def, p) => Number.isFinite(p?.x) && Number.isFinite(p?.z) && !blockedAt(S, def.radius, p, FLEE.edge);
bindApi({ flee: (a, spec, T, ev) => startFlee(a, spec, T, ev), resume });
