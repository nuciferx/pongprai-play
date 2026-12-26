// beastsTrail.js — วัวเดินตามรอยเท้าตัวเรา และลากเกวียนด้วยสายผูก (เลี้ยวแบบรถพ่วง) · ตรรกะล้วน ทวนซ้ำได้ (ไม่สุ่ม)
import { BEAST } from './configAnimals.js';
import { syncRide } from './beasts.js';

const F = BEAST.follow, TAU = Math.PI * 2;
const wrap = (a) => a - TAU * Math.round(a / TAU);
const turnTo = (yaw, want, step) => yaw + Math.max(-step, Math.min(step, wrap(want - yaw)));

/** รอยเท้า = จุดสะสมระยะ · s = ระยะตามรอยที่วัวอยู่ */
export function createTrail() {
  let pts = [], s = 0;
  const seg = (a, b) => ({ x: b.x, z: b.z, c: a.c + Math.hypot(b.x - a.x, b.z - a.z) });
  const at = (len) => {
    let i = 1; while (i < pts.length - 1 && pts[i].c < len) i++;
    const a = pts[i - 1], b = pts[i], t = b.c > a.c ? Math.min(1, Math.max(0, (len - a.c) / (b.c - a.c))) : 1;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: Math.atan2(b.x - a.x, b.z - a.z) };
  };
  function reset(from, to) {
    const a = { x: from.x, z: from.z, c: 0 };
    pts = [a, seg(a, to)]; s = 0;
  }
  /** ทุกเฟรม : ox = { x, z, yaw } (แก้ค่าตรงนี้) · hero = { x, z } · คืนความเร็ววัว (หน่วย/วินาที) */
  function step(ox, hero, dt) {
    if (pts.length < 2) reset(ox, hero);
    const tip = pts.at(-1);
    if (Math.hypot(ox.x - hero.x, ox.z - hero.z) < F.gap * 0.9) reset(ox, hero);            // ตัวเรากลับมาใกล้วัว : ตัดรอยเหลือเส้นตรงสั้น
    else if (Math.hypot(hero.x - tip.x, hero.z - tip.z) >= F.pitch) pts.push(seg(tip, hero));
    const goal = pts.at(-1).c - F.gap, before = { x: ox.x, z: ox.z };
    if (goal > s) s = Math.min(goal, s + F.speed * dt);
    const p = at(s);
    if (Math.hypot(p.x - before.x, p.z - before.z) > 1e-4) ox.yaw = turnTo(ox.yaw, p.yaw, F.turn * dt);
    ox.x = p.x; ox.z = p.z;
    while (pts.length > 3 && pts[2].c < s) pts.shift();                                       // ทิ้งรอยที่วัวผ่านไปแล้ว
    return Math.hypot(ox.x - before.x, ox.z - before.z) / Math.max(dt, 1e-6);
  }
  return { reset, step };
}

/** เกวียนถูกสายผูกลากตามจุดแอกของวัว : ตึงเมื่อห่างเกิน beam → ดึงเข้าหาและหันหน้าเกวียนไปหาวัว · คืนระยะที่เกวียนเคลื่อนไปตามแกนหน้า (ล้อหมุนตามนี้) */
export function dragCart(cart, ox, dt) {
  const tx = ox.x + Math.sin(ox.yaw) * F.tow, tz = ox.z + Math.cos(ox.yaw) * F.tow;
  const dx = tx - cart.x, dz = tz - cart.z, d = Math.hypot(dx, dz);
  if (d <= F.beam) return 0;
  const move = Math.min(d - F.beam, F.cartSpeed * dt);
  cart.x += dx / d * move; cart.z += dz / d * move;
  cart.yaw = turnTo(cart.yaw, Math.atan2(dx, dz), F.cartTurn * dt);
  return move * Math.cos(wrap(Math.atan2(dx, dz) - cart.yaw));
}

/** ทุกเฟรมของตรรกะสัตว์ที่อยู่แผนที่ where · คืน { ox: ความเร็ว, cart: ระยะล้อหมุน } */
export function stepBeasts(g, where, hero, dt, trail) {
  const { ox } = g.beasts, out = { ox: 0, cart: 0 };
  syncRide(g, where, hero);
  if (g.ride !== 'ox' || ox.where !== where) return out;
  out.ox = trail.step(ox, hero.at, dt);
  out.cart = dragCart(ox.cart, ox, dt);
  return out;
}
