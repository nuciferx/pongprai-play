// animalWander.js — ตรรกะเดินเล่นของสัตว์ในกรอบ (ตรรกะล้วน ไม่รู้จัก three) · seed เดิม = เส้นทางเดิม
// ท่าที่คืน : 'idle' | 'graze' | 'walk' · yaw 0 = หัน +z (ทิศเดินไปข้างหน้า = (sin yaw, cos yaw))
import { ANIMALS } from './configAnimals.js';

/** ตัวสุ่มที่ทวนซ้ำได้ (mulberry32) → () => [0,1) */
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const TAU = Math.PI * 2;
const wrap = (a) => a - TAU * Math.round(a / TAU);
const between = (r, [lo, hi]) => lo + (hi - lo) * r();
const shrink = (f, m) => ({ x0: Math.min(f.x0 + m, (f.x0 + f.x1) / 2), x1: Math.max(f.x1 - m, (f.x0 + f.x1) / 2), z0: Math.min(f.z0 + m, (f.z0 + f.z1) / 2), z1: Math.max(f.z1 - m, (f.z0 + f.z1) / 2) });
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * สัตว์ตัวเดียว · o = { seed, x, z, yaw, act, frame?, path?, speed, turn }
 *   frame = กรอบสี่เหลี่ยม { x0, x1, z0, z1 } (รั้ว) : หดเข้า margin แล้วไม่ออกนอกแน่นอน · ไม่มี frame และไม่มี path = ยืนที่เดิมตามท่า act
 *   path = [{x,z}…] เดินวนไม่หยุด
 * → { state: { x, z, yaw, act }, step(dt) }
 */
export function createWander(o, cfg = ANIMALS.wander) {
  const r = rng(o.seed ?? 1), box = o.frame ? shrink(o.frame, cfg.margin) : null;
  const s = { x: o.x, z: o.z, yaw: o.yaw ?? 0, act: o.act ?? 'idle' };
  if (box) { s.x = clamp(s.x, box.x0, box.x1); s.z = clamp(s.z, box.z0, box.z1); }
  let left = box ? between(r, cfg.idle) : Infinity, goal = null, leg = 0, pathAt = 0;
  if (o.path?.length) { s.act = 'walk'; goal = o.path[0]; }

  const pick = () => {
    const a = r() * TAU, d = cfg.hop * (0.4 + 0.6 * r());
    return { x: clamp(s.x + Math.sin(a) * d, box.x0, box.x1), z: clamp(s.z + Math.cos(a) * d, box.z0, box.z1) };
  };
  function rest() {
    goal = null; s.act = r() < cfg.grazeChance ? 'graze' : 'idle'; left = between(r, cfg[s.act]);
  }
  function choose() {
    if (r() >= cfg.walkChance) return rest();
    goal = pick(); s.act = 'walk'; leg = (Math.hypot(goal.x - s.x, goal.z - s.z) / o.speed) * 3 + 2;
  }
  function walk(dt) {
    const dx = goal.x - s.x, dz = goal.z - s.z, dist = Math.hypot(dx, dz);
    if (dist < cfg.arrive || (box && (leg -= dt) < 0)) return o.path ? next() : rest();
    const err = wrap(Math.atan2(dx, dz) - s.yaw), turn = o.turn * dt;
    s.yaw = wrap(s.yaw + clamp(err, -turn, turn));
    if (Math.abs(err) > cfg.aim) return;                       // เลี้ยวให้ตรงก่อนค่อยก้าว
    const go = Math.min(o.speed * dt, dist);
    s.x += Math.sin(s.yaw) * go; s.z += Math.cos(s.yaw) * go;
    if (box) { s.x = clamp(s.x, box.x0, box.x1); s.z = clamp(s.z, box.z0, box.z1); }
  }
  function next() { pathAt = (pathAt + 1) % o.path.length; goal = o.path[pathAt]; }
  function step(dt) {
    if (goal) return walk(dt);
    if (!box || (left -= dt) > 0) return;
    choose();
  }
  return { state: s, step };
}
