// wildWater.js — ลากลำธารกับแม่น้ำตามทางน้ำไหลเป็นเส้นโค้ง แล้วเซาะร่อง หุบ และที่ข้ามน้ำลงในพื้น · ตรรกะล้วน · เมตร
import { WILD_GRID as G, WILD_WATER as W } from './configWild.js';
import { around } from './wildHill.js';

const { nx, nz, step } = G, X0 = -(nx - 1) / 2 * step, Z0 = -(nz - 1) / 2 * step;
export const spotOf = (n) => [X0 + n % nx * step, Z0 + Math.floor(n / nx) * step];
/** เส้นโค้งเรียบ : เฉลี่ยกับเพื่อนสองข้าง หัวท้ายอยู่ที่เดิม */
export function smooth(pts, times) {
  let p = pts;
  for (let k = 0; k < times; k++) p = p.map((c, i) => (i && i < p.length - 1 ? [(p[i - 1][0] + 2 * c[0] + p[i + 1][0]) / 4, (p[i - 1][1] + 2 * c[1] + p[i + 1][1]) / 4, ...c.slice(2)] : c));
  return p;
}
/** ทิ้งจุดที่ถี่เกิน gap เมตร */
export function thin(pts, gap) {
  const out = [pts[0]];
  for (const p of pts.slice(1, -1)) if (Math.hypot(p[0] - out.at(-1)[0], p[1] - out.at(-1)[1]) >= gap) out.push(p);
  return [...out, pts.at(-1)];
}
/** สายน้ำเป็นรายการจุดตาราง ต้นน้ำ → ปลายน้ำ : สายหลักก่อน แล้วสาขาที่ยาวสุด */
function courses({ to, acc }) {
  const up = new Int32Array(nx * nz).fill(-1), used = new Uint8Array(nx * nz), heads = [];
  for (let n = 0; n < up.length; n++) if (acc[n] >= W.least && to[n] >= 0 && (up[to[n]] < 0 || acc[n] > acc[up[to[n]]])) up[to[n]] = n;
  for (let n = 0; n < up.length; n++) if (acc[n] >= W.least && up[n] < 0) heads.push(n);
  const mouth = acc.indexOf(acc.reduce((a, b) => Math.max(a, b), 0)), trunk = [mouth];
  while (up[trunk[0]] >= 0) trunk.unshift(up[trunk[0]]);
  trunk.forEach((n) => { used[n] = 1; });
  const run = (n) => { const out = [n]; while (!used[out.at(-1)] && to[out.at(-1)] >= 0) out.push(to[out.at(-1)]); return out; }, side = [];
  for (let k = 0; k < W.most; k++) {
    const best = heads.map(run).sort((a, b) => b.length - a.length)[0];
    if (!best || best.length < W.short) break;
    best.forEach((n) => { used[n] = 1; }); side.push(best);
  }
  return [trunk, ...side];
}
/** → [{ pts [x, z, ผิวน้ำ, ครึ่งกว้าง, ลึก], river }] สายแรก = สายหลัก */
export function waterways(D) {
  const [s, r, most] = W.half;
  return courses(D).map((cells) => {
    let along = 0;
    const raw = cells.map((n) => {
      const big = D.acc[n] >= W.big, half = big ? Math.min(most, r * Math.sqrt(D.acc[n] / W.big)) : s + (r - s) * (D.acc[n] - W.least) / (W.big - W.least);
      return [...spotOf(n), D.y[n] - W.sunk, half, big];
    });
    const line = thin(smooth(raw, 8), W.gap);
    const pts = line.map(([x, z, y, half, big], i) => {
      along += i ? Math.hypot(x - line[i - 1][0], z - line[i - 1][1]) : 0;
      const ford = along % W.ford.every < W.ford.half * 2;
      return [x, z, y, half, !big ? W.deep.stream : ford ? W.deep.ford : W.deep.river];
    });
    return { pts, river: cells.some((n) => D.acc[n] >= W.big) };
  });
}
/** จุดที่ใกล้สุดบนสายน้ำ ต่อจุดตาราง → { edge ห่างขอบน้ำ, off ห่างกลางน้ำ, y, half, deep } · ไกลเกิน reach = ไม่มี */
function nearest(list, reach) {
  const best = new Array(nx * nz);
  for (const { pts } of list) for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1], b = pts[k], dx = b[0] - a[0], dz = b[1] - a[1], lo = (p, q, o, n) => Math.max(0, Math.min(n - 1, Math.ceil((Math.min(p, q) - reach - o) / step))), hi = (p, q, o, n) => Math.max(0, Math.min(n - 1, Math.floor((Math.max(p, q) + reach - o) / step)));
    for (let j = lo(a[1], b[1], Z0, nz); j <= hi(a[1], b[1], Z0, nz); j++) for (let i = lo(a[0], b[0], X0, nx); i <= hi(a[0], b[0], X0, nx); i++) {
      const x = X0 + i * step, z = Z0 + j * step, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))), off = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), at = (m) => a[m] + (b[m] - a[m]) * t, edge = off - at(3), n = j * nx + i;
      if (!best[n] || edge < best[n].edge) best[n] = { edge, off, y: at(2), half: at(3), deep: at(4) };
    }
  }
  return best;
}
/** เซาะพื้นตามสายน้ำ → ความสูงใหม่ และน้ำลึกเท่าไรต่อจุด (0 = แห้ง) */
export function carve(y, list) {
  const near = nearest(list, 60), out = Float32Array.from(y), wet = new Float32Array(y.length), [rise, bend] = W.floor;
  near.forEach((w, n) => {
    if (!w) return;
    if (w.edge <= 0) { wet[n] = Math.min(w.deep, -w.edge * W.shore[0]); out[n] = w.y - wet[n]; return; }
    const bank = Math.min(W.lip, w.edge * W.shore[1]);   // ลาดต่อเนื่องผ่านขอบน้ำ ตลิ่งจึงไม่หยักตามช่องตาราง
    out[n] = Math.min(y[n], w.y + bank + rise * w.edge + bend * w.edge * w.edge);
    if (w.edge < 3 * step) out[n] = Math.max(out[n], w.y + bank);   // ตลิ่งไม่ต่ำกว่าน้ำ
  });
  return { y: soften(out, near), wet, near };
}
/** ลบรอยหักระหว่างหุบของสองสาย (ไม่แตะท้องน้ำกับตลิ่ง) */
function soften(y, near) {
  const out = Float32Array.from(y);
  for (let n = 0; n < y.length; n++) {
    if (near[n] && near[n].edge < 3 * step) continue;
    let sum = y[n] * 2, k = 2; around(n, (m) => { sum += y[m]; k++; }); out[n] = sum / k;
  }
  return out;
}
