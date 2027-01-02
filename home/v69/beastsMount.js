// beastsMount.js — ขึ้น/ลงม้าเป็นขั้นตอน : เดินไปยืนข้างซ้ายม้า → เล่นท่า mount → เริ่มขี่ · ลงม้าซ้ายก่อน ติดสิ่งกีดขวางลงขวา
// ระหว่างนั้นตัวเราถูกล็อก (hero.locked) และกดซ้ำไม่ซ้อน · ไม่มีคลิป mount/dismount (hero_act2/3.json) = เลื่อนโค้งสั้น ๆ + ท่านั่งในโค้ด (ภาพอยู่ beastsView.js)
// ตรรกะล้วน ไม่รู้จัก three · hero = { at, yaw, locked, autoMove, turn, act?, actInfo?, prepareAct? }
import { RULE } from './config.js';
import { BEAST } from './configAnimals.js';
import { say } from './bag.js';
import { dismountPoint, mountStart } from './beasts.js';

const M = BEAST.mount, S = BEAST.say, TAU = Math.PI * 2;
const wrap = (a) => a - TAU * Math.round(a / TAU);
const smooth = (t) => t * t * (3 - 2 * t);
/** จุดในกรอบม้า [x ซ้าย, z หน้า, yaw] → โลก */
const toWorld = (h, [lx, lz, ly]) => ({ x: h.x + Math.cos(h.yaw) * lx + Math.sin(h.yaw) * lz, z: h.z - Math.sin(h.yaw) * lx + Math.cos(h.yaw) * lz, yaw: h.yaw + ly });

export function createMounter({ g, hero, collide }) {
  let job = null;
  const horse = () => g.beasts.horse;
  /** คลิปขึ้น/ลงม้า (ถ้ามี) : จุดยืนของมันในโลก (กรอบม้า) และระยะข้างจากกลางตัวม้า */
  const clipStart = (kind) => { const i = hero.actInfo?.(kind); return i ? { has: true, at: i.start ? toWorld(horse(), i.start) : null, d: i.start ? Math.abs(i.start[0]) : BEAST.ride.dismountSide } : { has: false, at: null, d: 0 }; };

  function finish(kind) {
    const h = horse(), events = [{ type: kind }];
    if (kind === 'mount') { g.ride = 'horse'; hero.at.x = h.x; hero.at.z = h.z; hero.yaw = h.yaw; events.push(say(S.mounted)); }
    else { hero.at.x = job.to.x; hero.at.z = job.to.z; hero.yaw = h.yaw; events.push(say(S.dismounted)); }
    hero.locked = false; job = null;
    return events;
  }
  /** ถึงจุดเริ่มแล้ว : เล่นคลิป (ถ้ามี) หรือเริ่มเลื่อนโค้ง */
  function climb() {
    job.phase = 'climb'; job.t = 0;
    const c = clipStart(job.kind);
    job.clip = c.has && job.useClip && hero.act(job.kind, { done: () => { if (job) job.done = true; } });
    if (job.kind !== 'dismount') return;
    const p = job.clip && c.at ? c.at : job.to;                 // ลงม้า : ตัวเรายืนที่พื้นข้างม้า (ท่า/ภาพเลื่อนพาจากอานลงมา)
    g.ride = null; hero.at.x = p.x; hero.at.z = p.z; hero.yaw = p.yaw ?? horse().yaw;
  }
  /** เดินเข้าหาจุดยืน แล้วหันหน้า · เกินเวลา = วาร์ปเข้าจุด (ไม่ให้ค้างเพราะสิ่งกีดขวาง) */
  function approach(dt) {
    const to = job.to, dx = to.x - hero.at.x, dz = to.z - hero.at.z, d = Math.hypot(dx, dz);
    job.t += dt;
    if (d > 0.05 && job.t < M.timeout) {
      const v = M.walk * dt, k = Math.min(1, d / v);
      return hero.autoMove({ x: dx / d * k, z: dz / d * k }, dt, M.walk / RULE.walk);
    }
    if (d > 0.05) { hero.at.x = to.x; hero.at.z = to.z; }
    hero.autoMove({ x: 0, z: 0 }, dt, 1); hero.turn(to.yaw, dt);
    const faced = Math.abs(wrap(to.yaw - hero.yaw)) < M.faceTol || job.t > M.timeout + 0.6;
    if (faced && hero.actPending?.() && job.t < M.timeout + M.loadWait) return;   // รอคลิปขึ้นม้าโหลดเสร็จก่อน (ไม่นานเกินกำหนด)
    if (faced) { hero.yaw = to.yaw; climb(); }
  }
  /** เริ่มขึ้น/ลงม้า · คืน false = กำลังทำอยู่แล้ว (กดซ้ำไม่ซ้อน) */
  function start(kind) {
    if (job) return false;
    hero.prepareAct?.(); hero.locked = true;
    const h = horse();
    if (kind === 'mount') {
      const c = clipStart('mount'), base = mountStart(h);
      job = { kind, phase: 'walk', t: 0, useClip: c.has, to: c.at ?? base, ground: c.at ?? base, clip: false, done: false };
    } else {
      const c = clipStart('dismount'), left = c.has && c.at ? dismountPoint(h, collide, c.d) : null, useClip = !!left && left.side > 0 && left.clear;   // คลิปมีแต่ฝั่งซ้าย
      const p = useClip ? c.at : dismountPoint(h, collide);
      job = { kind, phase: 'climb', t: 0, useClip, to: p, ground: p, clip: false, done: false }; climb();
    }
    return true;
  }
  /** ทุกเฟรม (หลัง hero.update) · คืนเหตุการณ์เมื่อจบ ([] = ยังไม่จบ) */
  function step(dt) {
    if (!job) return [];
    if (job.phase === 'walk') { approach(dt); return []; }
    job.t += dt;
    return job.clip ? (job.done ? finish(job.kind) : []) : job.t >= M.fallback ? finish(job.kind) : [];
  }
  /** ภาพเลื่อนโค้งตอนไม่มีคลิป : k 0 = ยืนที่พื้น → 1 = นั่งบนอาน (ลงม้าไล่ถอยหลัง) · null = ไม่ต้องเลื่อน */
  function arc() {
    if (!job || job.phase !== 'climb' || job.clip) return null;
    const t = Math.min(1, job.t / M.fallback), k = smooth(job.kind === 'mount' ? t : 1 - t);
    return { ground: job.ground, yaw: job.kind === 'mount' ? job.to.yaw : horse().yaw, k };
  }
  /** เลิกกลางคัน (ตายระหว่างเดินเข้าหาม้า) */
  const cancel = () => { job = null; };
  return { start, step, arc, cancel, busy: () => !!job };
}
