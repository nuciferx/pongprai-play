// torchRules.js — กติกาคบเพลิง : จุด ดับเก็บ และมอดตามเวลาสัมบูรณ์ · ตรรกะล้วน
// g.torch = { until: นาทีสัมบูรณ์ที่มอด } ตอนติดอยู่ · { left: นาทีที่เหลือ } ตอนดับเก็บไว้ · ไม่มีช่องนี้ = ไม่มีอันที่ใช้ค้าง (อันใหม่อยู่ใน g.bag.torch)
import { add, has, say } from '../bag.js';
import { EPS, clockOf } from './bodyRules.js';
import { TORCH, TORCH_RULE as R, TORCH_TEXT as T } from './configTorch.js';
import { fireAt } from './fireRules.js';

export const torchLit = (g) => g.torch?.until > clockOf(g) + EPS;
/** นาทีที่เหลือของอันที่ใช้อยู่ (ติดหรือดับเก็บไว้) · 0 = ไม่มี */
export const torchLeft = (g) => (torchLit(g) ? g.torch.until - clockOf(g) : g.torch?.left ?? 0);
export const hasTorch = (g) => torchLeft(g) > 0 || has(g, TORCH) > 0;

/** จุดคบ ณ จุด at : ใกล้กองไฟที่ติดอยู่ต่อไฟได้เลย ไม่งั้นใช้ไม้ขีดหนึ่งก้าน · อันที่ใช้ค้างก่อน แล้วจึงหยิบอันใหม่ */
export function lightTorch(g, map, at) {
  if (torchLit(g)) return [];
  if (!hasTorch(g)) return [say(T.none)];
  const fire = fireAt(g, map, at, R.near);
  if (!fire && !(g.lights >= 1)) return [say(T.noMatch)];
  if (!fire) g.lights -= 1;
  let left = g.torch?.left ?? 0;
  if (left <= 0) { add(g, TORCH, -1); left = R.minutes; }
  g.torch = { until: clockOf(g) + left };
  return [{ type: TORCH, sound: 'find' }, say(fire ? T.litFire(left) : T.lit(left, g.lights))];
}
/** ดับแล้วเก็บ : เวลาที่เหลือยังอยู่ */
export function stowTorch(g) {
  if (!torchLit(g)) return [];
  const left = torchLeft(g); g.torch = { left };
  return [say(T.stowed(left))];
}
/** ทุกเฟรม : มอดแล้วทิ้งด้าม บอกครั้งเดียว */
export function torchStep(g) {
  if (g.torch?.until === undefined || torchLit(g)) return [];
  delete g.torch;
  return [say(T.out)];
}
/** มือซ้ายให้หน้าตัวเรา : { id: TORCH | null, text, options: [{ id, name, icon, on }], note } */
export function leftHand(g) {
  const lit = torchLit(g), left = torchLeft(g), spare = has(g, TORCH);
  const about = [left > 0 ? T.left(left) : null, spare ? T.spare(spare) : null].filter(Boolean).join(' · ');
  const options = hasTorch(g) ? [{ id: null, name: T.free, icon: null, on: !lit }, { id: TORCH, name: about ? `${T.name} · ${about}` : T.name, icon: T.icon, on: lit }] : [];
  return { id: lit ? TORCH : null, text: lit ? T.name : null, options, note: hasTorch(g) ? T.note : T.none };
}
