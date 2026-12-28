// huntingAim.js — เล็งหอกเอง : ระยะตามการง้าง · จุดเล็งจากการลากนิ้ว · ช่วยเล็ง (ดูดเข้าหาตัว นำเป้า) · วิถีตกที่ชนต้นไม้ สันเนิน น้ำ · ตัวที่โดนตอนหอกถึงพื้น · จำตัวที่เห็นเข้าพง
// ตรรกะล้วน ไม่สุ่ม ไม่รู้จักภาพและ DOM · ใช้โดย huntingSpear.js (กติกา) และ huntingInput.js (ลากนิ้ว)
import { AIM } from './configAim.js';
import { FLEE, SPEAR, WATER } from './configHuntPlay.js';
import { STATE, groundedAnimal } from './huntingBrain.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const mix = (a, b, k) => a + (b - a) * k;

/** ระยะไกลสุดเมื่อง้างมา ticks tick : r0 → r1 เส้นตรงจนเต็ม (SPEAR.draw) */
export const rangeAt = (ticks) => mix(AIM.r0, AIM.r1, Math.max(0, Math.min(1, ticks / SPEAR.draw)));

/** จุด p ที่ถูกหนีบไว้ไม่ให้ไกลจาก from เกิน range */
export function clampTo(from, p, range) {
  const d = dist(from, p);
  return d <= range || d < 1e-9 ? { x: p.x, z: p.z } : { x: from.x + (p.x - from.x) / d * range, z: from.z + (p.z - from.z) / d * range };
}
/** ข้างหน้าตัว (yaw แบบ +z = 0) ห่าง range */
export const forwardPoint = (from, yaw, range) => ({ x: from.x + Math.sin(yaw) * range, z: from.z + Math.cos(yaw) * range });

/**
 * จุดเล็งจากการลากนิ้ว (dx, dy พิกเซลจอ · ลงล่าง = เข้าหากล้อง) เทียบทิศจอกับกล้อง : ลากขึ้น = ไปไกลจากกล้อง · ระยะลาก full px = r1
 * (สูตรเดียวกับ steer() ใน view.js) · ลากไม่ถึง drag.start = null
 */
export function dragPoint(from, camYaw, dx, dy) {
  const len = Math.hypot(dx, dy);
  if (len < AIM.drag.start) return null;
  const c = Math.cos(camYaw), s = Math.sin(camYaw), wx = (dx * c + dy * s) / len, wz = (dy * c - dx * s) / len, d = Math.min(1, len / AIM.drag.full) * AIM.r1;
  return { x: from.x + wx * d, z: from.z + wz * d };
}

/** ที่ที่สัตว์จะอยู่ตอนหอกถึง : นำเป้าตามเวลาบิน × AIM.lead ตามทิศและความเร็วตอนนี้ */
export function leadPoint(a) {
  const k = (a.speed ?? 0) * (SPEAR.flight / 60) * AIM.lead;
  return k > 0 ? { x: a.x + Math.sin(a.yaw ?? 0) * k, z: a.z + Math.cos(a.yaw ?? 0) * k } : { x: a.x, z: a.z };
}

/** ตัวที่ดูดจุดเล็ง p เข้าหา : เห็นอยู่ (ไม่ซ่อน ไม่ลอย) และห่างจาก p ≤ AIM.snap · ใกล้สุดก่อน เสมอใช้ id */
export function snapTarget(animals, p) {
  let best = null, bd = Infinity;
  for (const a of animals) {
    if (!a || !groundedAnimal(a)) continue;
    const d = dist(a, p);
    if (d <= AIM.snap + 1e-9 && (d < bd - 1e-9 || (Math.abs(d - bd) <= 1e-9 && a.id < best.id))) { best = a; bd = d; }
  }
  return best;
}

/**
 * แนวหอกจาก from ถึง to (ตรวจทุก SPEAR.sample) : ชนลำต้น ติดสันเนิน ข้ามน้ำเปิด หรือออกนอกขอบ = หอกตกที่จุดตัวอย่างก่อนหน้า (ริมฝั่งฝั่งเรา) · ไม่ชน = to
 * → { x, z, stopped }
 */
export function trace(S, from, to) {
  const d = dist(from, to), n = Math.max(1, Math.ceil(d / SPEAR.sample)), y0 = S.footY(from.x, from.z) + SPEAR.hand, y1 = S.footY(to.x, to.z);
  let last = { x: from.x, z: from.z };
  for (let i = 1; i <= n; i++) {
    const u = i / n, p = { x: mix(from.x, to.x, u), z: mix(from.z, to.z, u) };
    if (!flies(S, p, u, d, y0, y1)) return { ...last, stopped: true };
    last = p;
  }
  return { x: to.x, z: to.z, stopped: false };
}
function flies(S, p, u, d, y0, y1) {
  if (Math.abs(p.x) > FLEE.edge || Math.abs(p.z) > FLEE.edge) return false;
  if (S.streamOf(p) < WATER && !S.onBridge(p.x, p.z)) return false;
  if (S.trees.some((t) => dist(p, t) < t.r)) return false;
  return (1 - u) * d < SPEAR.ridgeTail || S.footY(p.x, p.z) <= mix(y0, y1, u) + 4 * u * (1 - u) * SPEAR.arc + SPEAR.ridgePad;
}

/** จุดตกของการเล็งเอง : หนีบระยะ → ดูดเข้าหาตัวที่เห็น (+นำเป้า) → หนีบอีกครั้ง → ตัดที่จุดชน → { x, z, id (ตัวที่ดูดไว้ | null), stopped } */
export function resolveAim(S, animals, hero, raw, range) {
  let p = clampTo(hero, raw, range);
  const a = snapTarget(animals, p);
  if (a) p = clampTo(hero, leadPoint(a), range);
  return { ...trace(S, hero, p), id: a?.id ?? null };
}
/** จุดตกของเป้าอัตโนมัติ : ตัวสัตว์ + นำเป้า · ตัดที่จุดชน */
export const resolveAuto = (S, hero, a) => ({ ...trace(S, hero, leadPoint(a)), id: a.id });

/** ตัวที่หอกโดนเมื่อถึงพื้นที่ L : ใกล้สุดที่ยังไม่ถูกล่า ลอยต่ำ (≤ AIM.lowLift) และอยู่ในระยะโดนของชนิด (รวมตัวที่ซ่อนในพง) · reachOf(a) = ระยะโดน */
export function struckAt(animals, L, reachOf) {
  let best = null, bd = Infinity;
  for (const a of animals) {
    if (!a || a.state === STATE.taken || (a.lift ?? 0) > AIM.lowLift) continue;
    const d = dist(a, L) - reachOf(a);
    if (d <= 1e-9 && (d < bd - 1e-9 || (Math.abs(d - bd) <= 1e-9 && a.id < best.id))) { best = a; bd = d; }
  }
  return best;
}

/* ---------- ตัวที่ซ่อนอยู่ ---------- */
const SEEN = new WeakSet();   // สัตว์ (ตัวอ็อบเจ็กต์) ที่เคยเห็นก่อนมันเข้าพง · ไม่เก็บในเซฟ · วันใหม่สร้างสัตว์ใหม่ = ลืมเอง
/** ทุก tick : ตัวที่ยังไม่ซ่อนและอยู่ในสายตา = จดว่าเห็นแล้ว */
export function watch(animals, hero) {
  for (const a of animals) if (a && a.state !== STATE.hide && a.state !== STATE.taken && dist(a, hero) <= AIM.seeDist) SEEN.add(a);
}
/** เป็นเป้าอัตโนมัติได้ไหม : อยู่บนพื้นและไม่ลอย · ตัวที่ซ่อนในพงเลือกได้ถ้าเคยเห็นมันเข้าไป หรืออยู่ใกล้ ≤ hideReach */
export function targetable(a, hero) {
  if (groundedAnimal(a)) return true;
  return a.state === STATE.hide && !((a.lift ?? 0) > AIM.lowLift) && (SEEN.has(a) || dist(a, hero) <= AIM.hideReach + 1e-9);
}
