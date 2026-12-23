// huntingField.js — ช่องพงของทุ่งรอยเท้า : พงสูงและเตี้ยในหน่วยเกม · สร้างครั้งเดียว ไม่มีการถาง · ตรรกะล้วน
// สัญญากับ forestGrassView.js : idAt(p) · each(p, r, visit) · revision คงที่ 0
import { HUNT, HUNT_GRASS, HUNT_TRAIL_HALF } from './configHunting.js';
import { makeRng } from 'quad/grid.js';
import { soft } from 'quad/relief.js';
import { toLine } from './plot.js';

const { cell } = HUNT_GRASS, { half, yard, start } = HUNT, side = Math.round(2 * half / cell);
const index = (v) => Math.floor((v + half) / cell);
const center = (i) => (i + 0.5) * cell - half;
const near = (a, b, r) => Math.hypot(a.x - b.x, a.z - b.z) <= r;
function idAt({ x, z }) {
  const i = index(x), j = index(z);
  return i < 0 || j < 0 || i >= side || j >= side ? -1 : j * side + i;
}

function bare(S, p) {
  return S.streamOf(p) < HUNT.stream.water || S.onBridge(p.x, p.z) || near(p, start, yard) || near(p, HUNT.camp, HUNT.camp.clear)
    || S.trailOf(p) <= HUNT_TRAIL_HALF || S.trees.some(t => near(p, t, t.r + HUNT_GRASS.trunk));
}

// หย่อมรูปรีหมุนไปคนละทิศ ขอบหยักตามผืนดิน เช่นเดียวกับขอบทางย่อง
function thickets(seed) {
  const rng = makeRng(seed), coord = () => (rng() * 2 - 1) * HUNT.limit;
  return Array.from({ length: HUNT_GRASS.patches }, () => {
    const x = coord(), z = coord(), angle = rng() * Math.PI, a = Math.cos(angle), b = Math.sin(angle);
    const ratio = 1 + rng() * 1.3, r = 0.65 + rng() * 1.45;
    return (p, edge) => {
      const dx = p.x - x, dz = p.z - z;
      return Math.hypot(dx * a + dz * b, (dz * a - dx * b) * ratio) <= r + edge;
    };
  });
}

function covered(S, p, patches) {
  if (S.finds.some(f => near(p, f, HUNT_GRASS.find)) || S.clearings.some(q => near(p, q.c, q.r))) return false;
  // ช่องเลียบตลิ่งระหว่างสะพาน เว้นจากขอบพงที่ขยายเพิ่ม
  if (p.z > 0 && p.z < HUNT.bridges[1].z && Math.abs(p.x - (HUNT.stream.x - HUNT.stream.bank + cell / 2)) < cell) return false;
  const edge = 0.85 * soft(p.x * 0.77, p.z * 0.77, S.seed);
  return S.clearings.some(q => q.hides.some(h => near(p, h, HUNT_GRASS.hide + edge * 0.5))
    || q.paths.some(path => toLine(p, path) <= HUNT_GRASS.path + edge))
    || patches.some(test => test(p, edge - 0.35));
}

function grow(S, id, patches) {
  const p = { x: center(id % side), z: center(Math.floor(id / side)) };
  if (bare(S, p)) return null;
  const cover = covered(S, p, patches), [lo, hi] = cover ? HUNT_GRASS.high : HUNT_GRASS.low;
  const heightU = lo + (hi - lo) * makeRng(S.seed + id)();
  return { id, ...p, y: S.height(p.x, p.z), cover, heightU };
}

export function createField(S) {
  const patches = thickets(S.seed);
  const cells = Array.from({ length: side ** 2 }, (_, id) => grow(S, id, patches));
  const last = (v) => Math.min(side - 1, index(v)), first = (v) => Math.max(0, index(v));
  return {
    revision: 0, idAt, mode: HUNT_GRASS.mode, height: S.height,
    cellAt: (p) => cells[idAt(p)] ?? null,
    each(p, r, visit) {
      for (let j = first(p.z - r); j <= last(p.z + r); j++) {
        for (let i = first(p.x - r); i <= last(p.x + r); i++) { const c = cells[j * side + i]; if (c) visit(c); }
      }
    },
  };
}
