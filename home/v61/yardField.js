// yardField.js — ช่องหญ้าของแผนที่ในเมือง (ลานหน้าประตู) ตามสัญญาของ forestGrassView.js : each(p, r, visit) · revision · ตรรกะล้วน
// plain = ไม่มีช่อง cover (หญ้าสูงให้ฟันหรือซ่อน) : เป็นหญ้าประดับอย่างเดียว
import { makeRng } from 'quad/grid.js';

/** o = { seed cell x0 x1 z0 z1 reach lod } · tallAt(p, k) → ความสูงของกอ (หน่วยเกม) หรือ null = ไม่มีหญ้า · k = สุ่มประจำช่อง 0–1 */
export function createYardField(o, height, tallAt) {
  const { cell, x0, z0, seed } = o, nx = Math.round((o.x1 - x0) / cell), nz = Math.round((o.z1 - z0) / cell);
  const cells = Array.from({ length: nx * nz }, (_, id) => {
    const p = { x: x0 + (id % nx + 0.5) * cell, z: z0 + (Math.floor(id / nx) + 0.5) * cell }, heightU = tallAt(p, makeRng(seed + id)());
    return heightU ? { id, ...p, y: height(p.x, p.z), cover: false, heightU } : null;
  });
  const span = (from, n, a, b) => [Math.max(0, Math.floor((a - from) / cell)), Math.min(n - 1, Math.floor((b - from) / cell))];
  return {
    revision: 0, mode: '3d', plain: true, height, reach: o.reach, lod: o.lod,
    each(p, r, visit) {
      const [i0, i1] = span(x0, nx, p.x - r, p.x + r), [j0, j1] = span(z0, nz, p.z - r, p.z + r);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = cells[j * nx + i]; if (c) visit(c); }
    },
  };
}
