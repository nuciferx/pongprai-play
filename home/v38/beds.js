// beds.js — กติกาแปลงปลูก : ผัง 4 แปลง × 6 จุดปลูก · ถางและพรวนทั้งแปลง · ภาพของแปลง · เซฟเก่า · ไม่รู้จักภาพและ DOM
import { BED, CROP, PLACE } from './config.js';
import { SOIL, add } from './bag.js';

export const SLOTS = BED.site.length;
const FIBER_PER_PLOT = 3;
const freshSlot = () => ({ s: SOIL.wild, crop: null, stage: 0, wet: false });

/** ผังแปลง → { plots: [{ x, z }], bed: [{ x, z, plot }] } · bed[i] = จุดปลูกที่ i (แปลง k = ช่อง k*6 … k*6+5) */
export function bedLayout() {
  const plots = [], bed = [];
  for (let k = 0; k < BED.cols * BED.rows; k++) {
    const x = PLACE.bed.x + ((k % BED.cols) - (BED.cols - 1) / 2) * (BED.w + BED.gap), z = PLACE.bed.z + (Math.floor(k / BED.cols) - (BED.rows - 1) / 2) * (BED.d + BED.gap);
    plots.push({ x, z });
    for (const [sx, , sz] of BED.site) bed.push({ x: x + sx, z: z + sz, plot: k });
  }
  return { plots, bed };
}
/** ช่องปลูกใหม่ทั้งหมดของผัง (หญ้ารกทั้งหมด) */
export const newBed = (P) => P.bed.map(freshSlot);
/** ลำดับช่องทั้งหมดของแปลง k */
export const slotsOf = (P, k) => P.bed.flatMap((b, i) => (b.plot === k ? [i] : []));

/** ภาพของแปลง k : wild | bare | tilled | wet (ช่องที่ปลูกถูกรดน้ำอย่างน้อยหนึ่งช่อง) */
export function plotLook(g, P, k) {
  const list = slotsOf(P, k).map((i) => g.bed[i]);
  if (list.some((b) => b.s === SOIL.planted && b.wet)) return 'wet';
  if (list.some((b) => b.s === SOIL.wild)) return 'wild';
  return list.some((b) => b.s === SOIL.bare) ? 'bare' : 'tilled';
}
/** เปลี่ยนสถานะทุกช่องในแปลง k ที่อยู่สถานะ from ให้เป็น to · คืนจำนวนช่องที่เปลี่ยน */
function advance(g, P, k, from, to) {
  let n = 0;
  for (const i of slotsOf(P, k)) if (g.bed[i].s === from) { g.bed[i].s = to; n++; }
  return n;
}
/** ถางหญ้าทั้งแปลง (wild → bare) · ได้หญ้าแห้ง 3 ต่อแปลงที่ถางได้ */
export function cutPlot(g, P, k) {
  const n = advance(g, P, k, SOIL.wild, SOIL.bare);
  if (n) add(g, 'fiber', FIBER_PER_PLOT);
  return n ? FIBER_PER_PLOT : 0;
}
/** พรวนดินทั้งแปลง (bare → tilled) */
export const tillPlot = (g, P, k) => advance(g, P, k, SOIL.bare, SOIL.tilled);

/** เซฟเก่าที่ผังแปลงไม่ตรง → แปลงใหม่ทั้งหมดเป็นหญ้ารก คืนเมล็ดของช่องที่เคยปลูกเข้ากระเป๋า · ไม่แตะความคืบหน้าอื่น */
export function refitBed(g, P) {
  if (Array.isArray(g.bed) && g.bed.length === P.bed.length) return false;
  for (const b of g.bed ?? []) if (b?.s === SOIL.planted && CROP[b.crop]) add(g, CROP[b.crop].seed, 1);
  g.bed = newBed(P);
  return true;
}
