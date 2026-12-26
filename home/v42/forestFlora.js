// forestFlora.js — พงผสม : ช่องนี้เป็นพืชอะไร สูงกี่เมตร (ตรรกะล้วน ไม่รู้จัก three)
// หย่อมแบบ Voronoi ขนาด FLORA.patch · ขอบหย่อมบิดด้วย noise · ริมลำธารเป็นกก · ข้างทางเป็นหญ้าเตี้ย
import { makeRng } from 'quad/grid.js';
import { soft } from 'quad/relief.js';
import { FLORA, WOODS } from './config.js';

/** เลือกจากตาราง [ค่า, น้ำหนัก] ด้วย u ∈ [0,1) */
const pick = (table, u) => (table.find(([, w]) => (u -= w) < 0) ?? table.at(-1))[0];

/** หย่อมของจุด (x,z) : จุดกลางที่ใกล้ที่สุดในตาราง 3×3 */
function patchAt(x, z, seed) {
  const P = FLORA.patch, i0 = Math.floor(x / P), j0 = Math.floor(z / P);
  let best, min = Infinity;
  for (let j = j0 - 1; j <= j0 + 1; j++) {
    for (let i = i0 - 1; i <= i0 + 1; i++) {
      const r = makeRng((j + 64) * 256 + i + 64 + seed * 65536);
      const d = Math.hypot(x - (i + r()) * P, z - (j + r()) * P);
      if (d < min) { min = d; best = { kind: pick(FLORA.mix, r()), size: r() }; }
    }
  }
  return best;
}

/** ช่อง c ({id,x,z,thin}) → { kind, m } · m = ความสูงเป็นเมตร */
export function floraAt(F, c) {
  const seed = F.seed ?? WOODS.seed, r = makeRng(c.id + seed + 50000);
  if (c.thin) return { kind: 'grass', m: FLORA.trailM * (0.94 + r() * 0.12) };
  const w = FLORA.warp, wx = c.x + (soft(c.x * 1.7, c.z * 1.7, 41) - 0.5) * w, wz = c.z + (soft(c.x * 1.7, c.z * 1.7, 43) - 0.5) * w;
  const p = patchAt(wx, wz, seed), bank = F.streamOf ? F.streamOf(c) < FLORA.bank : false;
  let kind = p.kind;
  if (bank && r() < FLORA.bankReed) kind = 'reed';
  else if (r() < FLORA.stray) kind = 'grass';
  const size = kind !== p.kind || r() < FLORA.odd ? r() : p.size;
  return { kind, m: pick(FLORA.tall[kind], size) * (0.94 + r() * 0.12) };
}
