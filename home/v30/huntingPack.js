// huntingPack.js — ฝูงหมาป่า : ได้ยิน/เห็น → ทั้งฝูง stalk ล้อมห่าง 4–5.5 คนละมุม → พุ่งทีละตัว (คิว เว้น 1.8 วิ) → ความกล้าฝูง (ตายหนึ่ง หรือโดนรวมสอง = ฝูงแตก พัก 60 วิ) · เหลือตัวเดียวไม่กล้าพุ่ง
// ตรรกะล้วน ไม่สุ่ม · เซฟ v.flocks[ฝูง] = { t, back (tick พักที่เหลือ), wounds } · คิว/ตัวนำ อยู่ในหน่วยความจำ w.pk (โหลดเซฟแล้วเริ่มคิวใหม่ รอ gap ก่อนพุ่ง)
// w = สถานะโลก { specs, v, news, pk } · T = บริบท tick (T.pack[ฝูง] ตั้งโดย packTick ก่อนสมองทุกตัว)
import { MODE, PRED, PSTATE as PS } from './configPredators.js';
import { attack, beginWarn, crowded, face, fleeNow, isAttack, isThreat, placeFree, resumeNow, tk } from './huntingThreat.js';

const P = PRED.wolf;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const inBox = (p) => Math.abs(p.x) <= P.box.half && Math.abs(p.z) <= P.box.half && p.x < P.box.xMax;

/** คนที่หมาป่าไล่ได้ : นอกกรอบกลางปลอดภัย นอกกรอบห้าม และอยู่ไม่ไกลลานเกิน leash */
export const targetable = (spec, hero) => Math.max(Math.abs(hero.x), Math.abs(hero.z)) > PRED.safeHalf && !inBox(hero) && dist(hero, spec.clear.c) <= P.leash;

const wolvesOf = (w, flock) => w.specs.filter((sp) => sp.flock === flock && sp.def.threat === 'wolf');
const saved = (w, flock) => (w.v.flocks[flock] ??= { t: 0 });
const memo = (w, flock) => (w.pk[flock] ??= { cool: tk(P.gap), lead: null, hunt: false, seq: 0, last: {} });
const liveOf = (w, flock) => wolvesOf(w, flock).map((sp) => w.v.animals[sp.id]).filter((a) => a.state !== 'taken');

/** ฝูงแตก : ทั้งฝูงหนีกลับลาน พัก P.scatter วินาที · ล้างแต้มโดน */
export function scatter(w, flock) {
  const st = saved(w, flock), m = memo(w, flock);
  st.back = tk(P.scatter); st.wounds = 0; m.lead = null; m.hunt = false; m.cool = tk(P.gap);
  for (const a of liveOf(w, flock)) w.news.flee.add(a.id);
  return [{ type: 'scatter', flock }];
}
/** หมาป่าตัวหนึ่งถูกอาวุธโดน (ไม่ล้ม) : นับรวม ถึง woundsMax = แตก */
export function woundPack(w, spec) {
  const st = saved(w, spec.flock);
  st.wounds = (st.wounds ?? 0) + 1;
  return st.wounds >= P.woundsMax ? scatter(w, spec.flock) : [];
}
/** หมาป่าตัวหนึ่งล้ม : ตัวที่เหลือหนี */
export const lossPack = (w, spec) => scatter(w, spec.flock);
/** ขึ้นวันใหม่ : ฝูงกลับมากล้าเต็ม */
export function resetPacks(w) {
  for (const f of Object.values(w.v.flocks)) { f.back = 0; f.wounds = 0; }
  w.pk = {};
}

/** ก่อนสมองทุก tick : นับเวลาพัก/คิว เลือกตัวนำ (ตัวที่รอนานสุด แล้วตัวใกล้สุด) จัดลำดับล้อม → T.pack[ฝูง] */
export function packTick(w, T) {
  T.pack = {};
  for (const flock of new Set(w.specs.filter((sp) => sp.def.threat === 'wolf' && sp.flock).map((sp) => sp.flock))) {
    const st = saved(w, flock), m = memo(w, flock), live = liveOf(w, flock);
    if (st.back > 0 && --st.back === 0) st.wounds = 0;
    if (m.cool > 0) m.cool--;
    const hunters = live.filter((a) => a.state === PS.stalk || a.state === PS.chase).sort((p, q) => (p.id < q.id ? -1 : 1));
    m.hunt = m.hunt && live.some(isThreat);
    if (!live.some(isAttack)) {
      if (!hunters.some((a) => a.id === m.lead)) m.lead = null;
      if (!m.lead && m.cool <= 0 && hunters.length) m.lead = pickLead(m, hunters, T.hero).id;
    }
    T.pack[flock] = { m, st, aggr: live.length >= P.minPack && !(st.back > 0), n: hunters.length, idx: new Map(hunters.map((a, i) => [a.id, i])) };
  }
}
function pickLead(m, hunters, hero) {
  const best = [...hunters].sort((p, q) => (m.last[p.id] ?? -1) - (m.last[q.id] ?? -1) || dist(p, hero) - dist(q, hero) || (p.id < q.id ? -1 : 1))[0];
  m.last[best.id] = ++m.seq;
  return best;
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const polar = (hero, th, r) => ({ x: hero.x + Math.sin(th) * r, z: hero.z + Math.cos(th) * r });

/** จุดล้อมของตัวนี้ (มุม th รัศมี r รอบคน) : เริ่มจากทิศลานเกิด (จากคนมองไป) แล้วแบ่งวงเท่า ๆ กัน · ตัวนำเข้าใกล้ที่ leadR · จุดใช้ไม่ได้เบี่ยงมุมจนได้ */
function slotOf(a, spec, T, k, lead) {
  const n = Math.max(1, k.n), i = k.idx.get(a.id) ?? 0, hero = T.hero;
  const base = Math.atan2(spec.clear.c.x - hero.x, spec.clear.c.z - hero.z) + (n > 1 ? i * 2 * Math.PI / n : 0);
  const r = lead ? P.leadR : P.ring[0] + (n > 1 ? (P.ring[1] - P.ring[0]) * i / (n - 1) : 0);
  for (const off of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2.4, -2.4, Math.PI]) if (placeFree(T.S, spec, P, polar(hero, base + off, r))) return { th: base + off, r };
  return { th: Math.atan2(a.x - hero.x, a.z - hero.z), r: Math.hypot(a.x - hero.x, a.z - hero.z) };
}
/** วนรอบคนไปยังจุดล้อม (ไม่เดินตัดผ่านตัวคน) : ส่วนหนึ่งของก้าวใช้ปรับรัศมี ที่เหลือใช้เลื่อนมุม · ติด = ลองปรับรัศมีอย่างเดียว/เลื่อนมุมอย่างเดียว · true = ขยับได้ */
function orbit(a, spec, T, slot, speed) {
  const hero = T.hero, dx = a.x - hero.x, dz = a.z - hero.z, rw = Math.hypot(dx, dz), thw = Math.atan2(dx, dz), step = speed / 60;
  const dr = slot.r - rw, dth = wrap(slot.th - thw), radial = Math.max(-step * 0.8, Math.min(step * 0.8, dr));
  const arc = Math.min(Math.sqrt(Math.max(0, step * step - radial * radial)), Math.abs(dth) * Math.max(rw, 1)) * Math.sign(dth);
  for (const [r2, arc2] of [[radial, arc], [radial, 0], [0, arc]]) {
    const r = rw + r2, p = polar(hero, thw + arc2 / Math.max(r, 1), r);
    if ((r2 || arc2) && placeFree(T.S, spec, P, p) && !crowded(a, p, T)) { a.yaw = Math.atan2(p.x - a.x, p.z - a.z); a.x = p.x; a.z = p.z; a.speed = speed; return true; }
  }
  a.speed = 0;
  return false;
}

function toStalk(a, k) {
  Object.assign(a, { state: PS.stalk, t: 0, aim: null, speed: 0 });
  if (k.m.lead === a.id) { k.m.lead = null; k.m.cool = tk(P.gap); }
}
const END = {
  /** คนถอยพ้นระยะหรือออกนอกเขต = เลิกขู่ กลับล้อม */
  abort(a, spec, T) {
    if (dist(a, T.hero) <= P.warnOut && targetable(spec, T.hero)) return false;
    toStalk(a, T.pack[spec.flock]);
    return true;
  },
  recovered: (a, spec, T) => toStalk(a, T.pack[spec.flock]),
  stunned: (a, spec, T) => toStalk(a, T.pack[spec.flock]),
};

/** ตัวที่ล้อมอยู่ : เข้าวง (ไกลจุดล้อม = ตาม chase 2.2 · ใกล้ = stalk 1.1 หันหน้าหาคน) · ตัวนำพ้นคิวและเข้าระยะ = ขู่ */
function huntTick(a, spec, T, ev, k) {
  if (!targetable(spec, T.hero)) { if (k.m.lead === a.id) k.m.lead = null; resumeNow(a, spec, T); return; }
  const lead = k.m.lead === a.id, slot = slotOf(a, spec, T, k, lead);
  if (lead && k.m.cool <= 0 && T.sinceOpen >= tk(PRED.grace) && dist(a, T.hero) <= P.engage) return beginWarn(a, T, ev);
  const far = dist(a, polar(T.hero, slot.th, slot.r)) > P.chaseFar;
  a.state = far ? PS.chase : PS.stalk;
  const yaw = a.yaw;
  orbit(a, spec, T, slot, far ? P.chaseSpeed : P.stalkSpeed);
  if (!far) { a.yaw = yaw; face(a, T.hero); }
}

/** หมาป่าหนึ่งตัวต่อ tick · done = ฝูงจัดการแล้ว · bold = สงบหากินแต่ไม่หนีเพราะคนชิด · shy = สมองเดิมทำงานเต็ม (เหลือตัวเดียว/ฝูงแตกพัก) */
export function wolfTick(a, spec, T, ev, sensed) {
  const k = T.pack?.[spec.flock];
  if (!k) return MODE.shy;
  if (isThreat(a)) {
    if (T.flock?.has(a.id)) { fleeNow(a, spec, T, ev); return MODE.done; }
    if (!k.aggr) { resumeNow(a, spec, T); return MODE.done; }
    if (a.state === PS.stalk || a.state === PS.chase) huntTick(a, spec, T, ev, k); else attack(a, spec, T, ev, P, END);
    return MODE.done;
  }
  if (!k.aggr) return MODE.shy;
  if (!targetable(spec, T.hero)) return MODE.bold;
  const resting = a.state === 'hide' || a.state === 'restWalk';
  if (!(k.m.hunt || T.noise.has(a.id) || (resting ? dist(a, T.hero) <= P.wake : sensed.seen || sensed.heard))) return MODE.bold;
  Object.assign(a, { state: PS.stalk, t: 0, path: [], speed: 0, aim: null, rounds: 0 });
  k.m.hunt = true;
  return MODE.done;
}
