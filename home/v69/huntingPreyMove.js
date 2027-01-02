// huntingPreyMove.js — เส้นทางของหมาป่าที่ไปไกลถิ่น (ล่าสัตว์ ตามเสียงหอน กลับถิ่น) : เดินอ้อมกรอบกลางที่ห้ามเข้า และข้ามลำธารที่สะพานวงนอกเท่านั้น
// ตรรกะล้วน ไม่สุ่ม ไม่รู้จัก DOM/Three · ไม่ import สมองหรือกติกา (huntingRoam.js เรียกใช้ใน trekPath) · ค่าอยู่ configHunt7.js / configPredators.js (PRED.wolf.box)
// เส้นทาง = กราฟเต็มของ {จุดเริ่ม, จุดหมาย, มุมนอกกรอบกลาง 4 มุม, ปลายสะพานวงนอก 4 จุด} · ช่วงที่ตรวจแนวผ่านจริง (ต้นไม้ น้ำ กรอบ ขอบ) เท่านั้นเป็นเส้นเชื่อม · หาไม่ได้ = null
import { FLEE, WATER } from './configHuntPlay.js';
import { HUNT7 } from './configHunt7.js';
import { PRED } from './configPredators.js';

const BOX = PRED.wolf.box, D = HUNT7.detour;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** กรอบห้าม : |x|,|z| ≤ half (และ x < xMax ถ้ากำหนด) หรือ x < xMin (ทางเข้าตะวันตก) */
export const inBox = (box, p) => !!box && ((Math.abs(p.x) <= box.half && Math.abs(p.z) <= box.half && p.x < (box.xMax ?? Infinity)) || p.x < (box.xMin ?? -Infinity));
/** อยู่นอกกรอบห้ามเกิน m (ใช้กับเหยื่อ : ไม่ล่าติดขอบกรอบ) */
export const clearOfBox = (p, m) => p.x >= BOX.xMin + m && (Math.abs(p.x) > BOX.half + m || Math.abs(p.z) > BOX.half + m);

/** ยืนได้ (ตัวรัศมี r) : พิกัดดี นอกกรอบห้าม ในขอบแผนที่ ไม่ชนต้นไม้ ไม่ลงน้ำ (บนสะพานข้ามได้) */
export function free(S, r, p, trees = S.trees) {
  if (!Number.isFinite(p.x) || !Number.isFinite(p.z) || inBox(BOX, p) || Math.abs(p.x) > FLEE.edge || Math.abs(p.z) > FLEE.edge) return false;
  if (trees.some((t) => dist(p, t) < t.r + r)) return false;
  return S.streamOf(p) >= WATER + r || S.onBridge(p.x, p.z);
}
/** แนว a→b ผ่านได้ทุก D.leg */
export function legFree(S, r, a, b) {
  const n = Math.max(1, Math.ceil(dist(a, b) / D.leg)), m = r + D.treeMax, x0 = Math.min(a.x, b.x) - m, x1 = Math.max(a.x, b.x) + m, z0 = Math.min(a.z, b.z) - m, z1 = Math.max(a.z, b.z) + m;
  const trees = S.trees.filter((t) => t.x >= x0 && t.x <= x1 && t.z >= z0 && t.z <= z1);   // เฉพาะต้นไม้ในกรอบของแนวนี้ (ถูกลงมาก)
  for (let i = 1; i <= n; i++) if (!free(S, r, { x: a.x + (b.x - a.x) * i / n, z: a.z + (b.z - a.z) * i / n }, trees)) return false;
  return true;
}
/** เส้นทาง (รายการจุด) ไม่เฉียดกรอบห้าม ตรวจทุก D.leg หน่วย */
export function avoidsBox(from, path) {
  let at = from;
  for (const p of path) {
    const n = Math.max(1, Math.ceil(dist(at, p) / D.leg));
    for (let i = 1; i <= n; i++) if (inBox(BOX, { x: at.x + (p.x - at.x) * i / n, z: at.z + (p.z - at.z) * i / n })) return false;
    at = p;
  }
  return true;
}

/* ---------- กราฟ ---------- */
const STATIC = new WeakMap();
/** จุดตายตัวต่อผัง : มุมนอกกรอบ 4 มุม + ปลายสะพานวงนอก (ซ้ายขวาของแกนน้ำที่ z = ±bridgeZ) · ตัดจุดที่ยืนไม่ได้ออก */
function staticOf(S, r) {
  const key = `${r}`; let by = STATIC.get(S);
  if (!by) STATIC.set(S, by = new Map());
  if (by.has(key)) return by.get(key);
  const c = BOX.half + D.corner, w = BOX.xMin + D.corner * 0.4;
  const raw = [[w, -c], [c, -c], [c, c], [w, c]].map(([x, z]) => ({ x, z }));
  for (const z of [-D.bridgeZ, D.bridgeZ]) for (const k of [-1, 1]) raw.push({ x: S.streamX(z) + k * D.side, z });
  const nodes = raw.filter((p) => free(S, r, p)), pair = new Map();
  const set = { nodes, pair };
  by.set(key, set);
  return set;
}
function edgeOf(S, r, set, i, j) {
  const key = i < j ? `${i},${j}` : `${j},${i}`;
  if (!set.pair.has(key)) set.pair.set(key, legFree(S, r, set.nodes[i], set.nodes[j]));
  return set.pair.get(key);
}
/** จุดเลี่ยง 8 ทิศรอบ p (ต้นไม้ขวางแนวตรงออกจากจุดเริ่ม) : เฉพาะที่ยืนได้และเดินถึงจาก p ได้ */
const ringOf = (S, r, p) => Array.from({ length: 8 }, (_, k) => ({ x: p.x + Math.sin(k * Math.PI / 4) * D.ring, z: p.z + Math.cos(k * Math.PI / 4) * D.ring })).filter((q) => free(S, r, q) && legFree(S, r, p, q));
/** Dijkstra บนกราฟเต็ม (≤ 10 จุด + จุดเลี่ยงรอบต้นทาง/ปลายทาง) : from=ดัชนี n, to=ดัชนี n+1 */
function shortest(S, r, set, from, to, extra) {
  const n = set.nodes.length, all = [...set.nodes, from, to, ...extra], cost = all.map(() => Infinity), prev = all.map(() => -1), done = all.map(() => false);
  const memo = new Map(), link = (i, j) => {
    if (i < n && j < n) return edgeOf(S, r, set, i, j);
    const key = i < j ? i * 64 + j : j * 64 + i;
    if (!memo.has(key)) memo.set(key, legFree(S, r, all[i], all[j]));
    return memo.get(key);
  };
  cost[n] = 0;
  for (;;) {
    let k = -1;
    for (let i = 0; i < all.length; i++) if (!done[i] && cost[i] < Infinity && (k < 0 || cost[i] < cost[k])) k = i;
    if (k < 0 || k === n + 1) break;
    done[k] = true;
    for (let j = 0; j < all.length; j++) {
      if (done[j] || !link(k, j)) continue;
      const c = cost[k] + dist(all[k], all[j]);
      if (c < cost[j]) { cost[j] = c; prev[j] = k; }
    }
  }
  if (prev[n + 1] < 0) return null;
  const out = [];
  for (let k = n + 1; k !== n; k = prev[k]) out.push({ x: all[k].x, z: all[k].z });
  return out.reverse();
}
/** ทางเดินของหมาป่า from → to (ตรงถ้าผ่าน ไม่งั้นอ้อมกรอบ/ข้ามสะพานวงนอก) · ไม่มีทาง = null · คืนรายการจุดถัดไป (ไม่รวมจุดเริ่ม) */
export function wolfRoute(S, def, from, to) {
  const r = def.radius;
  if (free(S, r, to) && legFree(S, r, from, to)) return [{ x: to.x, z: to.z }];
  if (!free(S, r, to)) return null;
  const key = `${r}|${Math.round(from.x)},${Math.round(from.z)}>${Math.round(to.x)},${Math.round(to.z)}`, cache = routeCache(S);
  if (cache.has(key)) { const hit = reuse(S, r, from, to, cache.get(key)); if (hit !== undefined) return hit; }
  const set = staticOf(S, r), path = shortest(S, r, set, from, to, []) ?? shortest(S, r, set, from, to, [...ringOf(S, r, from), ...ringOf(S, r, to)]);   // ต้นทาง/ปลายทางถูกต้นไม้ล้อม = ลองจุดเลี่ยงรอบตัว
  cache.set(key, path);
  return path;
}
/** เส้นที่คำนวณไว้ของคู่จุดใกล้กัน (ปัดเป็นหน่วย) : ใช้ซ้ำได้ถ้าช่วงแรกและช่วงท้ายยังผ่านจริง · undefined = ใช้ไม่ได้ ให้คำนวณใหม่ · null = เคยหาแล้วไม่มีทาง */
function reuse(S, r, from, to, path) {
  if (!path) return null;
  const via = path.slice(0, -1), out = [...via, { x: to.x, z: to.z }];
  return legFree(S, r, from, out[0]) && legFree(S, r, via[via.length - 1] ?? from, to) ? out : undefined;
}
/** อุ่นกราฟตายตัวของหมาป่า (คำนวณเส้นเชื่อมทุกคู่ไว้ก่อนเล่น กันสะดุดตอนวางทางครั้งแรก) */
export function warmRoutes(S, r) {
  const set = staticOf(S, r);
  for (let i = 0; i < set.nodes.length; i++) for (let j = i + 1; j < set.nodes.length; j++) edgeOf(S, r, set, i, j);
}
const ROUTES = new WeakMap();
const routeCache = (S) => { if (!ROUTES.has(S)) ROUTES.set(S, new Map()); return ROUTES.get(S); };
