// flood.js — กติกาน้ำ : ตารางระลอก (เป้าระดับ หน้าน้ำ คำเตือนล่วงหน้า) ความขุ่น และผลต่อตัวละคร · ไม่รู้จักภาพและ DOM
import { EP, FLOOD, WADE } from './config.js';

/**
 * คุมต้นน้ำกับสันฝายตามเวลาหลังแผ่นดินไหว → { t, stage, mud, start(), end(), update(dt) → events[] }
 * events : { type: 'roar' | 'leaves' | 'surge', stage }
 */
export function createFlood(water) {
  const probe = water.cellsWhere((x, z, b) => b < EP.waterY && Math.abs(z - EP.bridge.z) < 3);
  const f = { t: null, stage: -1, mud: 0, warned: new Set(), plan: FLOOD.stages };
  const level = () => EP.waterY + (f.stage < 0 ? 0 : f.plan[f.stage].rise);
  f.start = () => { f.t = 0; };
  /** ฉากจบ : ปล่อยน้ำขึ้นอีกขั้นให้เห็นสถานีจม */
  f.end = () => { f.plan = [...FLOOD.stages, { ...FLOOD.end, at: f.t + FLOOD.leaves + 0.5 }]; };
  f.update = (dt) => {
    const out = [];
    if (f.t !== null) {
      f.t += dt;
      f.plan.forEach((s, i) => {
        warn(f, `roar${i}`, s.at - FLOOD.roar, { type: 'roar', stage: i }, out);
        warn(f, `leaves${i}`, s.at - FLOOD.leaves, { type: 'leaves', stage: i }, out);
        if (f.t >= s.at && f.stage < i) { f.stage = i; out.push({ type: 'surge', stage: i }); }
      });
    }
    const s = f.plan[f.stage], surging = s && f.t - s.at < FLOOD.surgeFor, err = level() - water.mean(probe), cap = s === f.plan.at(-1) && f.plan.length > FLOOD.stages.length ? FLOOD.qmax * 2 : FLOOD.qmax;
    water.inQ = FLOOD.base + Math.min(cap, Math.max(0, FLOOD.kp * err)) + (surging ? s.surge : 0);
    water.sill = level(); water.drain = FLOOD.drain;
    f.mud = surging ? f.mud + (1 - f.mud) * Math.min(1, dt * 1.2) : f.mud * (1 - dt * 0.012);   // ขุ่นเร็ว ใสช้า
    return out;
  };
  f.save = () => ({ t: f.t, stage: f.stage, mud: f.mud, warned: [...f.warned], plan: f.plan });
  f.load = (s) => { Object.assign(f, s, { warned: new Set(s.warned) }); };
  return f;
}
function warn(f, key, at, event, out) {
  if (f.t >= at && !f.warned.has(key)) { f.warned.add(key); out.push(event); }
}

/**
 * น้ำตรงที่ยืน → { d, vx, vz, state, slow, px, pz }
 * state : dry | knee | waist | stagger | swept · slow = คูณความเร็วเดิน · px,pz = แรงดันจากน้ำ (ม./วิ)
 */
export function wade(water, foot, x, z) {
  const d = Math.max(0, water.surface(x, z) - foot(x, z)), [vx, vz] = water.vel(x, z), dv = d * Math.hypot(vx, vz);
  const state = d < WADE.knee ? 'dry' : dv >= WADE.swept || d > WADE.swim ? 'swept' : dv >= WADE.stagger ? 'stagger' : d < WADE.waist ? 'knee' : 'waist';
  const slow = state === 'dry' ? 1 : state === 'swept' ? WADE.slow[3] : d < WADE.waist ? WADE.slow[1] : WADE.slow[2];
  const k = WADE.push[state] ?? 0, [bx, bz] = state === 'swept' ? bank(water, x, z) : [0, 0];
  return { d, vx, vz, state, slow, px: vx * k + bx, pz: vz * k + bz };
}
/** ถูกพัดแล้วค่อย ๆ ไปติดตลิ่ง : ไหลไปทางที่ตื้นกว่า */
function bank(water, x, z) {
  const gx = water.depth(x + 1, z) - water.depth(x - 1, z), gz = water.depth(x, z + 1) - water.depth(x, z - 1), l = Math.hypot(gx, gz);
  return l < 0.02 ? [0, 0] : [(-gx / l) * WADE.bank, (-gz / l) * WADE.bank];
}
