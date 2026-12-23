// huntingBrain.js — สมองสัตว์หนึ่งตัว : ประสาทสัมผัส (เห็น ได้ยิน) ค่าระวัง A และสถานะ feed suspect watch flee hide return restWalk taken
// ไม่รู้จักชนิดเฉพาะ : อ่านค่าจาก def (ANIMALS) · ชนิดที่มี def.threat (หมูป่า หมาป่า) ต่อท่าขู่-พุ่งผ่าน huntingThreat.js / huntingPack.js · วิ่งทีละ tick 1/60 วินาที · ไม่รู้จัก DOM Three และไม่สุ่ม · ไม่มีลม (smell 0)
// T = บริบทหนึ่ง tick { S, min, day, hero:{x,z}, covered, crouch, moving, running, ride, noise:Set(id), flock?:Set(id) หนีตามเพื่อน, alert?:Map(id → {x,z}) ข่าวจากเพื่อน } · spec = { id, kind, def, clear, slot, always?, still? } (always = กินทั้งวัน · still = ไม่เดินสลับ ใช้กับรอบสอน)
import { SENSE, FLEE, FLOCK } from './configHuntPlay.js';
import { flightClip, liftOf } from './huntingFlight.js';
import { MODE, PSTATE } from './configPredators.js';
import { blockedAt, followPath, planFlee, route } from './huntingEscape.js';
import { wolfTick } from './huntingPack.js';
import { bindApi, boarTick } from './huntingThreat.js';

/** + stalk chase warn charge recover hit (ภัย · ดู configPredators.js) */
export const STATE = Object.freeze({ feed: 'feed', suspect: 'suspect', watch: 'watch', flee: 'flee', hide: 'hide', back: 'return', rest: 'restWalk', taken: 'taken', ...PSTATE });
export const SUB = Object.freeze({ graze: 'graze', peek: 'peek', walk: 'walk', guard: 'guard' });
const ST = STATE, FAR = 1e9, DT = 1 / 60, ticks = (sec) => Math.round(sec * 60);
const THREAT = { boar: boarTick, wolf: wolfTick };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const digit = (id) => Number(String(id).match(/\d+$/)?.[0] ?? 0);

/* ---------- ตำแหน่งประจำ ---------- */
/** home = จุดประจำ (C + offset ฝูง) · alt = บวก x อีก 0.6 · hides = H1 H2 + offset */
export function spotsOf({ clear, slot = 0 }) {
  const home = { x: clear.c.x, z: clear.c.z + slot };
  return { home, alt: { x: home.x + 0.6, z: home.z }, hides: clear.hides.map((h) => ({ x: h.x, z: h.z + slot })) };
}
/** ช่วงกินตามเวลาในวัน (นาที) · ตัวสอนที่ยังไม่รับห่อกินทั้งวัน */
export function inHours(def, min, always) {
  return always || def.hours.some(([a, b]) => min >= a * 60 && min < b * 60);
}
const anchor = (spec, a) => (a.phase ? spotsOf(spec).alt : spotsOf(spec).home);

/* ---------- เกิด ---------- */
/** ตัวใหม่ของวัน : ในช่วงกิน = ประจำที่ C · นอกช่วง = พักที่ H1 · คนอยู่ใกล้ C กว่า 5 = เกิดที่ H ที่ไกลกว่า */
export function newAnimal(spec, T) {
  const { home, hides } = spotsOf(spec), grazing = inHours(spec.def, T.min, spec.always);
  const a = { id: spec.id, kind: spec.kind, x: home.x, z: home.z, yaw: Math.PI / 2, state: ST.feed, sub: SUB.graze, subT: ticks(spec.def.graze + (spec.def.stagger ?? 0) * digit(spec.id)), phase: 0, A: 0, lift: 0, guard: false, t: 0, path: [], hideIndex: -1, closeLatch: false, takenDay: null, sx: home.x, sz: home.z, retry: 0, best: FAR, stall: 0, speed: 0 };
  if (spec.def.hp) Object.assign(a, { hp: spec.def.hp, wounded: false });
  const shy = dist(T.hero, home) < SENSE.spawnAway;
  if (grazing && !shy) return a;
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
  if (a.state === ST.feed && a.sub === SUB.graze) mul *= SENSE.grazeMul;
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
  Object.assign(a, { state: ST.hide, t: 0, A: SENSE.hideA, path: [], speed: 0, lift: 0 });
  a.closeLatch = tooClose(a, spec.def, T);
}
function startFlee(a, spec, T, ev, exclude = -1) {
  const first = a.state !== ST.flee;
  enter(a, ST.flee, ev, first ? 'flee' : null);
  const plan = planFlee(T.S, spec.def, a, T.hero, spotsOf(spec).hides, exclude);
  a.best = FAR; a.stall = 0;
  if (plan) { a.path = plan.path; a.hideIndex = plan.index; a.retry = 0; } else a.retry = FLEE.lost;
}
/** กลับกิจกรรมเดิมเมื่อสงบ */
function resume(a, spec, T) {
  const { home, alt, hides } = spotsOf(spec);
  a.path = []; a.t = 0;
  if (!inHours(spec.def, T.min, spec.always)) return dist(a, hides[0]) < 0.05 ? restHere(a, spec, T, 0) : planWalk(a, spec, T, ST.rest, hides[0]);
  const at = a.phase ? alt : home;
  if (dist(a, at) < 0.05) { a.state = ST.feed; a.sub = SUB.graze; a.subT = ticks(spec.def.graze); return; }
  planWalk(a, spec, T, ST.back, at);
}
function planWalk(a, spec, T, state, to) {
  a.state = state; a.best = FAR; a.stall = 0;
  const path = route(T.S, spec.def, a, to);
  if (path) { a.path = path; a.retry = 0; } else { a.path = []; a.retry = FLEE.lost; }
}
/** ปลายทางของการเดินกลับ/ไปพัก (คำนวณใหม่ได้เสมอ ไม่ต้องเก็บในเซฟ) */
const goalOf = (a, spec) => (a.state === ST.rest ? spotsOf(spec).hides[0] : anchor(spec, a));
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
  if (a.path.length) { if (follow(a, spec.def.flee)) enterHide(a, spec, T); else a.lift = liftOf(a, spec.def); return; }
  a.lift = 0;
  retry(a, () => startFlee(a, spec, T, ev));
}
function walkTick(a, spec, T, arrive) {
  if (a.path.length) { if (follow(a, spec.def.walk)) arrive(); return; }
  retry(a, () => planWalk(a, spec, T, a.state, goalOf(a, spec)));
}

/* ---------- กิจวัตร ---------- */
/** กิน : ก้มกิน (graze) → ชะเง้อ (peek) → เดินสลับตำแหน่งประจำกับบวก x 0.6 · รอบสอนอยู่ที่ C ไม่เดิน */
function feedTick(a, spec, T) {
  const { def } = spec; a.speed = 0;
  if (a.guard && a.sub !== SUB.walk) return guardTick(a);
  if (a.sub === SUB.guard) { a.sub = SUB.graze; a.subT = ticks(def.graze); }
  if (a.sub === SUB.walk) { if (follow(a, def.walk)) { a.phase = 1 - a.phase; a.sub = SUB.graze; a.subT = ticks(def.graze); } return; }
  if (--a.subT > 0) return;
  if (a.sub === SUB.graze) { a.sub = SUB.peek; a.subT = ticks(def.peek); return; }
  if (spec.still) { a.sub = SUB.graze; a.subT = ticks(def.graze); return; }
  const to = a.phase ? spotsOf(spec).home : spotsOf(spec).alt;
  a.sub = SUB.walk; a.path = [to]; a.best = FAR; a.stall = 0;
}
/** ตัวเฝ้า : ชะเง้อค้างที่จุดประจำ หมุนกวาด ± FLOCK.sweep รอบทิศ +x ครบไปกลับใน FLOCK.cycle วินาที (subT = นับ tick ของการกวาด) */
function guardTick(a) {
  if (a.sub !== SUB.guard) { a.sub = SUB.guard; a.subT = 0; }
  a.subT++;
  a.yaw = FLOCK.axis + FLOCK.sweep * Math.PI / 180 * Math.sin(2 * Math.PI * a.subT / ticks(FLOCK.cycle));
}
function suspectTick(a) {
  a.speed = 0;
  const want = Math.atan2(a.sx - a.x, a.sz - a.z), turn = wrap(want - a.yaw), max = SENSE.turn * DT;
  a.yaw += Math.abs(turn) <= max ? turn : Math.sign(turn) * max;
}
/** รอครบเวลาแล้วออกจาก hide ได้เมื่อ A ต่ำ คนห่าง H และ C และถึงเวลากิน */
function hideTick(a, spec, T, close, ev) {
  a.speed = 0;
  if (!close) a.closeLatch = false; else if (!a.closeLatch) return startFlee(a, spec, T, ev, a.hideIndex);
  const { home, hides } = spotsOf(spec), h = hides[a.hideIndex] ?? a;
  if (a.t >= ticks(spec.def.hideMin) && a.A < SENSE.suspectOff && inHours(spec.def, T.min, spec.always) && dist(T.hero, h) >= SENSE.hideAway && dist(T.hero, home) >= SENSE.hideAway) resume(a, spec, T);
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
  if (!hours && (a.state === ST.feed || a.state === ST.back)) return planWalk(a, spec, T, ST.rest, spotsOf(spec).hides[0]);
}
function move(a, spec, T) {
  if (a.state === ST.feed) feedTick(a, spec, T);
  else if (a.state === ST.back) walkTick(a, spec, T, () => resume(a, spec, T));
  else if (a.state === ST.rest) walkTick(a, spec, T, () => restHere(a, spec, T, 0));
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
const CLIPS = { [ST.feed]: { graze: 'graze', peek: 'alert', walk: 'walk', guard: 'alert' }, [ST.suspect]: 'idle', [ST.watch]: 'alert', [ST.flee]: 'flee', [ST.back]: 'walk', [ST.rest]: 'walk', [ST.taken]: 'idle', [ST.stalk]: 'stalk', [ST.chase]: 'run', [ST.warn]: 'warn', [ST.charge]: 'charge', [ST.recover]: 'idle', [ST.hit]: 'hit' };
/** คลิปที่ภาพต้องเล่น (ชื่อตรงกับ glb) */
export function clipOf(a, def) {
  if (a.state === ST.hide) return def.hideClip ?? 'idle';
  if (a.state === ST.flee && !a.path.length) return 'alert';
  if (a.state === ST.flee && def.fly) return flightClip(a, def);
  if (a.state === ST.suspect && def.suspectClip) return def.suspectClip;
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
