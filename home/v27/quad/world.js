// world.js — วางผังโลกบนตารางช่องบิด : แม่น้ำ เนิน ถนน หมู่บ้าน ไร่ สวนส้ม เมืองร้าง ป่า · ไม่รู้จักภาพ
import { centerOf, makeGrid, makeRng, smoothContours } from './grid.js';
import { SUMMIT, makeHeight } from './relief.js';

export const KIND = Object.freeze({ grass: 'grass', water: 'water', road: 'road', trail: 'trail', plaza: 'plaza', house: 'house', yard: 'yard', field: 'field', orchard: 'orchard', ruin: 'ruin', rubble: 'rubble', forest: 'forest' });
const RIVER = { x: 3.4, half: 1.55, amp: [2.3, 1.1], freq: [0.2, 0.43] };
/** ระดับช่อง : 0 น้ำ · 1 ที่ราบวางของได้ · 2 ลาดเขา */
const SLOPE_FROM = 0.06;
const VILLAGE = { x: -4.6, z: 3 };

/** ก้อนช่องติดกัน n ช่อง เริ่มที่ from เฉพาะที่ ok · โตแบบกลม */
function blob(W, from, n, ok) {
  const out = [from], c0 = W.center[from];
  while (out.length < n) {
    const edge = new Set(out.flatMap((c) => W.grid.near[c].filter(Boolean).map((e) => e.cell)).filter((c) => !out.includes(c) && ok(c)));
    if (!edge.size) break;
    out.push([...edge].sort((a, b) => dist(W.center[a], c0) - dist(W.center[b], c0))[0]);
  }
  return out;
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const nearest = (W, p, ok = () => true) => W.center.reduce((best, c, i) => (ok(i) && (best < 0 || dist(c, p) < dist(W.center[best], p)) ? i : best), -1);

function shapeLand(grid, rng) {
  const ph = [rng() * 6.3, rng() * 6.3], center = grid.cells.map((_, c) => centerOf(grid, c));
  const riverX = (z) => RIVER.x + Math.sin(z * RIVER.freq[0] + ph[0]) * RIVER.amp[0] + Math.sin(z * RIVER.freq[1] + ph[1]) * RIVER.amp[1];
  const dry = (x, z) => Math.abs(x - riverX(z)) / Math.hypot(1, riverX(z + 0.5) - riverX(z - 0.5)) - RIVER.half;
  const height = makeHeight(Math.floor(rng() * 90), dry), level = center.map((p) => (dry(p.x, p.z) < 0 ? 0 : height(p.x, p.z) > SLOPE_FROM ? 2 : 1));
  return { level, riverX, height };
}

/** ลบช่องโดด (ช่องเดียวต่างระดับจากรอบข้างเกือบหมด) ให้แนวผาและตลิ่งเรียบ */
function tidy(grid, level) {
  for (let i = 0; i < 3; i++) grid.near.forEach((n, c) => {
    const around = n.filter(Boolean).map((e) => level[e.cell]), other = around.filter((l) => l !== level[c]);
    if (other.length >= 3 && other.every((l) => l === other[0])) level[c] = other[0];
  });
}

/** เส้นทางถูกสุดระหว่างสองช่อง */
function route(W, from, to, cost) {
  const best = new Map([[from, 0]]), prev = new Map(), open = [from];
  while (open.length) {
    open.sort((a, b) => best.get(b) - best.get(a));
    const c = open.pop();
    if (c === to) break;
    for (const e of W.grid.near[c]) {
      if (!e) continue;
      const g = best.get(c) + dist(W.center[c], W.center[e.cell]) * cost(c, e.cell);
      if (g < (best.get(e.cell) ?? Infinity)) { best.set(e.cell, g); prev.set(e.cell, c); if (!open.includes(e.cell)) open.push(e.cell); }
    }
  }
  const path = [to];
  while (path[0] !== from && prev.has(path[0])) path.unshift(prev.get(path[0]));
  return path;
}

function layRoads(W) {
  const R = Math.max(...W.center.map((p) => Math.hypot(p.x, p.z)));
  const flat = (a, b) => (W.level[b] > 1 ? 30 : W.level[b] === 0 ? 3 : 1) * (W.grid.near[b].some((e) => !e) ? 2.5 : 1);
  W.road = route(W, nearest(W, { x: -R, z: 4 }), nearest(W, { x: R, z: 3 }), flat);
  W.road.forEach((c) => { W.kind[c] = W.level[c] === 0 ? KIND.water : KIND.road; });
  const start = W.road.reduce((a, b) => (dist(W.center[a], VILLAGE) < dist(W.center[b], VILLAGE) ? a : b));
  const y = W.center.map((p) => W.height(p.x, p.z)), top = y.indexOf(Math.max(...y.filter((_, c) => dist(W.center[c], SUMMIT) < 5)));
  W.trail = route(W, start, top, (a, b) => (W.level[b] === 0 ? 99 : 1) + (Math.abs(y[a] - y[b]) / dist(W.center[a], W.center[b])) ** 2 * 5);
  W.trail.slice(1).forEach((c) => { if (W.kind[c] === KIND.grass) W.kind[c] = KIND.trail; });
  W.street = route(W, W.road[Math.floor(W.road.length * 0.82)], nearest(W, { x: 11.5, z: 13 }), flat);
  W.street.slice(1).forEach((c) => { if (W.kind[c] === KIND.grass) W.kind[c] = KIND.road; });
}

const free = (W) => (c) => W.kind[c] === KIND.grass && W.level[c] === 1;
const beside = (W, c, kinds) => W.grid.near[c].findIndex((e) => e && kinds.includes(W.kind[e.cell]));
const byWater = (W, c) => W.grid.cells[c].some((v) => W.grid.around[v].some((k) => W.level[k] === 0));

/** ลานกองไฟ = ทุกช่องรอบจุดเดียว (ได้ลานกลมพอดี) */
function layPlaza(W) {
  const ok = (v) => W.grid.around[v].length >= 5 && W.grid.around[v].every(free(W));
  let v = -1;
  W.grid.verts.forEach((p, i) => { if (ok(i) && (v < 0 || dist(p, VILLAGE) < dist(W.grid.verts[v], VILLAGE))) v = i; });
  W.plaza = v;
  for (const c of W.grid.around[v]) W.kind[c] = KIND.plaza;
}

/** บ้าน : ช่องติดถนนหรือลาน ใกล้กลางหมู่บ้านก่อน · บางหลังกินสองช่องติดกัน · หลังบ้านเป็นลานมีรั้ว */
function layHouses(W, rng) {
  const heart = W.grid.verts[W.plaza], west = (c) => W.center[c].x < W.riverX(W.center[c].z), ok = free(W), street = [KIND.road, KIND.trail, KIND.plaza];
  const spots = W.center.map((p, c) => c).filter((c) => ok(c) && west(c) && !byWater(W, c) && beside(W, c, street) >= 0).sort((a, b) => dist(W.center[a], heart) - dist(W.center[b], heart));
  for (const c of spots) {
    if (W.houses.length >= 11) break;
    if (!ok(c) || W.grid.near[c].some((e) => e && W.kind[e.cell] === KIND.house)) continue;
    const door = beside(W, c, street), back = W.grid.near[c][(door + 2) % 4], long = rng() < 0.35 && back && ok(back.cell) && !byWater(W, back.cell);
    W.kind[c] = KIND.house;
    if (long) W.kind[back.cell] = KIND.house;
    W.houses.push({ cells: long ? [c, back.cell] : [c], door, look: Math.floor(rng() * 5) });
    const yard = long ? W.grid.near[back.cell][(back.side + 2) % 4] : back;
    if (yard && ok(yard.cell) && rng() < 0.7) W.kind[yard.cell] = KIND.yard;
  }
}

/** แถวพืชวิ่งต่อเนื่องข้ามช่อง : แกนแถวส่งต่อผ่านขอบที่ติดกัน */
export function rowAxes(grid, cells) {
  const axis = new Map([[cells[0], 0]]), queue = [cells[0]];
  for (const c of queue) grid.near[c].forEach((e, side) => {
    if (!e || axis.has(e.cell) || !cells.includes(e.cell)) return;
    axis.set(e.cell, side % 2 === axis.get(c) ? e.side % 2 : (e.side + 1) % 2);
    queue.push(e.cell);
  });
  return axis;
}

function layFarms(W) {
  const ok = free(W), dry = (c) => ok(c) && !byWater(W, c) && W.center[c].x < W.riverX(W.center[c].z);
  const want = [['tubers', { x: -9, z: 10 }, 12], ['beans', { x: -3, z: 12 }, 9], ['taro', { x: -13.5, z: 1.5 }, 7]];
  for (const [crop, p, n] of want) {
    const at = nearest(W, p, dry);
    if (at < 0) continue;
    const cells = blob(W, at, n, dry);
    cells.forEach((c) => { W.kind[c] = KIND.field; });
    W.fields.push({ crop, cells });
  }
  const at = nearest(W, { x: -2.5, z: -5.5 }, dry);
  if (at >= 0) W.orchard = blob(W, at, 9, dry);
  W.orchard.forEach((c) => { W.kind[c] = KIND.orchard; });
}

function layRuins(W, rng) {
  const ok = free(W), east = (c) => W.center[c].x > W.riverX(W.center[c].z) + 3.3;
  for (let c = 0; c < W.kind.length; c++) {
    const door = beside(W, c, [KIND.road]);
    if (!ok(c) || !east(c) || door < 0) continue;
    const roll = rng();
    if (roll > 0.86) { W.kind[c] = KIND.rubble; continue; }
    W.kind[c] = KIND.ruin;
    W.ruins.push({ cell: c, floors: roll < 0.2 ? 5 : roll < 0.45 ? 4 : roll < 0.7 ? 3 : 2, look: Math.floor(rng() * 4) });
  }
}

function layForest(W, rng) {
  const ph = rng() * 6, R = Math.max(...W.center.map((p) => Math.hypot(p.x, p.z)));
  W.center.forEach((p, c) => {
    if (W.kind[c] !== KIND.grass || byWater(W, c)) return;
    const n = Math.sin(p.x * 0.42 + ph) * Math.cos(p.z * 0.37 - ph) + Math.sin(p.x * 0.9 - p.z * 0.6 + ph) * 0.35, rim = Math.hypot(p.x, p.z) / R;
    if (W.height(p.x, p.z) < 3.3 && n + rim * 0.75 + (W.level[c] > 1 ? 0.2 : 0) > 0.78 && rng() < 0.9) W.kind[c] = KIND.forest;
  });
}

/** โลกทั้งก้อนของ seed · { grid, center, level[], kind[], road, trail, street, houses, ruins, fields, orchard, plaza } */
export function makeWorld(seed) {
  const rng = makeRng(seed + 1000), grid = makeGrid(seed), { level, riverX, height } = shapeLand(grid, rng);
  tidy(grid, level);
  smoothContours(grid, (c) => Math.min(1, level[c]));
  const center = grid.cells.map((_, c) => centerOf(grid, c));
  const W = { seed, grid, level, riverX, height, center, kind: level.map((l) => (l ? KIND.grass : KIND.water)), houses: [], ruins: [], fields: [], orchard: [], plaza: -1 };
  layRoads(W);
  layPlaza(W);
  layHouses(W, rng);
  layFarms(W);
  layRuins(W, rng);
  layForest(W, rng);
  return W;
}
