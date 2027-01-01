// bedWork.js — ตรรกะล้วนของงานขุดแปลง : จองที่ → ถาง 3 แถบ → ยกสัน 3 สัน → ปลูกได้ (ไม่แตะ DOM / three)
import { BED, GARDEN } from './config.js';

const D = GARDEN.dig, STEPS = D.strips * 2;   // prog 0..2 ถาง · 3..5 ยกสัน · 6 เสร็จ
const rnd = (n) => Math.round(n * 1e6) / 1e6;
const clamp = (prog) => Math.min(STEPS, Math.max(0, prog | 0));

/** จองที่ : แปลงใหม่ยังเป็นหญ้ารก (เห็นหมุดกับเชือก) */
export const reserve = ({ x, z, yaw = 0 }) => ({ x, z, yaw, prog: 0 });

/** จุดยืนของแถบ strip : นอกขอบแปลงด้านที่เดินเข้าถึง ตรงแถบ หันหน้าเข้าแปลง · แปลงหมุนไป yaw จุดยืนหมุนตาม */
function standAt(plot, strip) {
  const lx = (strip - (D.strips - 1) / 2) * D.pitch, lz = -(BED.d / 2 + D.standOff);
  const c = Math.cos(plot.yaw), s = Math.sin(plot.yaw);   // แกนท้องถิ่น x → (c,-s) · z → (s,c) เหมือน group.rotation.y
  return { x: rnd(plot.x + lx * c + lz * s), z: rnd(plot.z - lx * s + lz * c), yaw: plot.yaw };
}

/** งานถัดไปของแปลง · null = เสร็จแล้ว · step = ลำดับขั้น 0..5 */
export function nextJob(plot) {
  const step = clamp(plot.prog);
  if (step >= STEPS) return null;
  const clearing = step < D.strips, strip = step % D.strips, w = clearing ? D.clear : D.ridge;
  return { step, kind: clearing ? 'clear' : 'ridge', strip, anim: w.anim, ms: w.ms, stand: standAt(plot, strip) };
}

/** ทำงานหนึ่งขั้นให้เสร็จ (เพิ่ม plot.prog ทีละ 1) → { prog, gain } · ถางได้หญ้าแห้งตาม GARDEN.dig.clear.fiber */
export function doJob(plot) {
  const job = nextJob(plot);
  if (!job) return { prog: STEPS, gain: {} };
  plot.prog = job.step + 1;
  return { prog: plot.prog, gain: job.kind === 'clear' ? { fiber: D.clear.fiber } : {} };
}

/** ชิ้นที่ต้องแสดง : หญ้ารก 3 แถบ · สัน 3 สัน · หมุด+เชือก (หายเมื่อเสร็จ) */
export function looks(prog) {
  const p = clamp(prog), strips = Array.from({ length: D.strips }, (_, i) => i);
  return { turf: strips.map((i) => p <= i), ridge: strips.map((i) => p > D.strips + i), pegs: p < STEPS, done: p >= STEPS };
}

/** สภาพดินของแปลง (ตรงกับคีย์ SOIL ใน bag.js) : ถางไม่ครบ = wild · ถางครบ = bare · ยกสันครบ = tilled */
export const soilOf = (prog) => (clamp(prog) >= STEPS ? 'tilled' : clamp(prog) >= D.strips ? 'bare' : 'wild');
