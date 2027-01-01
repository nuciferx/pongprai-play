// huntingTutor.js — บทสอนรอบแรกทีละประโยค : เห็น R1 → เข้าหญ้าสูงทาง ก → ก้มกินค่อยไป → กดค้างให้วงเต็ม (หอกไกล) หรือกดตี (ใกล้/ขวาน/เคียว) → แตะซาก (หรือหอก → ถอยรอ) · ตรรกะล้วน
// w = สถานะโลกจาก huntingWorld.js { S, v, specs, hero, ctx, tut:{k}, spear } · ไม่เซฟอะไรนอกจาก v.taught (ความคืบหน้าของลูกศร k อยู่ในหน่วยความจำ)
import { say } from './bag.js';
import { ANIMALS, HUNT_TEXT, TEACH } from './configHuntPlay.js';
import { THREAT_TEXT } from './configPredators.js';
import { canCut } from './ch1/butcherRules.js';
import { THROW_ID, THROW_TEXT } from './ch1/configThrow.js';
import { heldId, weaponsOf } from './ch1/huntRules.js';
import { WEAPON_TEXT, WEAPONS } from './configWeapons.js';
import { STATE, groundedAnimal } from './huntingBrain.js';
import { nearestDrop } from './huntingDrops.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const pt = ([x, z]) => ({ x, z });
/** ข้อความตอนกระต่ายอยู่ในระยะ 4.5 : หอกไกล = กดค้าง · ใกล้พอตีได้ = กดตี · ขวาน/เคียว ยังไกล = ให้เข้าไปใกล้ */
function nearText(w, d) {
  const wp = WEAPONS[heldId(w.g, w.v.weapon)];
  if (d <= wp.range) return WEAPON_TEXT.tutorNear(wp.act);
  return wp.id === 'spear' ? HUNT_TEXT.hold : WEAPON_TEXT.tutorGetNear(wp.act);
}
/** ถือหินครั้งแรก : บอกด้วยข้อความอย่างเดียว ไม่ชี้ตัวสัตว์ (ชี้เฉพาะซากที่ล้มแล้ว) · ไกลเกิน = เงียบ */
function stoneTip(w) {
  const { v, hero } = w, d = nearestDrop(v.drops.filter((x) => !x.by && x.animalId), hero);
  if (d) return { step: 'carcass', text: canCut(w.g) ? THROW_TEXT.cut : THROW_TEXT.carcass, at: { x: d.x, z: d.z } };
  if (w.stone.drawing()) return { step: 'hold', text: THROW_TEXT.steady, at: null };
  const near = w.specs.some((sp) => sp.kind === 'rabbit' && groundedAnimal(v.animals[sp.id]) && dist(v.animals[sp.id], hero) <= TEACH.see);
  return near ? { step: 'near', text: THROW_TEXT.near, at: null } : null;
}
const teacher = (w) => w.specs.find((sp) => sp.teach);

/** ถึงจุดปัจจุบันของทาง ก ภายใน 0.5 → ลูกศรขยับไปจุดถัดไป */
export function advanceTutorial(w) {
  const r1 = teacher(w), P = r1?.clear.paths[0];
  if (!P || w.v.taught || w.tut.k >= P.length) return;
  if (dist(w.hero, pt(P[w.tut.k])) <= TEACH.arrive) w.tut.k++;
}
/** → { step, text, at } | null · at = จุดที่ลูกศรชี้ (null = ไม่ชี้) · null = ไม่มีบทสอน (เก็บกระต่ายแล้ว หรือยังไม่มีอาวุธ) */
export function tutorial(w) {
  const r1 = teacher(w), { v, hero } = w;
  if (!r1 || v.taught || !weaponsOf(w.g).length) return null;
  if (heldId(w.g, v.weapon) === THROW_ID) return stoneTip(w);
  if (!WEAPONS[heldId(w.g, v.weapon)]) return null;   // ถือมีด
  const a = v.animals[r1.id], P = r1.clear.paths[0], d = nearestDrop(v.drops.filter((x) => !x.by), hero), here = { x: a.x, z: a.z };
  if (d) return { step: d.animalId ? 'carcass' : 'spear', text: d.animalId ? HUNT_TEXT.carcass(ANIMALS[d.kind]?.label ?? '') : HUNT_TEXT.spear, at: { x: d.x, z: d.z } };
  if (w.spear.drawing()) return { step: 'hold', text: HUNT_TEXT.hold, at: here };
  if (v.firstThrow && (a.state === STATE.flee || !groundedAnimal(a))) return { step: 'back', text: HUNT_TEXT.back, at: dist(hero, r1.clear.c) > TEACH.retreat ? null : pt(P[0]) };
  if (groundedAnimal(a) && dist(a, hero) <= TEACH.range) return { step: 'hold', text: nearText(w, dist(a, hero)), at: here };
  const k = w.tut.k, cam = w.ctx.camYaw, turned = cam !== undefined && Math.abs(wrap(cam - (w.S.start?.cam ?? TEACH.camStart))) > TEACH.camTurn;
  return { step: k ? 'creep' : 'enter', text: k ? HUNT_TEXT.creep : turned ? HUNT_TEXT.enterCam : HUNT_TEXT.enter, at: pt(P[Math.min(k, P.length - 1)]) };
}

/** ครั้งแรกที่ภัยชนิดหนึ่งขู่ (เหตุการณ์ warn) : บอกครั้งเดียวต่อชนิด จำใน v.told (เซฟ) → [say] */
export function warnTips(w, events) {
  const out = [];
  for (const e of events) {
    if (e.type !== 'warn' || !THREAT_TEXT[e.kind] || w.v.told[e.kind]) continue;
    w.v.told[e.kind] = true;
    out.push(say(THREAT_TEXT[e.kind]));
  }
  return out;
}
