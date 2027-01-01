// fightRules.js — ต่อสู้กับคนเฝ้าลังฝั่งตัวเรา : ของในมือ ตี กัน และความเจ็บที่ได้รับ · ตรรกะล้วน · สมองของเขาอยู่ใน foeRules.js
// w = สถานะโลกของทุ่ง (huntingWorld.js) · w.foe = createFoe | null · w.brace = { yaw, t, armed } ช่วงที่ยกแขนกัน | null
import { ARMS, BARE_ARM, FIGHT_VIEW as V, FOE_BODY, FOE_SPOT, GUARD } from './configFoe.js';
import { JUNK_PILES } from './configJunk.js';
import { createFoe } from './foeRules.js';
import { heldId } from './huntRules.js';
import { circlesOf } from './junkRules.js';
import { fights, hurtBody, isDead } from './woundRules.js';

const DT = 1 / 60, RAD = Math.PI / 180;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), yawTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);

/** คนเฝ้าลังของทุ่ง · ปิดระบบบาดแผล = ไม่มี */
export function openFoe(w) {
  if (!fights(w.g)) return null;
  const { crate } = FOE_SPOT, piles = Object.values(JUNK_PILES).filter((p) => p.map === w.S.id).flatMap(circlesOf);
  return createFoe({ g: w.g, S: w.S, box: w.s, hero: () => w.hero, brace: () => w.brace, gun() { const s = w.guns?.view(); return s?.aiming ? { yaw: s.yaw } : null; }, solids: [{ x: crate.x, z: crate.z, r: crate.solid }, ...piles] });
}
export function tickBrace(w) { if (w.brace && (w.brace.t += DT) > GUARD.to) w.brace = null; }
/** เหตุการณ์ของเขา + ผลต่อเรา : หักแรงและชีวิตเมื่อโดน · เพิ่งโดนอย่างอื่นล้มอยู่ (hurtCd) = ไม่โดนซ้ำ */
export function settleFoe(w, events) {
  const out = [];
  for (const e of events) {
    if (e.type !== 'hurt') { out.push(e); continue; }
    if (w.hurtCd > 0 || isDead(w.g)) continue;
    out.push(e);
    if (w.g.ride) { out.push({ type: 'spook', id: e.id }); continue; }
    spend(w.g, e.loss);
    if (e.kind === 'braced') continue;
    const r = hurtBody(w.g, e.kind);
    w.hurtCd = Math.max(w.hurtCd, Math.round(r.immune / DT)); out.push({ type: 'wound', id: e.id, level: r.level });
  }
  return out;
}
const spend = (g, n) => { g.vit.energy = Math.max(0, g.vit.energy - n); };
/** ของในมือที่ใช้ตีคน · ปืน ธนู หิน หรือหอกที่ไม่ได้อยู่กับตัว = มือเปล่า */
export function armId(w) {
  const id = heldId(w.g, w.v.weapon);
  return id in ARMS && (id !== 'spear' || w.v.spear.state === 'ready') ? id : BARE_ARM;
}

/** ให้มือและภาพของผู้เล่น (R.foe) */
export function foeApi(w) {
  const { foe } = w;
  if (!foe) return null;
  return {
    view: foe.view, state: foe.state, body: foe.body, alive: foe.alive, arm: () => armId(w),
    /** เอาเรื่องอยู่และใกล้พอที่ต้องตั้งการ์ด */
    hot: (at) => foe.hostile() && dist(foe.body, at) <= V.hot,
    /** เริ่มตี : เสียแรงตั้งแต่ออกท่า → ตัวคูณความแรง (แรงหมด = เบาลง) */
    wind() { const A = ARMS[armId(w)], k = w.g.vit.energy < A.cost ? V.tired : 1; spend(w.g, A.cost); return k; },
    /** ถึงจังหวะโดนของท่า → เหตุการณ์ */
    strike(id, at, yaw, k = 1) {
      const A = ARMS[id], b = foe.body, d = dist(b, at), miss = { type: 'brawl', arm: id, hit: false, x: at.x, z: at.z };
      if (!foe.alive() || d > A.range + FOE_BODY.radius || Math.abs(wrap(yawTo(at, b) - yaw)) > (A.arc / 2) * RAD) return [miss];
      const { ev } = foe.struck({ life: A.life * k, level: A.level, secs: A.stun });
      return [{ ...miss, hit: true, x: b.x, z: b.z }, ...ev];
    },
    /** ยกแขนกันไปทาง yaw · false = ไม่มีแรง */
    guard(yaw) { if (w.g.vit.energy < GUARD.cost) return false; spend(w.g, GUARD.cost); w.brace = { yaw, t: 0, armed: armId(w) !== BARE_ARM }; return true; },
    dodge() { if (w.g.vit.energy < GUARD.dodge.cost) return false; spend(w.g, GUARD.dodge.cost); w.brace = null; return true; },
    drop() { w.brace = null; },
  };
}
