// rabbitMotion.js — กระต่ายหนึ่งตัวเดินระหว่างจุดคงที่ของรอยเท้า (a รอยเท้า · b ที่หลบ · c จุดกินหญ้า) · ตรรกะล้วน ไม่สุ่ม
// ตำแหน่งเป็นของชั่วคราว ไม่อยู่ในเซฟ : สร้างใหม่ได้จากสถานะบ่วงเสมอ
import { RABBIT, SNARE, SNARE_STATE } from './configHunting.js';

export const MODE = Object.freeze({ graze: 'graze', flee: 'flee', hide: 'hide', back: 'back', gone: 'gone' });
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** ขยับเข้าหา to ไม่เกิน step · true = ถึงแล้ว */
function go(r, to, step) {
  const dx = to.x - r.x, dz = to.z - r.z, d = Math.hypot(dx, dz), k = Math.min(step, d);
  if (d > 1e-6) { r.x += dx / d * k; r.z += dz / d * k; r.yaw = Math.atan2(dx, dz); r.run += k; r.moving = true; }
  return d <= step;
}
/** สถานะเริ่มจากบ่วงและตำแหน่งผู้เล่น (เปิดแผนที่ โหลดเซฟ หรือวันใหม่) */
export function createRabbit(route, snare, hero) {
  const r = { x: route.a.x, z: route.a.z, yaw: 0, run: 0, lift: 0, wait: RABBIT.graze, out: true, moving: false, mode: MODE.graze };
  settle(r, route, snare, hero);
  return r;
}
export function settle(r, route, snare, hero) {
  const hidden = snare.state === SNARE_STATE.armed || dist(hero, route.a) < SNARE.clear, at = hidden ? route.b : route.a;
  Object.assign(r, { x: at.x, z: at.z, mode: hidden ? MODE.hide : MODE.graze, wait: RABBIT.graze, out: true, run: 0, lift: 0 });
  if (snare.state === SNARE_STATE.armed) lured(r, route, snare, 0);
  if (snare.state === SNARE_STATE.caught || snare.state === SNARE_STATE.spent) r.mode = MODE.gone;
}
/** เดินเล่น a ↔ c · ผู้เล่นใกล้ตัว → วิ่งไป b ซ่อนจนผู้เล่นห่างรอยเท้า */
function roam(r, route, hero, dt) {
  const close = dist(r, hero) <= RABBIT.scare;
  if (close && (r.mode === MODE.graze || r.mode === MODE.back)) r.mode = MODE.flee;
  if (r.mode === MODE.flee) { if (go(r, route.b, RABBIT.flee * dt)) r.mode = MODE.hide; return; }
  if (r.mode === MODE.hide) { if (!close && dist(hero, route.a) >= SNARE.clear) r.mode = MODE.back; return; }
  if (r.mode === MODE.back) { if (go(r, route.a, RABBIT.home * dt)) Object.assign(r, { mode: MODE.graze, wait: RABBIT.graze, out: true }); return; }
  if (r.wait > 0) { r.wait -= dt; return; }
  if (go(r, r.out ? route.c : route.a, RABBIT.walk * dt)) { r.out = !r.out; r.wait = RABBIT.graze; }
}
/** มีบ่วงรออยู่ : หลบที่ b จนครบเวลารอ แล้ววิ่งกลับตามสัดส่วนเวลาของบ่วง */
function lured(r, route, snare, dt) {
  const k = (snare.elapsed - SNARE.wait) / SNARE.run;
  if (k > 0) {
    const to = { x: route.b.x + (route.a.x - route.b.x) * k, z: route.b.z + (route.a.z - route.b.z) * k };
    r.mode = MODE.back; go(r, to, Infinity);
  } else if (r.mode !== MODE.hide) { r.mode = MODE.flee; if (go(r, route.b, RABBIT.flee * dt)) r.mode = MODE.hide; }
}
/** ท่ากระโดด : ก้าวละ hop เท้าแตะพื้นทุกก้าว · หยุดแล้วตกถึงพื้นเอง */
function bounce(r, dt) {
  if (r.moving) r.lift = RABBIT.lift * Math.abs(Math.sin(Math.PI * r.run / RABBIT.hop));
  else { r.lift = Math.max(0, r.lift - RABBIT.land * dt); r.run = 0; }
}
/** ทุกเฟรม · snare = สถานะบ่วงของรอยเท้านี้ · hero = ตำแหน่งผู้เล่น */
export function stepRabbit(r, route, snare, hero, dt) {
  r.moving = false;
  if (snare.state === SNARE_STATE.idle) roam(r, route, hero, dt);
  else if (snare.state === SNARE_STATE.armed) lured(r, route, snare, dt);
  else r.mode = MODE.gone;
  bounce(r, dt);
}
export const visible = (r) => r.mode !== MODE.hide && r.mode !== MODE.gone;
