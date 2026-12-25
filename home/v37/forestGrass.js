// พงป่าเก็บเฉพาะวันที่ใช้ทางล่าสุดในเซฟ ดัชนีช่องคงเดิมข้ามวัน
import { GARDEN, GRASS, RULE, SPOT, WOODS, WORK_COST } from './config.js';
import { add, gain } from './bag.js';
import { floraAt } from './forestFlora.js';
import { dayOf } from './ch1/mode.js';

const { cell, swath, stepLen } = GRASS, half = WOODS.half, side = Math.round(2 * half / cell);
const index = x => Math.floor((x + half) / cell);
const center = i => (i + 0.5) * cell - half;
function idAt({ x, z }) {
  const i = index(x), j = index(z);
  return i < 0 || j < 0 || i >= side || j >= side ? -1 : j * side + i;
}

function plant(F, id) {
  const x = center(id % side), z = center(Math.floor(id / side)), s = SPOT.station;
  if (Math.abs(x - s.x) < s.w / 2 && Math.abs(z - s.z) < s.d / 2) return null;
  const y = F.height(x, z);
  if (y < WOODS.waterY + 0.04 || F.onBridge(x, z)) return null;
  if (F.trees.some(t => (t.x - x) ** 2 + (t.z - z) ** 2 <= t.r ** 2)) return null;
  const c = { id, x, y, z, thin: F.trailOf({ x, z }) < GRASS.trailWidth };
  return Object.assign(c, floraAt(F, c));   // kind + m (เมตร) ของพงผสม
}

function nearby(cells, p, radius, visit) {
  const right = Math.min(side - 1, index(p.x + radius)), bottom = Math.min(side - 1, index(p.z + radius));
  for (let j = Math.max(0, index(p.z - radius)); j <= bottom; j++) {
    for (let i = Math.max(0, index(p.x - radius)); i <= right; i++) {
      const c = cells[j * side + i];
      if (c) visit(c);
    }
  }
}

// ตัดแถวที่อยู่ข้างหน้า หยุดตรงแถวที่แนวกลางชนสิ่งกีดขวาง
function strip(cells, p, dx, dz) {
  const start = cells[idAt(p)];
  if (!start) return [];
  let length = stepLen;
  for (let d = cell / 2; d < length; d += cell / 2) {
    if (!cells[idAt({ x: start.x + dx * d, z: start.z + dz * d })]) length = d;
  }
  const out = [];
  nearby(cells, p, stepLen + swath, c => {
    const x = c.x - start.x, z = c.z - start.z, along = x * dx + z * dz;
    const across = (c.x - p.x) * dz - (c.z - p.z) * dx;
    if (along >= -1e-6 && along < length - 1e-6 && (c === start || (across >= -swath / 2 && across < swath / 2))) out.push(c.id);
  });
  return out;
}

export function createGrass(F, g) {
  const cells = Array.from({ length: side ** 2 }, (_, id) => plant(F, id));
  const trails = g.wild.trails ??= {};
  let day, revision = 0;
  function refresh() {
    if (day === dayOf(g)) return;
    day = dayOf(g);
    for (const id of Object.keys(trails)) {
      if (!cells[id] || day - trails[id] >= GRASS.regrowDays) { delete trails[id]; revision++; }
    }
  }
  function walk(p) {
    refresh();
    nearby(cells, p, swath / 2, c => {
      if (trails[c.id] != null && Math.hypot(c.x - p.x, c.z - p.z) <= swath / 2) trails[c.id] = day;
    });
  }
  function speed(p) {
    const id = idAt(p);
    return !cells[id] ? 1 : trails[id] == null ? RULE.weedSlow : GRASS.pathBonus;
  }
  function swing(p, dir) {
    const d = Math.hypot(dir.x, dir.z);
    if (!d || !cells[idAt(p)] || trails[idAt(p)] != null) return null;
    const ids = strip(cells, p, dir.x / d, dir.z / d);
    if (!ids.length) return null;
    if (g.vit.energy < WORK_COST.reap) return { stop: true };
    // vitalsPlay หักแรงครั้งเดียวตอนเริ่มท่า
    return { hit() {
      for (const id of ids) trails[id] = dayOf(g);
      revision++;
      const n = GARDEN.dig.clear.fiber;
      add(g, 'fiber', n);
      return gain('fiber', n);
    } };
  }
  refresh();
  return { walk, refresh, swing, speed, get revision() { return revision; }, idAt,
    each(p, r, visit) { nearby(cells, p, r, c => { if (trails[c.id] == null) visit(c); }); } };
}
