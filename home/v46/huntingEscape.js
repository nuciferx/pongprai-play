// huntingEscape.js — เส้นทางหนีและกลับของสัตว์ : ตรวจเส้นกวาด ไม่ติดน้ำ ขอบ ลำต้น คน แล้วสำรองด้วย A* กริด 0.5 แปดทิศ · ตรรกะล้วน ไม่สุ่ม ไม่ teleport
// S ที่ใช้ : streamOf(p) trees[{x,z,r}] · จุดคือ { x, z } · เส้นทางคือรายการจุดถัดไป (ไม่รวมจุดเริ่ม)
import { FLEE, WATER } from './configHuntPlay.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const L = FLEE.limit, STEP = FLEE.grid, N = Math.round(2 * L / STEP) + 1;

/** จุดที่ศูนย์กลางตัวรัศมี r เข้าไม่ได้ : เกินขอบ ติดน้ำ (1+r รอบแกน) หรือชนลำต้น (t.r+r) */
export function blockedAt(S, r, p, limit = L) {
  if (Math.abs(p.x) > limit || Math.abs(p.z) > limit) return true;
  if (S.streamOf(p) < WATER + r) return true;
  return S.trees.some((t) => dist(p, t) < t.r + r);
}
/** ระยะจากจุด p ถึงเส้นตรง a→b */
function toSegment(p, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, len2 = dx * dx + dz * dz || 1e-12, k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2));
  return Math.hypot(a.x + dx * k - p.x, a.z + dz * k - p.z);
}
/**
 * เส้น a→b ผ่านได้ (ไม่นับช่วง FLEE.sample แรกที่ออกจากจุด a) : ลำต้นกับคนตรวจแบบวิเคราะห์ (ระยะจากจุดถึงเส้น) · น้ำตรวจทุก FLEE.water · ขอบตรวจที่ปลายสองด้าน
 * (ตรวจแบบวิเคราะห์แทนการไล่จุดทุก 0.125 : เร็วกว่าหลายสิบเท่า และไม่พลาดต้นไม้ที่เส้นเฉียดระหว่างจุดตัวอย่าง) · hero ≠ null = ห้ามเข้ารัศมีรอบคน
 */
export function segmentClear(S, r, a, b, hero = null) {
  const d = dist(a, b), k0 = d > FLEE.sample ? FLEE.sample / d : 0, from = { x: a.x + (b.x - a.x) * k0, z: a.z + (b.z - a.z) * k0 };
  if (Math.abs(b.x) > L || Math.abs(b.z) > L || Math.abs(from.x) > L || Math.abs(from.z) > L) return false;
  if (hero && toSegment(hero, from, b) < FLEE.person) return false;
  for (const t of S.trees) if (toSegment(t, from, b) < t.r + r) return false;
  const n = Math.max(1, Math.ceil(dist(from, b) / FLEE.water));
  for (let i = 0; i <= n; i++) if (S.streamOf({ x: from.x + (b.x - from.x) * i / n, z: from.z + (b.z - from.z) * i / n }) < WATER + r) return false;
  return true;
}
const pathClear = (S, r, from, pts, hero) => pts.every((p, i) => segmentClear(S, r, i ? pts[i - 1] : from, p, hero));

/** ทางตรง · R ลองเยื้องฉาก +0.5/−0.5 ที่ 1/3 และ 2/3 เฉพาะเมื่อทุกช่วงผ่าน */
function straight(S, def, from, to, hero) {
  const direct = [{ x: to.x, z: to.z }];
  if (!pathClear(S, def.radius, from, direct, hero)) return null;
  if (!def.zigzag) return direct;
  const dx = to.x - from.x, dz = to.z - from.z, len = Math.hypot(dx, dz) || 1, px = -dz / len * FLEE.zig, pz = dx / len * FLEE.zig;
  const zig = [{ x: from.x + dx / 3 + px, z: from.z + dz / 3 + pz }, { x: from.x + dx * 2 / 3 - px, z: from.z + dz * 2 / 3 - pz }, direct[0]];
  return pathClear(S, def.radius, from, zig, hero) ? zig : direct;
}

/* ---------- A* ---------- */
/** ช่องกริดที่ตรวจแล้วว่าเดินได้ (1) หรือไม่ได้ (2) ต่อผัง × รัศมีตัว : ต้นไม้กับน้ำไม่ขยับ จึงจำข้ามการค้นหาได้ (จำนวนต้นไม้เปลี่ยน = ล้างใหม่) */
const GRIDS = new WeakMap();
function gridOf(S, r) {
  let by = GRIDS.get(S);
  if (!by || by.n !== S.trees.length) GRIDS.set(S, by = { n: S.trees.length, m: new Map() });
  let g = by.m.get(r);
  if (!g) by.m.set(r, g = new Int8Array(N * N));
  return g;
}
const nodeX = (k) => -L + Math.floor(k / N) * STEP, nodeZ = (k) => -L + (k % N) * STEP;
const nodeOf = (i, j) => (i < 0 || j < 0 || i >= N || j >= N ? -1 : i * N + j);
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

function heapPush(h, item) {
  h.push(item);
  for (let i = h.length - 1; i > 0;) {
    const p = (i - 1) >> 1;
    if (h[p][0] <= h[i][0]) break;
    [h[p], h[i]] = [h[i], h[p]]; i = p;
  }
}
function heapPop(h) {
  const top = h[0], last = h.pop();
  if (!h.length) return top;
  h[0] = last;
  for (let i = 0; ;) {
    const a = 2 * i + 1, b = a + 1;
    let m = i;
    if (a < h.length && h[a][0] < h[m][0]) m = a;
    if (b < h.length && h[b][0] < h[m][0]) m = b;
    if (m === i) break;
    [h[m], h[i]] = [h[i], h[m]]; i = m;
  }
  return top;
}
/** ช่องกริดใกล้ p ที่สุดที่เดินได้ (ภายใน 2 ช่อง) · -1 = ไม่มี */
function nearestFree(S, r, p) {
  const i0 = Math.round((p.x + L) / STEP), j0 = Math.round((p.z + L) / STEP);
  let best = -1, bd = Infinity;
  for (let i = i0 - 2; i <= i0 + 2; i++) {
    for (let j = j0 - 2; j <= j0 + 2; j++) {
      const k = nodeOf(i, j);
      if (k < 0) continue;
      const q = { x: nodeX(k), z: nodeZ(k) }, d = dist(p, q);
      if (d < bd && !blockedAt(S, r, q)) { bd = d; best = k; }
    }
  }
  return best;
}
/** ย่นทางโดยข้ามจุดที่เส้นตรงถึงกันได้ (ตรวจ segment จริงทุกช่วง) */
function pull(S, r, from, pts, hero) {
  const out = []; let cur = from, i = 0;
  while (i < pts.length) {
    let j = pts.length - 1;
    while (j > i && !segmentClear(S, r, cur, pts[j], hero)) j--;
    out.push(pts[j]); cur = pts[j]; i = j + 1;
  }
  return out;
}
/**
 * A* จาก from · goal = จุดปลาย หรือ null = กระจายหาช่องที่ไกลคนที่สุดภายในรัศมี maxR จาก from
 * → รายการจุดที่ตรวจทุกช่วงแล้ว | null
 */
function search(S, r, from, hero, goal, maxR = Infinity) {
  const s0 = nearestFree(S, r, from), goalK = goal ? nearestFree(S, r, goal) : -1;
  if (s0 < 0 || (goal && goalK < 0)) return null;
  const memo = gridOf(S, r), cost = new Map([[s0, 0]]), prev = new Map(), heap = [[0, s0]], done = new Set();
  const free = (k) => memo[k] || (memo[k] = blockedAt(S, r, { x: nodeX(k), z: nodeZ(k) }) ? 2 : 1), ok = (k) => k >= 0 && free(k) === 1;
  const pt = (k) => ({ x: nodeX(k), z: nodeZ(k) }), hd = (k) => (hero ? dist(pt(k), hero) : 0);
  let best = -1;
  while (heap.length) {
    const [, k] = heapPop(heap);
    if (done.has(k)) continue;
    done.add(k);
    if (k === goalK) { best = k; break; }
    if (!goal && (best < 0 || better(pt(k), pt(best), hero))) best = k;
    expand(k);
  }
  function expand(k) {
    const i = Math.floor(k / N), j = k % N;
    for (const [a, b] of DIRS) {
      const n = nodeOf(i + a, j + b);
      if (!ok(n) || done.has(n)) continue;
      if (a && b && !(ok(nodeOf(i + a, j)) && ok(nodeOf(i, j + b)))) continue;       // ไม่ตัดมุม
      if (hero && dist(pt(n), hero) < FLEE.person && hd(n) <= hd(k)) continue;       // เข้ารัศมีคนได้เฉพาะตอนถอยออก
      if (dist(pt(n), from) > maxR) continue;
      const c = cost.get(k) + (a && b ? Math.SQRT2 : 1) * STEP;
      if (c < (cost.get(n) ?? Infinity)) { cost.set(n, c); prev.set(n, k); heapPush(heap, [c + (goal ? dist(pt(n), pt(goalK)) : 0), n]); }
    }
  }
  if (best < 0 || best === s0) return null;
  const nodes = []; for (let k = best; k !== s0; k = prev.get(k)) nodes.push(pt(k));
  nodes.reverse();
  if (goal) nodes.push({ x: goal.x, z: goal.z });
  const out = pull(S, r, from, nodes, hero);
  return pathClear(S, r, from, out, hero) ? out : null;
}
/** ช่องที่ไกลคนกว่า · เสมอเรียง x แล้ว z */
const better = (a, b, hero) => {
  const da = hero ? dist(a, hero) : 0, db = hero ? dist(b, hero) : 0;
  return da > db + 1e-9 || (Math.abs(da - db) <= 1e-9 && (a.x < b.x || (a.x === b.x && a.z < b.z)));
};

/** ทางเดินกลับแบบตรง (ถูกเสมอ ถูก) หรือ null · ทางตรงตรวจทุก 0.125 */
export const straightRoute = (S, def, from, to) => straight(S, { ...def, zigzag: false }, from, to, null);
/** ทางเดินกลับด้วย A* (แพงกว่า : ถึง ~3 ms ต่อครั้ง) */
export const searchRoute = (S, def, from, to) => search(S, def.radius, from, null, to);
/** ทางเดินกลับ (ไม่มีคนให้เลี่ยง) : ตรง → A* → null */
export function route(S, def, from, to) {
  return straightRoute(S, def, from, to) ?? searchRoute(S, def, from, to);
}

/** ก้าวแรกเพิ่มระยะเมื่อเริ่มใกล้คนกว่ารัศมี : จุดห่างคน person+0.05 ตามแนวจากคนมาตัว (ลองเอียงทีละ 45° จนถึง ±135° ถ้าติด) */
function pushOut(S, r, from, hero) {
  const base = Math.atan2(from.x - hero.x, from.z - hero.z), len = FLEE.person + 0.05;
  for (const turn of [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2, Math.PI * 3 / 4, -Math.PI * 3 / 4]) {
    const p = { x: hero.x + Math.sin(base + turn) * len, z: hero.z + Math.cos(base + turn) * len };
    if (!blockedAt(S, r, p) && segmentClear(S, r, from, p)) return p;
  }
  return null;
}
/**
 * วางทางหนี : spots = จุดหลบ [{x,z}] (H1,H2 พร้อม offset ของตัว) · exclude = ดัชนีที่เพิ่งหลบอยู่ (ลองทีหลังสุด)
 * → { index (−1 = ช่องชั่วคราว), path } | null (ทุกทางปิด ให้ผู้เรียกรอแล้วลองใหม่)
 */
export function planFlee(S, def, from, hero, spots, exclude = -1) {
  const heroAt = hero;
  const r = def.radius, near = dist(from, hero) < FLEE.person, first = near ? pushOut(S, r, from, hero) : null, base = first ?? from, lead = first ? [first] : [];
  if (near && !first) hero = null;   // ถอยออกจากคนไม่ได้ (ติดขอบ/ต้นไม้) : ยอมวิ่งผ่านรัศมีคน ดีกว่าค้างอยู่กับที่
  const cands = spots.map((p, i) => ({ x: p.x, z: p.z, i })).filter((p) => !blockedAt(S, r, p, L))
    .sort((a, b) => (a.i === exclude) - (b.i === exclude) || dist(b, heroAt) - dist(a, heroAt) || a.i - b.i);
  for (const c of cands) {
    const path = straight(S, def, base, c, hero) ?? search(S, r, base, hero, c);
    if (path) return { index: c.i, path: [...lead, ...path] };
  }
  const temp = search(S, r, base, hero, null, FLEE.radiusMax);
  return temp ? { index: -1, path: [...lead, ...temp] } : null;
}

/** เดินตามทางหนึ่ง tick (1/60 วินาที) ด้วยความเร็ว speed · true = ถึงปลายทาง · ระยะถึงจุดถัดไปไม่ลดใน FLEE.stall tick = ล้างทาง (a.retry = 1 ให้ผู้เรียกวางใหม่) · a.best/a.stall จดความคืบหน้า */
export function followPath(a, speed) {
  a.speed = 0;
  if (!a.path.length) return false;
  let budget = speed / 60; const next = a.path[0], d0 = dist(a, next);
  if (d0 < a.best - FLEE.stallEps) { a.best = d0; a.stall = 0; } else if (++a.stall >= FLEE.stall) { a.path = []; a.retry = 1; return false; }
  while (a.path.length && budget > 0) {
    const to = a.path[0], d = dist(a, to);
    if (d > 1e-9) a.yaw = Math.atan2(to.x - a.x, to.z - a.z);
    if (d <= budget) { a.x = to.x; a.z = to.z; budget -= d; a.path.shift(); a.best = 1e9; a.stall = 0; } else { a.x += (to.x - a.x) / d * budget; a.z += (to.z - a.z) / d * budget; budget = 0; }
    a.speed = speed;
  }
  return !a.path.length;
}
