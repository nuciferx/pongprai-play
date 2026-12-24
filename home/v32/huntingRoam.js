// huntingRoam.js — สัตว์ใช้ชีวิตเอง (รุ่น 7 ขั้น 1) : จุดประจำ (haunts) ต่อตัว/ต่อฝูง · ย้ายจุดทุก 40–90 วิด้วยการเดิน · ท่าตามจุด (กิน ดื่ม ขุด คุ้ย ดม นอน) · ฝูงเดินตามตัวนำแบบหลวม
// ตรรกะล้วน ไม่สุ่ม ไม่รู้จัก DOM/Three · ไม่ import huntingBrain (สมองเรียกฟังก์ชันที่นี่ · สถานะพื้นฐานอยู่ configRoam.js) · ค่าทั้งหมดอยู่ configRoam.js
// สถานะที่เพิ่มในตัวสัตว์ (เซฟ) : h = ดัชนีจุดประจำปัจจุบัน (ตั้งตอนออกเดิน = ปลายทาง) · rt = tick ที่อยู่จุดนี้ · mv = จำนวนครั้งที่ย้าย (ใช้เปลี่ยนเวลาอยู่ ทวนซ้ำได้) · ในหน่วยความจำ : cyc รอบก้มกิน fol นับรอฟังตัวนำ
// จุดของขั้นล่า : ท่า howl/eat เป็นของ SUB แล้ว (ไม่ถูกใช้ที่นี่) · ผู้ล่าที่ออกจากโหมดกินให้ตั้ง state เป็นของภัย แล้วคืนด้วย resume ของสมอง
import { FLOCK } from './configHuntPlay.js';
import { BSTATE as ST, FORM, HAUNTS, HEAD_DOWN, ROAM, SUB } from './configRoam.js';
import { followPath, searchRoute, straightRoute } from './huntingEscape.js';
import { avoidsBox, wolfRoute } from './huntingPreyMove.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const ticks = (sec) => Math.round(sec * 60);
const FAR = 1e9, hashOf = (id) => [...String(id)].reduce((s, c, i) => s + (i + 1) * c.charCodeAt(0), 0);
const rankOf = (slot) => (slot === 0 || slot == null ? 0 : slot < 0 ? 1 : 2);

/** ช่วงกินตามเวลาในวัน (นาที) · ตัวสอนที่ยังไม่รับห่อกินทั้งวัน */
export function inHours(def, min, always) {
  return always || def.hours.some(([a, b]) => min >= a * 60 && min < b * 60);
}

/* ---------- ข้อมูลถิ่นของสเปก ---------- */
const INFO = new WeakMap();
/** สเปกที่ไม่มีแถวใน HAUNTS = ลานเดิมจุดเดียว (เยื้อง z ตาม slot ทั้งที่ยืนและที่หลบ) */
function legacyOf(spec) {
  const c = spec.clear, slot = spec.slot ?? 0;
  const spots = [{ kind: 'graze', x: c.c.x, z: c.c.z, hides: c.hides }];
  return { spots, loop: [0], rest: -1, off: { x: 0, z: slot }, hideScale: 1, rank: rankOf(slot), follow: false };
}
function tableOf(spec, row) {
  const f = FORM[spec.flock]?.[String(spec.slot ?? 0)] ?? [0, 0];
  return { spots: row.spots, loop: row.loop, rest: row.rest, off: { x: f[0], z: f[1] }, hideScale: ROAM.hideScale, rank: rankOf(spec.slot), follow: !!FORM[spec.flock] };
}
/** ข้อมูลถิ่นของสเปก (คำนวณครั้งเดียว) : { spots, loop, rest, off, hideScale, rank, follow, zone, reach, byIdx[] } · zone = จุดแรก reach = ไกลสุดที่จุดประจำไปถึงจากจุดแรก */
export function infoOf(spec) {
  const key = spec.haunt ?? spec.id;   // spec.haunt = ขอใช้แถวของตัวอื่น (เทสรวมหมาป่าไว้เขตเดียว)
  let info = INFO.get(spec);
  if (info?.key === key) return info;
  const row = HAUNTS[key] ?? HAUNTS[spec.flock];   // แถวของตัวเองก่อน (หมาป่าอยู่ฝูง W แต่คนละเขต) แล้วแถวของฝูง
  info = row ? tableOf(spec, row) : legacyOf(spec);
  info.key = key;
  const z0 = info.spots[0], far = Math.max(...info.spots.map((s) => dist(s, z0)));
  info.zone = { x: z0.x, z: z0.z }; info.reach = far + Math.hypot(info.off.x, info.off.z);
  info.byIdx = info.spots.map((s) => spotOf(info, s));
  INFO.set(spec, info);
  return info;
}
function spotOf(info, s) {
  const home = { x: s.x + info.off.x, z: s.z + info.off.z };
  return { home, alt: { x: home.x + ROAM.alt, z: home.z }, kind: s.kind, hides: s.hides.map((h) => ({ x: h.x + info.off.x * info.hideScale, z: h.z + info.off.z * info.hideScale })) };
}
/** เขตของตัว : หมาป่าที่ถูกเรียกมาช่วยยืมเขตของตัวเรียก (spec.loan = { x, z, reach } · ล้างเมื่อกลับถิ่น) */
export const zoneOf = (spec) => spec.loan ?? infoOf(spec).zone;
export const reachOf = (spec) => spec.loan?.reach ?? infoOf(spec).reach;
export const restIdx = (spec) => infoOf(spec).rest;
export const hauntCount = (spec) => infoOf(spec).spots.length;
const idxOf = (info, a) => (Number.isInteger(a?.h) && a.h >= 0 && a.h < info.spots.length ? a.h : 0);
/** จุดปัจจุบันของตัว a (ไม่ใส่ = จุดแรก) : home = ที่ยืนกิน · alt = จุดเดินสลับ · hides = ที่หลบสองจุด · kind = ชนิดจุด */
export const spotsOf = (spec, a = null) => { const info = infoOf(spec); return info.byIdx[idxOf(info, a)]; };
/** ดัชนีจุดที่ใกล้ p ที่สุด (เซฟเก่าไม่มี h · ตอนหนีจากกลางทาง) */
export function nearestHaunt(spec, p) {
  const { byIdx } = infoOf(spec);
  let best = 0, bd = Infinity;
  byIdx.forEach((s, i) => { const d = dist(s.home, p); if (d < bd - 1e-9) { bd = d; best = i; } });
  return best;
}
/** จุดเริ่มของวัน (ทวนซ้ำได้ : เลือกตามเลขวัน) */
export function startIndex(spec, day) {
  const { loop } = infoOf(spec);
  return loop[Math.max(0, day - 1) % loop.length];
}
/** จุดถัดไป : อยู่ในวงวน = จุดต่อไปของวง · ออกจากจุดนอน = จุดเริ่มของช่วงนี้ (เลขวัน + บ่าย) ให้เช้ากับเย็นคนละจุด */
const nextOf = (info, h, day, min) => {
  const pos = info.loop.indexOf(h);
  return pos < 0 ? info.loop[(Math.max(0, day - 1) + (min >= 720 ? 1 : 0)) % info.loop.length] : info.loop[(pos + 1) % info.loop.length];
};

/* ---------- ท่าตามจุด ---------- */
const isRestStop = (a, info) => info.byIdx[idxOf(info, a)].kind === 'rest';
/** นอนอยู่ที่จุดนอน (ค้างจนต้องย้าย) */
export const napping = (a, spec) => a.state === ST.feed && a.sub === SUB.rest && isRestStop(a, infoOf(spec));
/** ท่าก้มกินรอบที่ a.cyc ที่จุดนี้ : จุดนอน = rest · อื่น ๆ ตามตาราง mix ของชนิด */
function feedSub(a, spec, info) {
  const kind = info.byIdx[idxOf(info, a)].kind;
  if (kind === 'rest') return SUB.rest;
  const list = ROAM.mix[spec.kind]?.[kind];
  return list ? list[(a.cyc ?? 0) % list.length] : SUB.graze;
}
const durOf = (def, sub) => (sub === SUB.graze || sub === SUB.guard ? def.graze : ROAM.dur[sub] ?? def.graze);
function setSub(a, spec, info) {
  a.sub = feedSub(a, spec, info); a.subT = ticks(durOf(spec.def, a.sub));
}
/** เข้าสถานะกินที่จุดปัจจุบัน (ไม่แตะ rt/phase : ผู้เรียกตั้งเอง) */
export function enterStop(a, spec) {
  Object.assign(a, { state: ST.feed, path: [], t: 0, speed: 0, fol: 0 });
  setSub(a, spec, infoOf(spec));
}
/** ท่าแรกของตัวที่เกิดใหม่ (เหลื่อมตามเลขท้าย id ของชนิดที่ stagger) */
export function firstSub(a, spec, stagger) {
  const info = infoOf(spec); a.cyc = 0; a.sub = feedSub(a, spec, info); a.subT = ticks(durOf(spec.def, a.sub) + (a.sub === SUB.graze ? stagger : 0));
}

/* ---------- ย้ายจุด ---------- */
const dwellTicks = (a, spec) => {
  const [lo, hi] = ROAM.dwell;
  return ticks(lo + (hashOf(spec.id) * ROAM.dwellId + (a.mv ?? 0) * ROAM.dwellMove) % (hi - lo + 1));
};
/** ตัวนำของฝูงที่เดินตามกัน (ตัวแรกที่ยังไม่ถูกล่า) */
export function leaders(w) {
  const out = new Map();
  for (const sp of w.specs) {
    if (!infoOf(sp).follow || out.has(sp.flock)) continue;
    const a = w.v.animals[sp.id];
    if (a && a.state !== ST.taken) out.set(sp.flock, a);
  }
  return out;
}
/** ดัชนีจุดถัดไปที่ควรออกเดินไป (−1 = ยังไม่ถึงเวลา) · ตัวตามรอตัวนำเปลี่ยนจุดแล้วรอ rank × lag วินาที */
function nextStop(a, spec, T, info) {
  if (a.sub === SUB.walk) return -1;
  const lead = T.lead?.get(spec.flock);
  if (info.follow && lead && lead !== a) {
    if (lead.h === a.h) { a.fol = 0; return -1; }
    a.fol = (a.fol ?? 0) + 1;
    return a.fol >= ticks(ROAM.lag * info.rank) ? lead.h : -1;
  }
  if ((a.rt ?? 0) >= dwellTicks(a, spec) || !info.loop.includes(a.h)) return nextOf(info, a.h, T.day ?? 1, T.min ?? 0);
  return -1;
}
const CACHE = new WeakMap();
/** เส้นทางเดินไปจุดหนึ่ง (ตรง → A* ในกริด) : จำผลตามพิกัดต้น-ปลาย (ผังเดียวกัน ชนิดรัศมีเดียวกัน) ไม่ให้คำนวณซ้ำ
 * → รายการจุด | null (ไม่มีทาง) | undefined (ต้องใช้ A* แต่ tick นี้ใช้งบไปแล้ว T.astar ≥ ROAM.astar : ให้ลองใหม่ tick ถัดไป — ไม่ให้หลายตัวคำนวณพร้อมกันจนเฟรมสะดุด) */
export function trekPath(S, def, from, to, T = null) {
  let memo = CACHE.get(S);
  if (!memo) CACHE.set(S, memo = new Map());
  const r = (n) => Math.round(n * 1000);
  const key = `${def.radius}|${def.threat ?? ''}|${r(from.x)},${r(from.z)}>${r(to.x)},${r(to.z)}`;
  let path = memo.get(key);
  if (path === undefined) {
    const wolf = def.threat === 'wolf', okPath = (p) => !wolf || !p || avoidsBox(from, p) ? p : null;   // หมาป่าเดินตัดกรอบกลางไม่ได้
    path = okPath(straightRoute(S, def, from, to));
    if (!path && wolf) path = wolfRoute(S, def, from, to);   // หมาป่า : อ้อมกรอบกลาง/ข้ามสะพานวงนอก (เส้นกราฟ ถูกและจำผลไว้ · A* ลองทีหลังถ้าไม่มี)
    if (!path) {
      if (T && (T.astar ?? 0) >= ROAM.astar) return undefined;
      if (T) T.astar = (T.astar ?? 0) + 1;
      path = okPath(searchRoute(S, def, from, to));
    }
    if (memo.size > 800) memo.clear();
    memo.set(key, path);
  }
  return path ? path.map((p) => ({ x: p.x, z: p.z })) : null;
}
/** ออกเดินไปจุด to (a.h เปลี่ยนเป็นปลายทางทันที) · ไม่มีทาง = อยู่ต่อแล้วนับใหม่ */
function depart(a, spec, T, to) {
  const info = infoOf(spec);
  if (to === a.h) { a.rt = 0; return false; }
  const path = trekPath(T.S, spec.def, a, info.byIdx[to].home, T);
  if (path === undefined) return false;   // รอคิว A* tick ถัดไป
  if (!path) { a.rt = 0; a.fol = 0; return false; }
  Object.assign(a, { h: to, mv: (a.mv ?? 0) + 1, state: ST.back, sub: SUB.graze, phase: 0, path, best: FAR, stall: 0, retry: 0, t: 0, rt: 0, fol: 0, speed: 0 });
  return true;
}

/* ---------- วงจรกิน ---------- */
/** ตัวเฝ้า : ชะเง้อค้างที่จุดประจำ หมุนกวาด ± FLOCK.sweep รอบทิศ +x ครบไปกลับใน FLOCK.cycle วินาที (subT = นับ tick ของการกวาด) */
function guardTick(a) {
  if (a.sub !== SUB.guard) { a.sub = SUB.guard; a.subT = 0; }
  a.subT++;
  a.yaw = FLOCK.axis + FLOCK.sweep * Math.PI / 180 * Math.sin(2 * Math.PI * a.subT / ticks(FLOCK.cycle));
}
/** กิน : ก้มกิน (ท่าตามจุด) → ชะเง้อ → เดินสลับตำแหน่งประจำกับบวก x · อยู่ครบเวลาแล้วย้ายจุด · รอบสอนอยู่ที่ C ไม่เดิน ไม่ย้าย · จุดนอนค้างท่า rest */
export function feedTick(a, spec, T) {
  const { def } = spec, info = infoOf(spec), hours = inHours(def, T.min, spec.always);
  a.speed = 0; a.rt = (a.rt ?? 0) + 1;
  if (!spec.always && hours) { const to = nextStop(a, spec, T, info); if (to >= 0 && depart(a, spec, T, to)) return; }
  const nap = isRestStop(a, info) && a.sub === SUB.rest;
  if (a.guard && a.sub !== SUB.walk && !nap) return guardTick(a);
  if (a.sub === SUB.guard) setSub(a, spec, info);
  if (a.sub === SUB.walk) return altWalk(a, spec, info);
  if (nap || --a.subT > 0) return;
  if (a.sub !== SUB.peek) { a.sub = SUB.peek; a.subT = ticks(def.peek); return; }
  if (spec.still) { a.sub = SUB.graze; a.subT = ticks(def.graze); return; }
  const s = spotOf2(info, a), to = a.phase ? s.home : s.alt;
  a.sub = SUB.walk; a.path = [to]; a.best = FAR; a.stall = 0;
}
const spotOf2 = (info, a) => info.byIdx[idxOf(info, a)];
function altWalk(a, spec, info) {
  if (!followPath(a, spec.def.walk)) return;
  a.phase = 1 - a.phase; a.cyc = (a.cyc ?? 0) + 1; setSub(a, spec, info);
}

/** ท่าที่ภาพเห็น (a.act) : กิน = sub · สถานะอื่นใช้ชื่อกิจกรรมแทนชื่อสถานะ */
const ACT = { [ST.back]: 'walk', [ST.rest]: 'walk', [ST.suspect]: 'idle', [ST.watch]: 'alert', [ST.taken]: 'idle' };
export const actOf = (a) => (a.state === ST.feed ? a.sub : ACT[a.state] ?? a.state);
