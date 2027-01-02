// huntingMelee.js — ตีระยะประชิด (แทงหอก ฟันขวาน ตวัดเคียว) : เลือกเป้า ปุ่มที่เสนอ ตัดสินโดนตอนถึงจังหวะ hit ของท่า · เลือกอาวุธ · ตรรกะล้วน ไม่สุ่ม ไม่รู้จัก DOM และ Three
// w = สถานะโลกจาก huntingWorld.js · อาวุธที่เลือกอยู่ที่ w.v.weapon (เซฟ) · ซากเกิดผ่าน w.spear.strike (คู่ drop↔หอกอยู่ที่ huntingSpear.js)
// ปุ่มเสนอ : { kind:'melee', melee:true, anim:null, weapon, id (เป้า | null = ฟันลม), air?, label } · hero ออกท่าเองใน huntingInput.js แล้วเรียก meleeHit ตอนถึง hit
import { PSTATE } from './configPredators.js';
import { THROW_ID } from './ch1/configThrow.js';
import { BARE, handsOf, heldId } from './ch1/huntRules.js';
import { MELEE, WEAPONS } from './configWeapons.js';
import { strikable } from './huntingBrain.js';
import { animalsOf } from './huntingWorld.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const byNear = (at) => (p, q) => dist(p, at) - dist(q, at) || (p.id < q.id ? -1 : 1);

/** อาวุธที่ถืออยู่ตามเครื่องมือที่มีจริง · มือเปล่าหรือถือมีด = null */
export const weaponOf = (w) => WEAPONS[heldId(w.g, w.v.weapon)] ?? null;
/** ทิศ (yaw แบบ +z = 0) จาก from ไป to */
export const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);

/** ตีได้ตอนนี้ : ไม่ได้ขี่ ไม่ได้ง้าง · มีซากค้างก็สู้ต่อได้ · แทงหอกต้องมีหอกอยู่กับตัว (หอกบนพื้นหรือบินอยู่ = ใช้ขวาน/เคียวได้) */
export const handsFree = (w) => !w.g.ride && !w.spear.drawing() && !w.stone.drawing() && !w.stone.flying() && (w.v.spear.state === 'ready' || weaponOf(w)?.id !== 'spear');

/** ตัวที่ตีได้ในระยะ range (เผื่อ slack) : อยู่บนพื้น (หมอบซ่อนก็ตีได้) · เรียงใกล้ก่อน */
export function inReach(animals, at, range, slack = 0) {
  return animals.filter((a) => strikable(a) && dist(a, at) <= range + slack + 1e-9).sort(byNear(at));
}
/** ตัวที่โดนตอนถึงจังหวะ : ในระยะ (+เผื่อ) และอยู่ในมุมหน้า yaw ของอาวุธ */
export function inArc(animals, at, yaw, wp, slack = MELEE.slack) {
  const half = (wp.arc / 2) * Math.PI / 180;
  return inReach(animals, at, wp.range, slack).filter((a) => Math.abs(wrap(yawTo(at, a) - yaw)) <= half + 1e-9);
}
/** เป้าที่ปุ่มจะเล็ง : ตัวที่แตะเลือกไว้ถ้าอยู่ในระยะ ไม่มี = ตัวใกล้สุด */
export function pickNear(w, wp) {
  const rush = (a) => a.state === PSTATE.charge && dist(a, w.hero) <= wp.range + (wp.lead ?? 0);   // กำลังพุ่งเข้ามา : เริ่มแทงก่อนถึงระยะ
  const list = inReach(animalsOf(w), w.hero, wp.range, wp.lead ?? 0).filter((a) => rush(a) || dist(a, w.hero) <= wp.range + 1e-9);
  return list.find((a) => a.id === w.chosen) ?? list[0] ?? null;
}

const offerOf = (wp, id) => ({ kind: 'melee', melee: true, anim: null, weapon: wp.id, id, label: wp.act });
/** ปุ่มตีเมื่อมีเป้าในระยะ (หอกตีได้เมื่อใกล้ ≤ 1.5) · null = ไม่เสนอ */
export function meleeOffer(w) {
  const wp = weaponOf(w);
  if (!wp || !handsFree(w)) return null;
  const a = pickNear(w, wp);
  return a ? offerOf(wp, a.id) : null;
}
/** มือที่ใช้พุ่ง/ปาอยู่ : หินเมื่อกำลังง้างหรือบิน หรือถือหินอยู่ · นอกนั้น = หอก */
export const throwerOf = (w) => (w.stone.drawing() || w.stone.flying() || (!w.spear.drawing() && w.v.spear.state !== 'flight' && weaponOf(w)?.id === THROW_ID) ? w.stone : w.spear);
/** ฟันลม : ขวานกับเคียวเท่านั้น (ให้เห็นท่า) · หอกต้องมีเป้า */
export function airOffer(w) {
  const wp = weaponOf(w);
  return wp && handsFree(w) && !wp.thrown ? { ...offerOf(wp, null), air: true } : null;
}

/**
 * ถึงจังหวะ hit : ตัวที่ใกล้สุดในมุมโดน = ล้ม (ครั้งละหนึ่งตัวแม้เคียวกวาดกว้าง) · ไม่มี = พลาด · targetId = เป้าตอนกด (null = ฟันลม)
 * โดนแต่สัตว์ยังไม่ล้ม (ภัยมี hp) = ชะงัก ไม่มีซาก → [{ type:'melee', weapon, hit, killed, x, z }, wound?, scatter?, { type:'things' }?]
 */
export function meleeHit(w, at, yaw, targetId = null) {
  const wp = weaponOf(w);
  if (!wp) return [];
  const hero = { x: at.x, z: at.z }, a = handsFree(w) ? inArc(animalsOf(w), hero, yaw, wp)[0] : null;
  if (targetId != null || a) w.v.firstThrow = true;
  if (!a) return [{ type: 'melee', weapon: wp.id, hit: false, killed: false, x: hero.x + Math.sin(yaw) * wp.range, z: hero.z + Math.cos(yaw) * wp.range }];
  const spot = { x: a.x, z: a.z };
  const res = w.spear.strike(a, wp);
  return [{ type: 'melee', weapon: wp.id, hit: true, killed: res.killed, x: spot.x, z: spot.z }, ...res.ev, ...(res.killed ? [{ type: 'things' }] : [])];
}

/** เลือกอาวุธ · false = ตอนนี้เปลี่ยนไม่ได้ (กำลังง้างหรือหอกกำลังบิน) ไม่รู้จัก หรือไม่มีชิ้นนั้น */
export function setWeapon(w, id) {
  if (id !== BARE && !handsOf(w.g).includes(id)) return false;
  if (heldId(w.g, w.v.weapon) === id) return true;
  if (w.spear.drawing() || w.v.spear.state === 'flight' || w.stone.drawing() || w.stone.flying()) return false;
  w.v.weapon = id;
  return true;
}
