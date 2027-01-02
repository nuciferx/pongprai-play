// reachRules.js — ของบนพื้นที่เอื้อมถึง : กองไหนอยู่ใกล้มือ นับรวมกับในเป้ หยิบไปใช้ และวางเพิ่ม · ตรรกะล้วน
// กอง = ช่องใน g.drops (ดู lootRules.js) · ใครยืนอยู่ตรงไหนบอกผ่าน standAt ไม่เก็บในเซฟ · ไม่ได้บอก = นับเฉพาะในเป้
import { add, has } from '../bag.js';
import { VITAL } from '../config.js';
import { PILE } from '../play/configPack.js';

const stands = new WeakMap();
/** ที่ยืนของเกมนี้ : where() → { where, x, z } */
export const standAt = (g, where) => { stands.set(g, where); };
export const standOf = (g) => stands.get(g)?.() ?? null;

/** กองที่เอื้อมถึง ใกล้สุดก่อน */
export function nearPiles(g) {
  const at = standOf(g); if (!at) return [];
  const far = (d) => Math.hypot(d.x - at.x, d.z - at.z);
  return g.drops.filter((d) => d.where === at.where && far(d) < VITAL.pick).sort((a, b) => far(a) - far(b));
}
export const lyingNear = (g, id) => nearPiles(g).reduce((sum, d) => sum + (d.bag[id] ?? 0), 0);
/** มีใช้ได้ตอนนี้กี่ชิ้น : ในเป้ + บนพื้นใกล้มือ */
export const reachable = (g, id) => has(g, id) + lyingNear(g, id);
/** ของทั้งหมดที่ใช้ได้ตอนนี้ { รหัส: จำนวน } */
export function goodsOf(g) {
  const all = { ...g.bag };
  for (const d of nearPiles(g)) for (const [id, n] of Object.entries(d.bag)) all[id] = (all[id] ?? 0) + n;
  return all;
}
/** เอาของออกจากกอง : ชิ้นสุดท้ายออกไป = กองหาย */
export function lift(g, d, key, n) {
  d.bag[key] -= n; if (!(d.bag[key] > 0)) delete d.bag[key];
  if (!Object.keys(d.bag).length) g.drops = g.drops.filter((x) => x !== d);
}
/** ใช้ของ n ชิ้น : บนพื้นก่อน เหลือของในเป้ไว้เดินทาง */
export function spend(g, id, n) {
  let left = n;
  for (const d of nearPiles(g)) { const k = Math.min(left, d.bag[id] ?? 0); if (k > 0) { lift(g, d, id, k); left -= k; } }
  if (left > 0) add(g, id, -left);
}
/** วางของลงพื้นที่ spot = { where, x, z } : รวมกับกองใกล้ ๆ ที่ค้างอยู่ → กอง */
export function layDown(g, spot, bag, { name, near = PILE.join } = {}) {
  let d = g.drops.find((x) => x.keep && x.where === spot.where && Math.hypot(x.x - spot.x, x.z - spot.z) <= near);
  if (!d) { d = { where: spot.where, x: spot.x, z: spot.z, day: g.day, bag: {}, keep: true }; g.drops.push(d); }
  for (const [key, n] of Object.entries(bag)) if (n > 0) d.bag[key] = (d.bag[key] ?? 0) + n;
  if (name) d.name = name;
  return d;
}
