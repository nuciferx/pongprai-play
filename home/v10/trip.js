// trip.js — เซฟและการเดินข้ามแผนที่ (ที่ดิน ↔ ป่า) · แต่ละแผนที่เปิดใหม่ทั้งหน้า ใช้เซฟก้อนเดียวกัน
import { RULE } from './config.js';
import { pack } from './rules.js';

/** สีเศษที่กระเด็นตามชนิดเหตุการณ์ */
export const BITS = Object.freeze({ cut: '#8FB04A', rock: '#A09A8E', log: '#A87743', soil: '#7A5334', gate: '#A87743', water: '#7FC9E0', house: '#C9A46B', fixed: '#7FC9E0', mushroom: '#C98B4E', herb: '#8CC64B', stick: '#A87743', scrap: '#8A6A55', station: '#8A6A55', door: '#A87743' });

export function writeSave(g, hero, camYaw) {
  try { localStorage.setItem(RULE.save, pack(g, { x: hero.at.x, z: hero.at.z, yaw: hero.yaw }, camYaw)); } catch { /* เครื่องปิดที่เก็บ : เล่นต่อได้ แค่ไม่จำ */ }
}
/** g.where ถูกตั้งเป็นแผนที่ปลายทางแล้ว · at = จุดยืนบนแผนที่ใหม่ */
export async function travel(hud, g, at, caption) {
  try { localStorage.setItem(RULE.save, pack(g, at, 0)); } catch { /* ไม่มีที่เก็บ : ข้ามแผนที่ไม่ได้ */ }
  await hud.leave(caption);
  location.reload();
}
