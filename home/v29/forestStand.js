// forestStand.js — ผังต้นไม้จริงของป่า : เลือกชนิด ขนาด ที่ปลูก และรัศมีชนตามลำต้น · ไม่รู้จักภาพ ไม่รู้จัก three
import { SPOT, STAND, WOODS } from './config.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const lerp = ([a, b], k) => a + (b - a) * k;

/** ต้นไม้ 1 ต้น → ข้อมูลที่ภาพและกติกาตัดไม้ใช้ร่วมกัน
 *  { x, z, r (รัศมีชนตามลำต้น ม.), kind: pine|broad|old, size: s|m|l, dia (ซม. ที่ระดับอก ประมาณจากโมเดล), index, species, h, w, scale, yaw } */
export function treeOf(spec, p, rng, index) {
  const k = lerp(STAND.scale, rng()), dia = Math.round(spec.dia * k);
  return { x: p.x, z: p.z, r: dia / 200 + 0.06, kind: spec.group === 'pine' ? 'pine' : 'broad', size: spec.size, dia, index, species: spec.id, h: spec.h * k, w: spec.w * k, scale: k, yaw: rng() * Math.PI * 2 };
}

/** ไทรย้อยกลางดงเห็ด */
function elder(index) {
  const o = STAND.old;
  return { x: SPOT.grove.x, z: SPOT.grove.z, r: o.r, kind: 'old', size: 'l', dia: o.dia, index, species: 'banyan', h: o.h, w: o.w, scale: 1, yaw: 0.6 };
}

/** ที่ลงลำต้นได้ : ไม่ทับทาง ลำธาร สถานี ทางเข้า ลานผักป่า ดงเห็ด ต้นล้ม และขอบแผนที่ · world = { trailOf, streamOf, inStation, dry } */
function fits(p, r, w, world) {
  const P = STAND.pad, lim = WOODS.half - P.edge;
  return Math.abs(p.x) < lim && Math.abs(p.z) < lim && p.x < WOODS.east - 0.4
    && world.trailOf(p) > r + P.trail && world.streamOf(p) > r + P.stream && !world.inStation(p, P.station + r) && world.dry(p)
    && dist(p, SPOT.enter) > P.enter + 0.3 * w && dist(p, SPOT.meadow) > SPOT.meadow.r + P.meadow * w
    && dist(p, SPOT.grove) > SPOT.grove.r + P.grove * w && dist(p, SPOT.deep) > P.deep + 0.3 * w;
}
/** ห่างพอจากต้นที่ลงไปแล้ว : ลำต้นไม่ชนกัน และพุ่มซ้อนกันได้เท่าที่ STAND.gap บอก (สนซ้อนน้อย ไม้ใบกว้างซ้อนได้) */
function spaced(p, t, placed) {
  const gap = (g) => STAND.gap[g === 'pine' ? 'pine' : 'broad'];
  return placed.every((q) => dist(p, q) > Math.max(q.r + t.r + STAND.pad.trunk, (gap(t.kind) + gap(q.kind)) / 2 * (t.w + q.w) / 2));
}
/** เขตสน : ใต้เส้น southZ หรือที่ที่เสียงสุ่มบอก · ไม้ใบกว้างอยู่นอกเขตนี้ */
const pineZone = (p, soft) => p.z < STAND.southZ || soft(p.x * 0.09, p.z * 0.09, 31) > 0.66;

/** ปลูกป่า : วางต้นใหญ่ก่อน แล้วเติมต้นเล็กตามช่องว่าง · → trees[] (ไทรย้อยเป็น index 0) */
export function plantStand(rng, soft, world) {
  const trees = [elder(0)], order = [...STAND.species].sort((a, b) => b.w - a.w), box = WOODS.half - STAND.pad.edge;
  for (const spec of order) {
    for (let n = 0; n < spec.max; n++) {
      for (let tries = 0; tries < 500; tries++) {
        const p = { x: (rng() * 2 - 1) * box, z: (rng() * 2 - 1) * box }, t = treeOf(spec, p, rng, trees.length);
        const native = (spec.group === 'pine') === pineZone(p, soft);
        if ((!native && rng() > STAND.cross) || !fits(p, t.r, t.w, world) || !spaced(p, t, trees)) continue;
        trees.push(t); break;
      }
    }
  }
  return trees;
}
