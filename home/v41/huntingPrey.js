// huntingPrey.js — หมาป่าล่าสัตว์ (รุ่น 7 ขั้น 2) : หิว/อิ่ม โควตาต่อวัน → ย่อง/พุ่ง/งับ (กระต่าย ไก่ป่า) · หอนเรียกพวก → รอครบ → ล้อมล่ากวางกับหมูป่า · เหยื่อตื่นแล้วหนี (รอดเมื่อเข้ากรอบกลาง/ถึงที่หลบ/เกิน 6 วิ) · กินซาก · หอนเรียกพวกเมื่อเห็นคน
// ตรรกะล้วน ไม่สุ่ม ไม่รู้จัก DOM/Three · ไม่ import สมอง (สมองเรียก preyTick ผ่าน huntingWorld.js และมือจับ bindHunt ของ huntingPack.js) · ค่าทั้งหมดอยู่ configHunt7.js
// เหตุการณ์ที่ปล่อย : howl maul kill eaten wound (+ flee ของเหยื่อให้ฝูงหนีตาม) · ไม่มี hurt/spook/down (สัตว์กับสัตว์ไม่ทำให้คนเจ็บหรือจอสั่น) · เซสชันการล่าอยู่ในหน่วยความจำ w.hx (โหลดเซฟ = หมาป่ากลับกินปกติ ไม่ค้าง)
import { HSTATE as HS, HUNT7 as H, PREY } from './configHunt7.js';
import { SENSE } from './configHuntPlay.js';
import { PRED, PSTATE as PS } from './configPredators.js';
import { BSTATE as BS, HEAD_DOWN, SUB } from './configRoam.js';
import { followPath } from './huntingEscape.js';
import { bindHunt, engageHuman, targetable } from './huntingPack.js';
import { HUNTING, alive, animalOf, bite, canPlace, carcassOf, foeTick, hxOf, mealTick, startMeal, wolvesOf } from './huntingPreyFight.js';
import { clearOfBox, free, wolfRoute } from './huntingPreyMove.js';
import { inHours, reachOf, zoneOf } from './huntingRoam.js';
import { crowded, fleeNow, resumeNow, tk } from './huntingThreat.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const polar = (c, th, r) => ({ x: c.x + Math.sin(th) * r, z: c.z + Math.cos(th) * r });
const CALM = new Set([BS.feed, BS.suspect, BS.watch, BS.back, BS.rest]);
const OFFS = [0, 0.5, -0.5, 1, -1, 1.6, -1.6];
const FAR = 1e9;
export { HUNTING };

/* ---------- เดิน ---------- */
/** ก้าวหนึ่ง tick ไป to (เบี่ยงต้นไม้/น้ำ/เพื่อน · ไม่เข้ากรอบห้าม) · false = ขยับไม่ได้ · นับค้างต่อเนื่องใน hx.stuck */
function huntStep(hx, a, spec, T, to, speed) {
  const d = dist(a, to), step = Math.min(speed / 60, d);
  a.speed = 0;
  if (d < 1e-6) return true;
  const base = Math.atan2(to.x - a.x, to.z - a.z);
  for (const off of OFFS) {
    const p = polar(a, base + off, step);
    if (!free(T.S, spec.def.radius, p) || crowded(a, p, T)) continue;
    Object.assign(a, { yaw: base + off, x: p.x, z: p.z, speed });
    hx.stuck[a.id] = 0;
    return true;
  }
  hx.stuck[a.id] = (hx.stuck[a.id] ?? 0) + 1;
  return false;
}
const faceTo = (a, p) => { a.yaw = Math.atan2(p.x - a.x, p.z - a.z); a.speed = 0; };
const stuckOut = (hx, a) => (hx.stuck[a.id] ?? 0) >= H.stuck;

/* ---------- เหยื่อระวังหมาป่าที่กำลังล่า ---------- */
const groundedPrey = (a) => alive(a) && a.state !== BS.hide && a.state !== BS.flee && !((a.lift ?? 0) > H.air);
const behind = (a, def, p) => { const d = dist(a, p); return d > 1e-9 && (Math.sin(a.yaw) * (p.x - a.x) + Math.cos(a.yaw) * (p.z - a.z)) / d < Math.cos(def.arc * Math.PI / 360); };
/** รัศมีที่เหยื่อ p เห็นหมาป่า h ที่กำลังล่า : ตามท่าของหมาป่า · อยู่นอกมุมตา ×behind · ก้มกิน/นอน เห็นสั้นลง */
function noticeR(p, def, h) {
  let r = def.see * H.notice[h.state];
  if (behind(p, def, h)) r *= H.notice.behind;
  if (p.state === BS.feed) r *= HEAD_DOWN.has(p.sub) ? SENSE.grazeMul : p.sub === SUB.rest ? SENSE.restMul : 1;
  return r;
}
/** เหยื่อรู้ตัว : ออกวิ่งหนีไปที่หลบ (ฉากของหนีวัดจากตัวหมาป่า) · ฝูงหนีตามผ่านเหตุการณ์ flee */
export function scarePrey(w, T, ev, p, sp, from) {
  fleeNow(p, sp, { ...T, hero: { x: from.x, z: from.z } }, ev);
}
function notice(w, T, ev) {
  const hunters = wolvesOf(w).filter((a) => alive(a) && H.notice[a.state] !== undefined);
  if (!hunters.length) return;
  for (const sp of w.specs) {
    const p = animalOf(w, sp.id);
    if (sp.def.threat || !CALM.has(p.state)) continue;
    const h = hunters.find((o) => dist(o, p) <= noticeR(p, sp.def, o));
    if (h) scarePrey(w, T, ev, p, sp, h);
  }
}

/* ---------- เริ่มล่า ---------- */
const liveCount = (w, kind) => w.specs.filter((sp) => sp.kind === kind && alive(animalOf(w, sp.id))).length;
const kindOk = (w, kind) => liveCount(w, kind) >= w.specs.filter((sp) => sp.kind === kind).length * H.minLeft;
const needOf = (kind, free) => (kind === 'boar' ? Math.max(PREY.boar.min, Math.min(PREY.boar.need, 1 + free)) : PREY[kind].need);
const busyPrey = (hx, id) => hx.sess.some((s) => s.prey.includes(id));
const groupOf = (w, sp) => (sp.flock && sp.kind === 'deer' ? w.specs.filter((o) => o.flock === sp.flock).map((o) => o.id) : [sp.id]);

/** หมาป่าที่หิวและว่างพร้อมล่า : ช่วงกินของหมาป่า ยังไม่อิ่ม ไม่เจ็บ ไม่ติดพัก ไม่อยู่ในเซสชัน คนอยู่ไกล */
function hungry(w, T, hx, a, sp) {
  if (!alive(a) || !CALM.has(a.state) || a.fed || a.back > 0 || a.meal || (a.hp ?? sp.def.hp) < sp.def.hp) return false;
  if ((hx.cool[a.id] ?? 0) > w.openT || hx.sess.some((s) => s.ids.includes(a.id)) || dist(T.hero, a) <= H.humanFar) return false;
  return inHours(sp.def, T.min, false);
}
/** เหยื่อที่ล่าได้ตอนนี้ (ตัวใกล้สุดที่หมาป่า a เห็น) */
function pickPrey(w, T, hx, a) {
  let best = null, bd = Infinity;
  for (const sp of w.specs) {
    const p = animalOf(w, sp.id), P = PREY[sp.kind];
    if (!P || sp.def.threat === 'wolf' || !groundedPrey(p) || !CALM.has(p.state) || (sp.teach && !w.v.taught) || !kindOk(w, sp.kind)) continue;
    const d = dist(a, p);
    if (d > P.spot || d >= bd || !clearOfBox(p, H.margin) || busyPrey(hx, sp.id)) continue;
    best = { sp, p }; bd = d;
  }
  return best;
}
/** หมาป่าที่หิวว่างในระยะเรียก (ไม่รวมตัวเรียก) · อ้อมกรอบกลาง/สะพานแล้วไปถึงได้ */
function freeWolves(w, T, hx, caller, hungryOnly) {
  return w.specs.filter((sp) => sp.def.threat === 'wolf' && sp.id !== caller.id).map((sp) => ({ sp, a: animalOf(w, sp.id) }))
    .filter(({ sp, a }) => alive(a) && CALM.has(a.state) && !a.meal && !(a.back > 0) && (!hungryOnly || hungry(w, T, hx, a, sp)) && !hx.sess.some((s) => s.ids.includes(a.id)) && dist(a, caller) <= H.howl.range);
}
function openSession(w, T, hx, ev, a, sp, pick) {
  const free = freeWolves(w, T, hx, a, true).length, need = needOf(pick.sp.kind, free), pack = need > 1;
  if (pack && 1 + free < need) return false;
  if (!wolfRoute(T.S, sp.def, a, pick.p)) { hx.cool[a.id] = w.openT + tk(H.chase.rest); return false; }
  const s = { id: ++hx.seq, kind: pick.sp.kind, pack, need, prey: groupOf(w, pick.sp), target: pick.sp.id, ids: [a.id], phase: pack ? 'howl' : 'hunt', t: 0, chase: 0, go: false, human: false };
  hx.sess.push(s);
  if (pack) beginHowl(w, ev, a, pick.p); else Object.assign(a, { state: HS.prowl, t: 0, path: [], aim: null, speed: 0 });
  return true;
}
function startHunts(w, T, hx, ev) {
  if (w.v.hunt.kills >= H.dayKills || !canPlace(w.v)) return;
  for (const sp of w.specs) {
    const a = animalOf(w, sp.id);
    if (sp.def.threat !== 'wolf' || !hungry(w, T, hx, a, sp)) continue;
    const pick = pickPrey(w, T, hx, a);
    if (pick) openSession(w, T, hx, ev, a, sp, pick);
  }
}

/* ---------- หอน ---------- */
function beginHowl(w, ev, a, at) {
  Object.assign(a, { state: HS.howl, t: 0, path: [], aim: null, speed: 0 });
  if (at) faceTo(a, at);
  ev.push({ type: 'howl', id: a.id, x: a.x, z: a.z });
}
/** ผูกหมาป่า b ให้วิ่งไปจุด dest ด้วยเส้นทางอ้อมกรอบ (ยืมเขตของตัวเรียก : คนที่ตัวเรียกไล่ได้ ตัวนี้ไล่ได้) · ไม่มีทาง = false */
function sendJoin(w, T, caller, b, dest) {
  const bsp = w.byId.get(b.id), csp = w.byId.get(caller.id), path = wolfRoute(T.S, bsp.def, b, dest);
  if (!path) return false;
  bsp.loan = { x: zoneOf(csp).x, z: zoneOf(csp).z, reach: reachOf(csp) };
  Object.assign(b, { state: HS.join, t: 0, path, best: FAR, stall: 0, retry: 0, speed: 0, aim: null });
  return true;
}
/** จุดรอห่างเหยื่อ : ฝั่งที่หมาป่ามา (เอียงตามลำดับตัว) · ยืนไม่ได้หรือใกล้ตัวไหนในฝูงเกินไป = ลองเอียงเพิ่ม */
function stationFor(T, def, prey, group, from, k) {
  const base = Math.atan2(from.x - prey.x, from.z - prey.z) + k * 0.9, r = H.howl.stationRing[k % 2];
  for (const off of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 2]) {
    const p = polar(prey, base + off, r);
    if (free(T.S, def.radius, p) && group.every((o) => dist(o, p) >= H.howl.stationRing[0])) return p;   // ห่างเหยื่อทุกตัวในฝูงพอที่จะไม่ถูกเห็น
  }
  return null;
}
function summon(w, T, hx, s, caller, prey) {
  const list = freeWolves(w, T, hx, caller, !s.human), at = s.human ? { x: caller.x, z: caller.z } : null, group = s.prey.map((id) => animalOf(w, id)).filter(alive);
  list.forEach(({ sp, a }, k) => {
    const dest = at ?? stationFor(T, sp.def, prey, group, a, k + 1);
    if (dest && sendJoin(w, T, caller, a, dest)) s.ids.push(a.id);
  });
}

/* ---------- เซสชัน ---------- */
function endSession(w, T, hx, ev, s, rest = true) {
  for (const id of s.ids) {
    const a = animalOf(w, id), sp = w.byId.get(id);
    if (!alive(a) || !HUNTING.has(a.state) || a.meal) continue;
    if (rest) hx.cool[id] = w.openT + tk(H.chase.rest);
    resumeNow(a, sp, T, ev);
  }
  return true;
}
function howlPhase(w, T, hx, ev, s, prey) {
  const a = animalOf(w, s.ids[0]), t = prey[0];
  if (a.t < tk(H.howl.sec)) { faceTo(a, t); return false; }
  summon(w, T, hx, s, a, t);
  Object.assign(a, { state: HS.wait, t: 0, speed: 0 });
  s.phase = 'gather'; s.t = 0; s.need = Math.min(s.need, s.ids.length);   // ที่ไปถึงจริงเท่านั้น
  return s.need < PREY[s.kind].min ? endSession(w, T, hx, ev, s) : false;
}
/** รอพวก : ตามห่าง ๆ ให้อยู่ในช่วง [keep, keep+] ไม่เข้าใกล้เกิน */
function shadow(w, hx, T, a, sp, t) {
  const d = dist(a, t), lo = H.howl.stationRing[0] - 0.6, hi = H.howl.stationRing[1] + 1.5;
  if (d < lo) huntStep(hx, a, sp, T, { x: a.x + (a.x - t.x), z: a.z + (a.z - t.z) }, H.prowl);
  else if (d > hi) huntStep(hx, a, sp, T, t, H.prowl);
  else faceTo(a, t);
}
function gatherPhase(w, T, hx, ev, s, prey) {
  s.t++;
  const t = animalOf(w, s.target), ids = s.ids.map((id) => animalOf(w, id));
  for (const a of ids) {
    const sp = w.byId.get(a.id);
    if (a.state === HS.join) { if (followPath(a, H.howl.speed) || !a.path.length) Object.assign(a, { state: HS.wait, t: 0, speed: 0 }); } else shadow(w, hx, T, a, sp, t);
  }
  if (ids.filter((a) => a.state === HS.wait).length >= s.need) return beginHunt(w, T, hx, ev, s, prey);
  return s.t > tk(H.howl.wait) ? endSession(w, T, hx, ev, s) : false;
}
function beginHunt(w, T, hx, ev, s, prey) {
  s.phase = 'hunt'; s.chase = 0; s.t = 0;
  slowest(w, s, prey);
  for (const id of s.ids) Object.assign(animalOf(w, id), { state: HS.dash, t: 0, speed: 0 });
  const wolves = s.ids.map((id) => animalOf(w, id));
  if (s.kind === 'deer') for (const p of prey) if (CALM.has(p.state)) scarePrey(w, T, ev, p, w.byId.get(p.id), nearestOf(wolves, p));
  return false;
}
/** ฝูงที่มีลำดับความเร็ว (pace) : ตั้งความเร็ววิ่งหนีตามลำดับ · ตัวช้าสุดที่ยังยืนอยู่ = เป้า */
function slowest(w, s, prey) {
  const pace = PREY[s.kind]?.pace;
  if (!pace) return;
  prey.forEach((p, i) => { if (alive(p)) p.slow = pace[Math.min(i, pace.length - 1)]; });
  const list = prey.filter((p) => alive(p) && CALM.has(p.state));
  if (list.length) s.target = list.reduce((b, p) => ((p.slow ?? 1) < (b.slow ?? 1) ? p : b)).id;
}
const nearestOf = (list, p) => list.reduce((b, o) => (dist(o, p) < dist(b, p) ? o : b), list[0]);

/** เป้าที่ไล่ : เดิมถ้ายังใช้ได้ ไม่งั้นตัวที่ใกล้หมาป่าสุด · ใช้ไม่ได้ = ลอย ซ่อน ล้ม เข้ากรอบ */
function pickTarget(w, hx, s, prey, wolves) {
  const ok = (p) => alive(p) && p.state !== BS.hide && !((p.lift ?? 0) > H.air) && clearOfBox(p, 0);
  const cur = animalOf(w, s.target);
  if (ok(cur)) return cur;
  const list = prey.filter(ok).sort((p, q) => Math.min(...wolves.map((o) => dist(o, p))) - Math.min(...wolves.map((o) => dist(o, q))) || (p.id < q.id ? -1 : 1));
  s.target = list[0]?.id ?? s.target;
  return list[0] ?? null;
}
/** จุดบนทางหนีของเหยื่อที่อยู่ข้างหน้าไปตามทาง L หน่วย */
function aheadOn(t, L) {
  let at = t, left = L;
  for (const p of t.path ?? []) {
    const d = dist(at, p);
    if (d >= left && d > 1e-9) return { x: at.x + (p.x - at.x) * left / d, z: at.z + (p.z - at.z) * left / d };
    left -= d; at = p;
  }
  return { x: at.x, z: at.z };
}
/** จุดที่หมาป่าตัวที่ i เล็ง : หมูป่า = ช่องรอบตัว · เหยื่อที่วิ่งหนี = ตัวแรกไล่ตามหลัง ตัวต่อ ๆ ไปตัดหน้าบนทางไปที่หลบ · อื่น ๆ = ตัวเหยื่อ */
function aimOf(s, i, n, a, t) {
  if (s.kind === 'boar') return polar(t, Math.atan2(a.x - t.x, a.z - t.z) + (i - (n - 1) / 2) * 1.1, H.bite.reach * 0.85);
  return t.state === BS.flee && i > 0 ? aheadOn(t, H.lead[Math.min(i, H.lead.length - 1)]) : t;
}
/** ย่อง : เหยื่อตัวเล็ก (ไม่ใช่ฝูง) ย่องเข้าทางด้านหลังเหยื่อ (นอกมุมตา) จนใกล้พอแล้วค่อยเล็งตัว */
function stalkPoint(P, t, a) {
  if (!P.back) return t;
  const away = t.yaw + Math.PI, at = Math.atan2(a.x - t.x, a.z - t.z), off = Math.atan2(Math.sin(at - away), Math.cos(at - away));
  if (Math.abs(off) > H.stalk.turn) return polar(t, at - Math.sign(off) * H.stalk.step, Math.max(dist(a, t), P.circle));   // อยู่ด้านหน้า = วนอ้อมนอกวงที่เหยื่อเห็น
  const spot = polar(t, away, P.back);
  return dist(a, spot) > H.bite.sep ? spot : t;
}
function attackStep(w, T, hx, ev, s, a, i, n, t) {
  const sp = w.byId.get(a.id), P = PREY[t.kind], d = dist(a, t), reach = P.reach ?? H.bite.reach;
  if (a.state === HS.maul) { if (a.t < tk(H.bite.maul)) return faceTo(a, t); Object.assign(a, { state: HS.dash, t: 0 }); }
  if (a.state === HS.prowl && (d <= P.pounce || t.state === BS.flee)) Object.assign(a, { state: HS.dash, t: 0 });
  if (a.state === HS.dash && d <= reach && (a.cd ?? 0) <= w.openT) return bite(w, hx, a, t, ev) ? 'kill' : null;
  const to = a.state === HS.prowl ? stalkPoint(P, t, a) : aimOf(s, i, n, a, t);
  if (a.state === HS.dash && d <= reach) return faceTo(a, t);
  huntStep(hx, a, sp, T, to, a.state === HS.prowl ? H.prowl : P.dash);
  return null;
}
/** ชนะ : หมาป่าทุกตัวในเซสชันไปกินซากที่ล้ม */
function feast(w, hx, s, t) {
  const d = w.v.drops.find((x) => x.animalId === t.id);
  w.v.hunt.kills++;
  for (const id of s.ids) { const a = animalOf(w, id); if (alive(a) && d) { startMeal(w, hx, a, d); Object.assign(a, { state: HS.join, t: 0, speed: 0, path: [] }); } }
  return true;
}
function huntPhase(w, T, hx, ev, s, prey) {
  const wolves = s.ids.map((id) => animalOf(w, id)), t = pickTarget(w, hx, s, prey, wolves);
  if (!t || t.state === BS.hide || (s.kind === 'boar' && wolves.length < 2 && (t.hp ?? Infinity) > H.boar.finish)) return endSession(w, T, hx, ev, s);
  const dashing = wolves.some((a) => a.state === HS.dash || a.state === HS.maul);
  if (dashing ? ++s.chase > tk(s.kind === 'boar' ? H.chase.fight : H.chase.max) : ++s.t > tk(H.chase.prowl) || (t.state === BS.flee && dist(nearestOf(wolves, t), t) > H.chase.start)) return endSession(w, T, hx, ev, s);
  let won = false;
  wolves.forEach((a, i) => { if (!won && attackStep(w, T, hx, ev, s, a, i, wolves.length, t) === 'kill') won = true; });
  if (won) return feast(w, hx, s, t);
  return wolves.some((a) => stuckOut(hx, a)) ? endSession(w, T, hx, ev, s) : false;
}
function humanCallPhase(w, T, hx, ev, s) {
  const caller = animalOf(w, s.ids[0]), sp = w.byId.get(caller.id);
  if (s.phase === 'howl') {
    if (caller.t < tk(H.howl.sec)) { faceTo(caller, T.hero); return false; }
    summon(w, T, hx, s, caller, caller);
    engageHuman(w, caller, sp); s.phase = 'gather';
    return false;
  }
  for (const id of s.ids.slice(1)) {
    const b = animalOf(w, id), bsp = w.byId.get(id);
    if (b.state !== HS.join) continue;
    if (followPath(b, H.howl.speed) || dist(b, caller) <= H.howl.join || !b.path.length) toHuman(w, T, ev, b, bsp);
  }
  return s.ids.every((id) => animalOf(w, id).state !== HS.join);
}
function toHuman(w, T, ev, b, bsp) {
  if (targetable(bsp, T.hero, T.S)) engageHuman(w, b, bsp); else resumeNow(b, bsp, T, ev);
}
const PHASE = { howl: howlPhase, gather: gatherPhase, hunt: huntPhase };
function stepSession(w, T, hx, ev, s) {
  s.ids = s.ids.filter((id) => { const a = animalOf(w, id); return alive(a) && (HUNTING.has(a.state) || (s.human && a.state !== BS.taken)) && !a.meal; });
  if (!s.ids.length) return true;
  if (s.human) return humanCallPhase(w, T, hx, ev, s);
  const prey = s.prey.map((id) => animalOf(w, id)).filter(alive);
  if (!prey.length) return endSession(w, T, hx, ev, s, false);
  return PHASE[s.phase](w, T, hx, ev, s, prey);
}

/* ---------- กินซาก ---------- */
const eatSpot = (d, a) => polar(d, Number(a.id.slice(1)) * 2.1 + 0.5, H.eat.ring);
function mealWolves(w, T, hx, ev) {
  for (const a of wolvesOf(w)) {
    if (!a.meal || (a.state !== HS.join && a.state !== HS.eat)) continue;
    const d = carcassOf(w, a.meal), sp = w.byId.get(a.id);
    if (!d) { a.meal = null; resumeNow(a, sp, T, ev); continue; }
    const spot = eatSpot(d, a);
    if (dist(a, spot) > 0.2) {
      a.state = HS.join;
      if (!huntStep(hx, a, sp, T, spot, H.howl.speed) && stuckOut(hx, a)) { a.meal = null; resumeNow(a, sp, T, ev); }
    } else { a.state = HS.eat; faceTo(a, d); }
  }
}
/** คนเข้า ≤ humanNear = หมาป่าที่ล่า/กินอยู่หันมาขู่คน · ถอยพ้น humanBack = ตัวที่ยังมีซากค้างกลับไปกิน */
function humanCheck(w, T, hx) {
  for (const a of wolvesOf(w)) {
    const sp = w.byId.get(a.id), d = dist(T.hero, a);
    if (HUNTING.has(a.state) && d <= H.humanNear && targetable(sp, T.hero, T.S)) engageHuman(w, a, sp);
    else if (a.meal && (a.state === PS.stalk || a.state === PS.chase) && d > H.humanBack && carcassOf(w, a.meal)) Object.assign(a, { state: HS.join, t: 0, speed: 0, path: [], aim: null });
  }
}

/** หนึ่ง tick ของการล่าทั้งทุ่ง (เรียกก่อนสมองรายตัว) → เหตุการณ์ */
export function preyTick(w, T) {
  const hx = hxOf(w), ev = [];
  humanCheck(w, T, hx);
  notice(w, T, ev);
  hx.sess = hx.sess.filter((s) => !stepSession(w, T, hx, ev, s));
  mealWolves(w, T, hx, ev);
  mealTick(w, T, hx, ev);
  for (const sp of w.specs) if (sp.def.threat === 'boar') { const a = animalOf(w, sp.id); if (alive(a)) foeTick(w, T, hx, a, sp, ev); }
  if (w.openT >= tk(PRED.grace) && w.openT % H.every === 0) startHunts(w, T, hx, ev);
  return ev;
}

/* ---------- หอนเรียกคน (ตัวเดียวเห็นคนครั้งแรก) ---------- */
/** ตัวเดียว (ไม่มีหมาป่าตัวอื่นที่ยังอยู่ใกล้) เห็น/ได้ยินคนครั้งแรก : หยุดหอน 2 วิ เรียกพวกที่ว่างในระยะ 70 แล้วค่อยล้อมคน (ครั้งเดียวต่อตัวต่อวัน) · → true = เข้าท่าหอนแล้ว */
function humanHowl(a, spec, T, ev) {
  const w = T.w, hx = hxOf(w);
  if (hx.howled.has(a.id) || wolvesOf(w).some((o) => o !== a && alive(o) && dist(o, a) <= H.lone.near)) return false;
  hx.howled.add(a.id);
  hx.sess.push({ id: ++hx.seq, kind: 'human', pack: false, need: 1, prey: [], target: null, ids: [a.id], phase: 'howl', t: 0, chase: 0, go: true, human: true });
  beginHowl(w, ev, a, T.hero);
  return true;
}
bindHunt({ busy: (a) => HUNTING.has(a.state), howl: humanHowl });
