// huntingThreat.js — เครื่องกลของ "ภัย" (หมูป่า หมาป่า) : ขู่ warn → พุ่ง charge (ล็อกทิศ) → ตั้งหลัก recover · ชะงัก hit · เขต · เดินอ้อม · หมูป่าทั้งตัว
// ตรรกะล้วน ไม่สุ่ม ไม่รู้จัก DOM/Three · ไม่ import huntingBrain (สมองส่งมือจับ flee/resume เข้ามาทาง bindApi) · ค่าทั้งหมดอยู่ configPredators.js
// สัตว์ภัยมีฟิลด์เพิ่ม : hp (เซฟ) wounded (เซฟ) · ในหน่วยความจำ : aim{x,z,yaw,len} trav hurtDone rounds rest · โหลดเซฟแล้วสถานะขู่/พุ่งถูกแปลงเป็นกินปกติหรือ stalk (ไม่พุ่งทันที)
import { FLEE } from './configHuntPlay.js';
import { MODE, PRED, PSTATE as PS } from './configPredators.js';
import { blockedAt } from './huntingEscape.js';
import { inBox } from './huntingPreyMove.js';
import { reachOf, zoneOf } from './huntingRoam.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const tk = (sec) => Math.round(sec * 60);
const ATTACK = new Set([PS.warn, PS.charge, PS.recover, PS.hit]);
/** สถานะสงบที่หมูป่าเริ่มขู่ได้ (hide/rest = ขี้ตื่นตามสมองเดิม) */
const CALM = new Set(['feed', 'suspect', 'watch', 'return']);

let API = null;
/** สมองส่ง { flee(a, spec, T, ev), resume(a, spec, T) } มาตอนโหลดโมดูล */
export const bindApi = (api) => { API = api; };
/** ยกเลิกท่าโจมตีแล้วหนี/กลับกิจกรรมเดิมตามสมองเดิม */
export const fleeNow = (a, spec, T, ev) => { clearAttack(a); a.rounds = 0; API.flee(a, spec, T, ev); };
export const resumeNow = (a, spec, T) => { clearAttack(a); a.rounds = 0; API.resume(a, spec, T); };
export const isAttack = (a) => ATTACK.has(a.state);
export const isThreat = (a) => ATTACK.has(a.state) || a.state === PS.stalk || a.state === PS.chase;

/* ---------- เขตและการเดิน ---------- */
/** กรอบห้าม : |x|,|z| ≤ half (และ x < xMax ถ้ากำหนด) หรือ x < xMin (ทางเข้าตะวันตก) — นิยามอยู่ huntingPreyMove.js */
export { inBox };
/** นอกเขตของตัวนี้ : ไกลจากจุดแรกของถิ่นเกิน leash + ระยะที่จุดประจำกระจาย หรืออยู่ในกรอบห้าม */
export const zoneBlocked = (spec, P, p) => dist(p, zoneOf(spec)) > P.leash + reachOf(spec) || inBox(P.box, p);
/** ยืนได้ : พิกัดดี ไม่ลงน้ำ ไม่ชนต้นไม้ ไม่ออกขอบ ไม่ออกเขต */
export const placeFree = (S, spec, P, p) => Number.isFinite(p.x) && Number.isFinite(p.z) && !blockedAt(S, spec.def.radius, p, FLEE.edge) && !zoneBlocked(spec, P, p);
const hitsTree = (S, r, p) => S.trees.some((t) => dist(p, t) < t.r + r);
export const crowded = (a, p, T) => (T.all ?? []).some((o) => o !== a && o.state !== 'taken' && o.kind === a.kind && dist(o, p) < PRED.sep && dist(o, p) < dist(o, a));

/** ก้าวหนึ่ง tick ไปหา to ด้วย speed · ติดก็เบี่ยงทีละ ~30° (ไม่หาทางไกล) · ไม่ซ้อนตัวเดียวกัน */
export function steer(a, spec, T, P, to, speed) {
  const d = dist(a, to), step = Math.min(speed / 60, d);
  a.speed = 0;
  if (d < 1e-6) return;
  const base = Math.atan2(to.x - a.x, to.z - a.z);
  for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
    const p = { x: a.x + Math.sin(base + off) * step, z: a.z + Math.cos(base + off) * step };
    if (placeFree(T.S, spec, P, p) && !crowded(a, p, T)) { a.x = p.x; a.z = p.z; a.speed = speed; return; }
  }
}
export const face = (a, hero) => {
  const turn = wrap(Math.atan2(hero.x - a.x, hero.z - a.z) - a.yaw), max = PRED.turn / 60;
  a.yaw += Math.abs(turn) <= max ? turn : Math.sign(turn) * max;
};

/* ---------- ขู่ → พุ่ง → ตั้งหลัก ---------- */
const lockAim = (a, hero, P) => {
  const d = dist(a, hero), yaw = d > 1e-6 ? Math.atan2(hero.x - a.x, hero.z - a.z) : a.yaw;
  return { x: a.x, z: a.z, yaw, len: Math.min(P.maxLen, d + P.over) };
};
export function beginWarn(a, T, ev) {
  Object.assign(a, { state: PS.warn, t: 0, aim: null, path: [], speed: 0, lift: 0, hurtDone: false, rounds: (a.rounds ?? 0) + 1 });
  ev.push({ type: 'warn', id: a.id, kind: a.kind, x: a.x, z: a.z });
}
export function clearAttack(a) { a.aim = null; a.trav = 0; a.speed = 0; }
function toRecover(a, sec) { Object.assign(a, { state: PS.recover, t: 0, aim: null, speed: 0, rest: tk(sec) }); }
function warnTick(a, spec, T, ev, P, end) {
  a.speed = 0; face(a, T.hero);
  if (end.abort(a, spec, T, ev)) return;
  const total = tk(P.warn);
  if (a.t >= total) {   // พุ่ง : ล็อกทิศตอนนี้
    const aim = lockAim(a, T.hero, P);
    Object.assign(a, { state: PS.charge, t: 0, aim, yaw: aim.yaw, trav: 0 });
    ev.push({ type: 'charge', id: a.id, kind: a.kind, x: a.x, z: a.z, yaw: aim.yaw });
  } else if (total - a.t <= tk(PRED.aimLead)) a.aim = lockAim(a, T.hero, P);
}
/** ถึงตัวคน (ห่าง ≤ reach) ครั้งเดียวต่อพุ่ง : โดน ถ้ากันซ้ำอยู่ก็แค่ชน · true = ชน */
function contact(a, T, P, ev) {
  if (a.hurtDone || dist(a, T.hero) > P.reach) return false;
  a.hurtDone = true;
  if (!T.hurtOk) return true;
  const d = dist(a, T.hero) || 1;
  ev.push({ type: 'hurt', id: a.id, kind: a.kind, x: a.x, z: a.z, dirX: (T.hero.x - a.x) / d || Math.sin(a.yaw), dirZ: (T.hero.z - a.z) / d || Math.cos(a.yaw), loss: P.loss });
  return true;
}
function chargeTick(a, spec, T, ev, P) {
  const k = Math.min(1, a.t / tk(PRED.ramp)), v = P.speed * (PRED.rampFrom + (1 - PRED.rampFrom) * k), step = v / 60;
  const next = { x: a.x + Math.sin(a.aim.yaw) * step, z: a.z + Math.cos(a.aim.yaw) * step };
  a.speed = v;
  if (hitsTree(T.S, spec.def.radius, next)) return toRecover(a, P.recoverTree);
  if (!placeFree(T.S, spec, P, next) || crowded(a, next, T)) return toRecover(a, P.recover);   // ติดน้ำ/ขอบ/เขต/เพื่อนในฝูงขวาง = หยุดตั้งหลัก
  a.x = next.x; a.z = next.z; a.trav += step;
  if (contact(a, T, P, ev) || a.trav >= a.aim.len - 1e-9) toRecover(a, P.recover);
}
/** หนึ่ง tick ของสถานะโจมตี (warn charge recover hit) · end = { abort, recovered, stunned } ของแต่ละชนิด */
export function attack(a, spec, T, ev, P, end) {
  if (a.state === PS.warn) return warnTick(a, spec, T, ev, P, end);
  if (a.state === PS.charge) return chargeTick(a, spec, T, ev, P);
  a.speed = 0;
  if (a.state === PS.recover && a.t >= a.rest) end.recovered(a, spec, T, ev);
  else if (a.state === PS.hit && a.t >= tk(PRED.hitStun)) end.stunned(a, spec, T, ev);
}

/* ---------- โดนอาวุธ ---------- */
/** อาวุธโดนตัวนี้ด้วยแรง power : ไม่มี hp = ล้ม · มี hp ลดลงถึง 0 = ล้ม · ไม่ถึง = ชะงัก (เหตุการณ์ wound) · how = throw | melee */
export function applyHit(a, spec, power, weapon, how) {
  if (!spec.def.hp) return { killed: true, ev: [] };
  a.hp = (a.hp ?? spec.def.hp) - power;
  if (a.hp <= 1e-9) return { killed: true, ev: [] };
  Object.assign(a, { state: PS.hit, t: 0, aim: null, path: [], speed: 0, lift: 0, wounded: true, foe: null });   // โดนคน = เลิกสู้หมาป่า (ไปจัดการคนตามสมองหมูป่าเดิม)
  return { killed: false, ev: [{ type: 'wound', id: a.id, kind: a.kind, x: a.x, z: a.z, weapon, how }] };
}

/* ---------- หมูป่า ---------- */
function disengage(a, spec, T, ev) {
  Object.assign(a, { wounded: false, rounds: 0, aim: null });
  API.flee(a, spec, T, ev);
}
/** ขู่ซ้ำได้อีก (เฉพาะที่โดนอาวุธแล้ว) ไม่งั้นหนีไปที่หลบ */
function rewarnOrFlee(a, spec, T, ev) {
  if (a.wounded && a.rounds < 1 + PRED.boar.again) beginWarn(a, T, ev); else disengage(a, spec, T, ev);
}
const BOAR_END = {
  /** ถอยพ้น warnOut ระหว่างขู่และยังไม่โดนอาวุธ = เลิก กลับไปกิน */
  abort(a, spec, T) {
    if (a.wounded || dist(a, T.hero) <= PRED.boar.warnOut) return false;
    Object.assign(a, { rounds: 0, aim: null });
    API.resume(a, spec, T);
    return true;
  },
  recovered: rewarnOrFlee,
  stunned: rewarnOrFlee,
};
/** หมูป่า : สงบหากินตามสมองเดิม แต่คนเข้า ≤2.6 หรือเห็น ≤4 หรือมีเสียงหอกตกใกล้ หรือโดนอาวุธ → ขู่ (ห้ามภายใน PRED.grace วินาทีแรก) */
export function boarTick(a, spec, T, ev, sensed) {
  const P = PRED.boar;
  if (isAttack(a)) { attack(a, spec, T, ev, P, BOAR_END); return MODE.done; }
  if (!CALM.has(a.state)) return MODE.shy;
  const d = dist(a, T.hero);
  if (!(d <= P.near || (sensed.seen && d <= P.see) || T.noise.has(a.id) || a.wounded)) return MODE.bold;
  if (T.sinceOpen < tk(PRED.grace)) return MODE.bold;
  beginWarn(a, T, ev);
  return MODE.done;
}

/* ---------- ภาพ ---------- */
/** ส่วนที่ภาพอ่านเพิ่มจาก R.herd[i] : threat 0..1 (ความคืบหน้าของขู่ · 1 ระหว่างพุ่ง) · aim = แนวพุ่ง (ปลาย warn 0.5 วิ + charge) */
export function viewOf(a, def) {
  const P = PRED[def.threat];
  if (!P) return { threat: 0, aim: null };
  return { threat: a.state === PS.warn ? Math.min(1, a.t / tk(P.warn)) : a.state === PS.charge ? 1 : 0, aim: a.aim && !a.foe ? { x: a.aim.x, z: a.aim.z, yaw: a.aim.yaw, len: a.aim.len } : null };   // หมูป่าที่สู้หมาป่า (a.foe) ไม่มีแนวพุ่งให้ภาพ
}
/** มีตัว warn/charge ใกล้ at ภายใน PRED.near ไหม (ปุ่มอาวุธชนะปุ่มเก็บของ) */
export const threatNear = (animals, at) => animals.some((a) => !a.foe && (a.state === PS.warn || a.state === PS.charge) && dist(a, at) <= PRED.near);
/** กำลังถูกล่า : มีตัวล้อม ไล่ ขู่ พุ่ง ในระยะ PRED.hunted */
export const huntedNear = (animals, at) => animals.some((a) => !a.foe && isThreat(a) && dist(a, at) <= PRED.hunted);   // นับเฉพาะตัวที่เล็งคน
