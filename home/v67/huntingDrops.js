// huntingDrops.js — ซากและหอกบนพื้นหลายชิ้น : v.drops[] สูงสุด DROPS_MAX (เกิน = เก่าสุดหาย) · ตรรกะล้วน ไม่รู้จักภาพ
// แต่ละชิ้น { id, day, x, z, animalId, kind, yaw, items, spear } · spear !== false = หอกปักอยู่กับชิ้นนี้ (หอกบนพื้นมีชิ้นเดียว) · animalId null = หอกอย่างเดียว (พุ่งพลาด/พุ่งโดนไม่ล้ม)
import { DROPS_MAX } from './configPredators.js';
import { FLEE } from './configHuntPlay.js';
import { blockedAt } from './huntingEscape.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const dropKind = (d) => (d.animalId ? 'carcass' : 'spear');
export const dropById = (v, id) => v.drops.find((d) => d.id === id) ?? null;
/** ชิ้นที่ใกล้ p ที่สุด (เสมอใช้ id) · ไม่มี = null */
export function nearestDrop(drops, p) {
  let best = null, bd = Infinity;
  for (const d of drops) { const k = dist(d, p); if (k < bd - 1e-9 || (Math.abs(k - bd) <= 1e-9 && d.id < best.id)) { best = d; bd = k; } }
  return best;
}
/** วางชิ้นใหม่ · คืนรายการชิ้นที่หลุดเพราะเกินขีดจำกัด (ผู้เรียกคืนหอกถ้าชิ้นนั้นถือหอกอยู่) · ซากที่สัตว์ล้ม (by) หลุดก่อนของผู้เล่น */
export function pushDrop(v, d) {
  v.drops.push(d);
  const out = [];
  while (v.drops.length > DROPS_MAX) {
    const i = v.drops.findIndex((x) => x !== d && x.by);
    out.push(...v.drops.splice(i >= 0 ? i : 0, 1));
  }
  return out;
}
/** ซากที่ภาพวาด (เฉพาะชิ้นที่มีสัตว์) · fresh = ล้มในรอบเล่นนี้ */
export const carcassesOf = (v, fresh) => v.drops.filter((d) => d.animalId).map((d) => ({ id: d.id, kind: d.kind, x: d.x, z: d.z, yaw: d.yaw ?? 0, fresh: fresh.has(d.id), ...(d.by ? { by: d.by } : {}) }));
/** จุดที่หอกตกข้างตัวสัตว์ที่ไม่ล้ม : เยื้องฉากกับแนวคน→ตัว ห่าง 0.6 · ไม่ได้ = ที่ตัวสัตว์ */
export function besideOf(S, a, hero) {
  const base = Math.atan2(a.x - hero.x, a.z - hero.z) + Math.PI / 2;
  for (const turn of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) {
    const p = { x: a.x + Math.sin(base + turn) * 0.6, z: a.z + Math.cos(base + turn) * 0.6 };
    if (!blockedAt(S, 0, p, FLEE.edge)) return p;
  }
  return { x: a.x, z: a.z };
}
