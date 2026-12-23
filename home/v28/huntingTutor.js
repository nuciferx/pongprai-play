// huntingTutor.js — บทสอนรอบแรกทีละประโยค : เห็น R1 → เข้าหญ้าสูงทาง ก → ก้มกินค่อยไป → กดค้างให้วงเต็ม → แตะห่อ (หรือหอก → ถอยรอ) · ตรรกะล้วน
// w = สถานะโลกจาก huntingWorld.js { S, v, specs, hero, ctx, tut:{k}, spear } · ไม่เซฟอะไรนอกจาก v.taught (ความคืบหน้าของลูกศร k อยู่ในหน่วยความจำ)
import { HUNT_TEXT, TEACH } from './configHuntPlay.js';
import { STATE, groundedAnimal } from './huntingBrain.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const pt = ([x, z]) => ({ x, z });
const teacher = (w) => w.specs.find((sp) => sp.teach);

/** ถึงจุดปัจจุบันของทาง ก ภายใน 0.5 → ลูกศรขยับไปจุดถัดไป */
export function advanceTutorial(w) {
  const r1 = teacher(w), P = r1?.clear.paths[0];
  if (!P || w.v.taught || w.tut.k >= P.length) return;
  if (dist(w.hero, pt(P[w.tut.k])) <= TEACH.arrive) w.tut.k++;
}
/** → { step, text, at } | null · at = จุดที่ลูกศรชี้ (null = ไม่ชี้) · null = ไม่มีบทสอน (รับห่อกระต่ายแล้ว) */
export function tutorial(w) {
  const r1 = teacher(w), { v, hero } = w;
  if (!r1 || v.taught) return null;
  const a = v.animals[r1.id], P = r1.clear.paths[0], d = v.drop, here = { x: a.x, z: a.z };
  if (d) return { step: d.animalId ? 'bundle' : 'spear', text: d.animalId ? HUNT_TEXT.bundle : HUNT_TEXT.spear, at: { x: d.x, z: d.z } };
  if (w.spear.drawing()) return { step: 'hold', text: HUNT_TEXT.hold, at: here };
  if (v.firstThrow && (a.state === STATE.flee || !groundedAnimal(a))) return { step: 'back', text: HUNT_TEXT.back, at: dist(hero, r1.clear.c) > TEACH.retreat ? null : pt(P[0]) };
  if (groundedAnimal(a) && dist(a, hero) <= TEACH.range) return { step: 'hold', text: HUNT_TEXT.hold, at: here };
  const k = w.tut.k, cam = w.ctx.camYaw, turned = cam !== undefined && Math.abs(wrap(cam - (w.S.start?.cam ?? TEACH.camStart))) > TEACH.camTurn;
  return { step: k ? 'creep' : 'enter', text: k ? HUNT_TEXT.creep : turned ? HUNT_TEXT.enterCam : HUNT_TEXT.enter, at: pt(P[Math.min(k, P.length - 1)]) };
}
