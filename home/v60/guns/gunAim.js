// gunAim.js — ระบบเล็งสี่แบบ แยกกันต่อชนิด : point ปืนสั้น · cone ลูกซอง · draw ธนู · steady หน้าไม้ · ตรรกะล้วน สุ่มผ่าน roll() ที่ผู้เรียกให้
// แต่ละแบบ = { begin(a), tick(a, c, dt), ready(a, c), shots(a, c, roll) → { rays: [{ yaw, power }] } | { fly: { yaw, away, arc } }, shape(a, c) → ข้อมูลให้ภาพวงเล็ง }
// a = หน่วยความจำของการเล็ง { still 0..1, heat, k (ง้าง), t (วินาทีที่เล็งมา), off (องศาที่ปากกระบอกเบี่ยงตอนนี้) } · c = { spec, yaw, away (ระยะถึงจุดที่ชี้), moving }
import { BOW, CROSSBOW, PISTOL, SHOTGUN } from './configGuns.js';

const RAD = Math.PI / 180, mix = (a, b, k) => a + (b - a) * k, clamp = (v) => Math.max(0, Math.min(1, v));
/** นิ่งขึ้นเมื่อยืน · เดินอยู่ = นิ่งได้ไม่เกิน walk */
const calm = (a, c, dt) => { const top = c.moving ? c.spec.walk : 1, step = dt / c.spec.settle; a.still = a.still > top ? Math.max(top, a.still - step * 3) : Math.min(top, a.still + step); };
/** ส่ายช้า ๆ เป็นเลขแปด ไม่ซ้ำจังหวะ */
const wander = (t) => Math.sin(t * 1.9) * 0.62 + Math.sin(t * 3.7 + 1.3) * 0.38;
const quiver = (t) => Math.sin(t * 31) * 0.6 + Math.sin(t * 47 + 0.7) * 0.4;

/** ปืนสั้น : วงกระจายหดเมื่อยืนนิ่ง ถีบขึ้นทุกนัด ยิงรัวได้ */
const point = {
  begin(a) { a.still = 0; },
  tick(a, c, dt) { calm(a, c, dt); a.heat = Math.max(0, a.heat - c.spec.cool * dt); },
  spread: (a, c) => mix(c.spec.wide, c.spec.tight, a.still * (2 - a.still)) + a.heat,
  shots(a, c, roll) {
    const off = (roll() + roll() - 1) * point.spread(a, c) * RAD;
    a.heat = Math.min(c.spec.hot, a.heat + c.spec.kick);
    return { rays: [{ yaw: c.yaw + off, power: c.spec.power }] };
  },
  shape: (a, c) => ({ style: 'point', yaw: c.yaw, away: Math.min(c.away, c.spec.range), spread: point.spread(a, c) * RAD }),
};
/** ลูกซอง : พัดเม็ดกระสุนกว้างเท่าเดิมเสมอ อยู่ที่เข้าใกล้แค่ไหน */
const cone = {
  begin() {},
  tick() {},
  shots(a, c, roll) {
    const n = c.spec.pellets, half = c.spec.cone;
    return { rays: Array.from({ length: n }, (_, i) => ({ yaw: c.yaw + (((i + roll()) / n) * 2 - 1) * half * RAD, power: c.spec.power })) };
  },
  shape: (a, c) => ({ style: 'cone', yaw: c.yaw, away: c.spec.range, spread: c.spec.cone * RAD }),
};
/** ธนู : ง้างค้างให้ไกลขึ้น วิถีโค้ง ค้างนานเกินไปมือสั่น */
const draw = {
  begin(a) { a.k = 0; a.t = 0; a.off = 0; },
  tick(a, c, dt) {
    a.t += dt; a.k = clamp(a.k + dt / c.spec.draw);
    a.tired = clamp((a.t - c.spec.draw - c.spec.hold) / c.spec.shake);
    a.off = quiver(a.t) * a.tired * c.spec.tremble + (c.moving ? wander(a.t * 3) * 2 : 0);
  },
  ready: (a, c) => a.k >= c.spec.min,
  reach: (a, c) => mix(c.spec.near, c.spec.range, a.k * a.k * (3 - 2 * a.k)),
  shots(a, c) { const away = Math.min(c.away, draw.reach(a, c)); return { fly: { yaw: c.yaw + a.off * RAD, away, arc: away * c.spec.arc, speed: c.spec.speed * mix(0.55, 1, a.k) } }; },
  shape: (a, c) => ({ style: 'draw', yaw: c.yaw + a.off * RAD, away: Math.min(c.away, draw.reach(a, c)), arc: Math.min(c.away, draw.reach(a, c)) * c.spec.arc, k: a.k, tired: a.tired ?? 0 }),
};
/** หน้าไม้ : ลูกพุ่งตรงไกล จุดเล็งส่ายแล้วค่อยนิ่ง ยิงโดนตรงที่จุดอยู่พอดี */
const steady = {
  begin(a) { a.still = 0; a.t = 0; },
  tick(a, c, dt) { calm(a, c, dt); a.t += dt; a.off = wander(a.t) * mix(c.spec.wide, c.spec.tight, a.still * (2 - a.still)); },
  shots: (a, c) => ({ fly: { yaw: c.yaw + a.off * RAD, away: c.spec.range, arc: 0, speed: c.spec.speed, flat: true } }),
  shape: (a, c) => ({ style: 'steady', yaw: c.yaw + a.off * RAD, away: c.spec.range, still: a.still }),
};
export const AIMS = Object.freeze({ [PISTOL]: point, [SHOTGUN]: cone, [BOW]: draw, [CROSSBOW]: steady });
export const newAim = () => ({ still: 0, heat: 0, k: 0, t: 0, off: 0, tired: 0 });
