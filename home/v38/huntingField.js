// huntingField.js — ช่องพงของทุ่งรอยเท้า : พงสูงและเตี้ยในหน่วยเกม · สร้างครั้งเดียว ไม่มีการถาง · ตรรกะล้วน
// สัญญากับ forestGrassView.js : idAt(p) · each(p, r, visit) · revision คงที่ 0
import { HUNT, HUNT_GRASS, HUNT_TRAIL_HALF } from './configHunting.js';
import { makeRng } from 'quad/grid.js';
import { soft } from 'quad/relief.js';
import { toLine } from './plot.js';

const { cell } = HUNT_GRASS, { half, yard, start, coreHalf } = HUNT, side = Math.round(2 * half / cell);
const oldSide = Math.round(2 * coreHalf / cell), shift = Math.round((half - coreHalf) / cell);
const index = (v) => Math.floor((v + half) / cell);
const center = (i) => (i + 0.5) * cell - half;
const diag = cell * Math.SQRT1_2;   // ช่องที่ทับวงโล่งต้องโล่งทั้งช่อง
const near = (a, b, r) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 <= r * r;
const inside = (i, j) => i >= 0 && j >= 0 && i < side && j < side;
/** รหัสช่อง (i, j) : พื้นที่เดิมได้รหัสแบบเดิม ที่เหลือต่อจากนั้น */
function idOf(i, j) {
  const a = i - shift, b = j - shift;
  return a >= 0 && b >= 0 && a < oldSide && b < oldSide ? b * oldSide + a : oldSide ** 2 + j * side + i;
}
function idAt({ x, z }) {
  const i = index(x), j = index(z);
  return inside(i, j) ? idOf(i, j) : -1;
}

function bare(S, p) {
  return S.streamOf(p) < HUNT.stream.water || S.onBridge(p.x, p.z) || near(p, start, yard) || near(p, HUNT.camp, HUNT.camp.clear)
    || near(p, HUNT.horse, HUNT.horseClear + diag) || near(p, HUNT.post, HUNT.post.clear + diag)
    || S.trailOf(p) <= HUNT_TRAIL_HALF || S.trees.some(t => near(p, t, t.r + HUNT_GRASS.trunk));
}

// หย่อมรูปรีหมุนไปคนละทิศ ขอบหยักตามผืนดิน เช่นเดียวกับขอบทางย่อง
function patch(rng, span) {
  const x = (rng() * 2 - 1) * span, z = (rng() * 2 - 1) * span, angle = rng() * Math.PI, a = Math.cos(angle), b = Math.sin(angle);
  const ratio = 1 + rng() * 1.3, r = 0.65 + rng() * 1.45;
  const test = (p, edge) => {
    const dx = p.x - x, dz = p.z - z;
    return Math.hypot(dx * a + dz * b, (dz * a - dx * b) * ratio) <= r + edge;
  };
  return { x, z, test };
}
const BIN = 4;   // หย่อมกว้างสุด r + edge ≈ 2.6 < BIN : ตรวจเฉพาะหย่อมในถังข้างเคียง
const binOf = (v) => Math.floor(v / BIN);
/** ชุดเดิมตามพื้นที่เดิมก่อน (ตัวสุ่มเดิม) แล้วชุดวงนอกที่ศูนย์กลางอยู่นอกพื้นที่เดิม (กันไม่ให้ทุ่งเดิมรกขึ้น) */
function thickets(seed) {
  const rng = makeRng(seed), core = Array.from({ length: HUNT_GRASS.patches }, () => patch(rng, HUNT.core));
  const outer = makeRng(seed + 211), list = [];
  while (list.length < HUNT_GRASS.patchesOuter) {
    const q = patch(outer, HUNT.limit);
    if (Math.max(Math.abs(q.x), Math.abs(q.z)) > HUNT.core + 3) list.push(q);
  }
  const bins = new Map();
  for (const q of [...core, ...list]) {
    const key = binOf(q.x) + ',' + binOf(q.z);
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key).push(q.test);
  }
  return (p, edge) => {
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      for (const test of bins.get((binOf(p.x) + a) + ',' + (binOf(p.z) + b)) ?? []) if (test(p, edge)) return true;
    }
    return false;
  };
}

const REACH_CLEARING = 14;   // ทางเข้าของลานเดิมไกลสุดราว 10 จากกลางลาน + ขอบพงเพิ่ม 2
function covered(S, p, patches) {
  if (S.finds.some(f => near(p, f, HUNT_GRASS.find)) || S.clearings.some(q => near(p, q.c, q.r))) return false;
  // ช่องเลียบตลิ่งระหว่างสะพาน เว้นจากขอบพงที่ขยายเพิ่ม
  if (p.z > 0 && p.z < HUNT.bridges[1].z && Math.abs(p.x - (HUNT.stream.x - HUNT.stream.bank + cell / 2)) < cell) return false;
  const edge = 0.85 * soft(p.x * 0.77, p.z * 0.77, S.seed);
  return S.clearings.some(q => near(p, q.c, REACH_CLEARING) && (q.hides.some(h => near(p, h, HUNT_GRASS.hide + edge * 0.5))
    || q.paths.some(path => toLine(p, path) <= HUNT_GRASS.path + edge)))
    || patches(p, edge - 0.35);
}

function grow(S, id, patches) {
  const p = { x: center(id % side), z: center(Math.floor(id / side)) };
  if (bare(S, p)) return null;
  const cover = covered(S, p, patches), [lo, hi] = cover ? HUNT_GRASS.high : HUNT_GRASS.low;
  const key = idOf(id % side, Math.floor(id / side)), heightU = lo + (hi - lo) * makeRng(S.seed + key)();
  return { id: key, ...p, y: S.height(p.x, p.z), cover, heightU };
}

export function createField(S) {
  const patches = thickets(S.seed);
  const cells = Array.from({ length: side ** 2 }, (_, id) => grow(S, id, patches));
  const last = (v) => Math.min(side - 1, index(v)), first = (v) => Math.max(0, index(v));
  return {
    revision: 0, idAt, mode: HUNT_GRASS.mode, height: S.height, reach: HUNT.view.fog[1] + 2, lod: HUNT_GRASS.lod,
    cellAt: ({ x, z }) => { const i = index(x), j = index(z); return inside(i, j) ? cells[j * side + i] : null; },
    each(p, r, visit) {
      for (let j = first(p.z - r); j <= last(p.z + r); j++) {
        for (let i = first(p.x - r); i <= last(p.x + r); i++) { const c = cells[j * side + i]; if (c) visit(c); }
      }
    },
  };
}
