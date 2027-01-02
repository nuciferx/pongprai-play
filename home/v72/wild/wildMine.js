// wildMine.js — หาที่ตั้งเหมืองบนไหล่เขาสูงแต่ละลูก แล้วปรับเป็นลานราบ ฝั่งเขาเป็นผาตัด · ตรรกะล้วน · เมตร
import { WILD_GRID as G, WILD_MINE as M, WILD_PEAK as P } from './configWild.js';
import { spotOf } from './wildWater.js';

const { nx, nz, step } = G, smooth = (t) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
/** จุดบนไหล่เขาลูก p ที่สูงพอดี ไม่ชิดน้ำ และลาดน้อยสุด → { n, up [x, z] ทิศขึ้นเขา } · null = ไม่มี */
function shelf(y, near, p, rng) {
  const top = y[p.j * nx + p.i], want = top * (M.up[0] + (M.up[1] - M.up[0]) * rng()), from = rng() * 6.283; let best = null;
  for (let a = 0; a < 48; a++) {
    const dx = Math.cos(from + a * 0.1309), dz = Math.sin(from + a * 0.1309);
    for (let d = 10; d < p.r; d++) {
      const i = Math.round(p.i + dx * d), j = Math.round(p.j + dz * d), n = j * nx + i, m = Math.round(M.r / step);
      if (i < P.edge / step / 3 || j < P.edge / step / 3 || i > nx - P.edge / step / 3 || j > nz - P.edge / step / 3) break;
      if (y[n] > want) continue;
      const slope = (y[n - Math.round(dz * m) * nx - Math.round(dx * m)] - y[n + Math.round(dz * m) * nx + Math.round(dx * m)]) / (2 * m * step), edge = near[n]?.edge ?? 99;
      if (edge > M.dry && slope > 0.2 && slope < M.slope && (!best || slope < best.slope)) best = { n, up: [-dx, -dz], slope };
      break;
    }
  }
  return best;
}
/** ปรับลานราบรอบจุด n : ฝั่งขึ้นเขาไล่ระดับสั้น (ผาตัด) ฝั่งลงเขายาว (ดินถม) */
function level(y, { n, up }) {
  const i0 = n % nx, j0 = Math.floor(n / nx), base = y[n], most = Math.ceil((M.r + M.fill) / step);
  for (let j = Math.max(0, j0 - most); j <= Math.min(nz - 1, j0 + most); j++) for (let i = Math.max(0, i0 - most); i <= Math.min(nx - 1, i0 + most); i++) {
    const dx = (i - i0) * step, dz = (j - j0) * step, d = Math.hypot(dx, dz), toward = d ? (dx * up[0] + dz * up[1]) / d : 0, wide = M.cut + (M.fill - M.cut) * smooth((0.75 - toward) / 0.9), m = j * nx + i;
    y[m] = base + (y[m] - base) * smooth((d - M.r) / wide);
  }
}
/** แก้ y ในที่ → [{ n, x, z, y, up, peak }] ครบทุกเขา · null = มีเขาที่วางลานไม่ได้ */
export function mineSites(land, peaks, rng) {
  const out = peaks.map((p) => { const s = shelf(land.y, land.near, p, rng); if (!s) return null; level(land.y, s); const [x, z] = spotOf(s.n); return { ...s, x, z, y: land.y[s.n], peak: [...spotOf(p.j * nx + p.i), land.y[p.j * nx + p.i]] }; });
  return out.every(Boolean) ? out : null;
}
