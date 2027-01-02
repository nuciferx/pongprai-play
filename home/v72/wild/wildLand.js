// wildLand.js — แผนที่สุ่มหนึ่งผืนจากเลข seed : เขา → น้ำ → ลานเหมืองบนเขาสูง → ทางเข้า ที่กางแคมป์ → ทางเก่าแยกไปทุกเหมือง · คืนข้อมูลรูปเดียวกับ valley_land.json (เมตร) · ตรรกะล้วน
import { makeRng } from 'quad/grid.js';
import { WILD_GRID as G, WILD_TEXT as T, WILD_WALK as K, WILD_WATER as W } from './configWild.js';
import { around, drain, hills, ripple, spread } from './wildHill.js';
import { mineSites } from './wildMine.js';
import { carve, smooth, spotOf, thin, waterways } from './wildWater.js';

const { nx, nz, step } = G;
/** ความชันเฉลี่ยรอบจุด และที่ราบแห้ง */
function lay(y, wet) {
  const slope = new Float32Array(y.length);
  for (let n = 0; n < y.length; n++) around(n, (m, d) => { slope[n] = Math.max(slope[n], Math.abs(y[n] - y[m]) / (d * step)); });
  const flat = (n) => {
    const r = K.flat.r, i = n % nx, j = Math.floor(n / nx); let sum = 0;
    if (i < r || j < r || i >= nx - r || j >= nz - r) return false;
    for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const m = n + a + b * nx; if (wet[m]) return false; sum += slope[m]; }
    return sum / (2 * r + 1) ** 2 < K.flat.slope;
  };
  return { slope, flat };
}
const inside = (n, more = 0) => { const m = G.rim / step + more, i = n % nx, j = Math.floor(n / nx); return i >= m && j >= m && i < nx - m && j < nz - m; };
/** ค่าเดินหนึ่งก้าว : เลี่ยงที่ชันและน้ำ */
const costOf = (y, wet, slope) => (a, b, d) => {
  const rise = Math.abs(y[a] - y[b]) / (d * step);
  if (!inside(b, 1) || wet[b] > K.wade || rise > K.steep) return Infinity;
  return d * (1 + (rise / K.mild) ** 2 + (slope[b] / K.side) ** 2 + (wet[b] ? K.wet : 0));
};
const pathTo = (back, n) => { const out = [n]; while (back[out[0]] >= 0) out.unshift(back[out[0]]); return out; };
const best = (list, score) => list.reduce((a, n) => (score(n) > score(a) ? n : a), list[0]);
const apart = (a, b) => { const p = spotOf(a), q = spotOf(b); return Math.hypot(p[0] - q[0], p[1] - q[1]); };
const length = (pts) => pts.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);

/** ทางจากทางเข้าไปแต่ละที่ : ใช้ทางร่วมกันจนถึงทางแยก → เส้นละหนึ่งกิ่ง */
function branches(back, ends) {
  const used = new Set();
  return ends.map((end) => { const line = pathTo(back, end); let k = line.length - 1; while (k > 0 && !used.has(line[k])) k--; line.forEach((n) => used.add(n)); return thin(smooth(line.slice(k).map(spotOf), 5), W.gap); }).filter((l) => l.length > 2);
}
/** เลือกทางเข้ากับที่กางแคมป์ แล้วลากทาง · null = ผืนนี้เดินไม่ทั่ว */
function places(land, mines, rng) {
  const { y, wet, near } = land, { slope, flat } = lay(y, wet), cost = costOf(y, wet, slope), flats = []; let dry = 0;
  for (let n = 0; n < y.length; n++) if (inside(n, 1)) { if (!wet[n]) dry++; if (n % 2 && inside(n, 2) && flat(n)) flats.push(n); }
  const rim = flats.filter((n) => !inside(n, 12) && mines.every((m) => apart(n, m.n) > K.away)); if (!rim.length) return null;
  const start = rim[Math.floor(rng() * rim.length)], walk = spread(start, cost);
  if (walk.far.reduce((s, v) => s + (v < Infinity), 0) / dry < K.reach || mines.some((m) => walk.far[m.n] === Infinity)) return null;
  const lines = mines.map((m) => pathTo(walk.back, m.n)), line = lines.sort((a, b) => a.length - b.length)[0], mid = line[Math.floor(line.length * 0.45)];
  const camps = flats.filter((n) => walk.far[n] < Infinity && near[n] && near[n].edge > K.near[0] && near[n].edge < K.near[1] && apart(n, start) > 120 && mines.every((m) => apart(n, m.n) > 120)); if (!camps.length) return null;
  const camp = best(camps, (n) => -apart(n, mid)), legs = branches(walk.back, [...mines.map((m) => m.n), camp]);
  return legs.reduce((s, l) => s + length(l), 0) < K.long ? null : { start, camp, legs };
}
function shape(seed, round) {
  const rng = makeRng(seed * 31 + round * 7907 + 5), H = hills(rng), D = drain(H.y), list = waterways(D), land = carve(ripple(D.y, seed % 997), list), mines = mineSites(land, H.peaks, rng);
  return { land, list, mines, at: mines && places(land, mines, rng) };
}
const wetLine = ({ pts }) => pts.map((p) => p.slice(0, 4));
/** มุมกล้องจากจุด a มองไปตามทาง */
function startOf([x, z], [tx, tz]) { const cam = Math.atan2(x - tx, z - tz); return { x, z, cam, yaw: cam + Math.PI }; }

/** seed → ข้อมูลพื้นดินของ valleyLand.js · เลขเดิมได้ผืนเดิมเสมอ */
export function makeWild(seed) {
  let made = null, round = 0;
  while (!(made = shape(seed, round)).at) if (++round >= G.tries) throw new Error(`แผนที่เลข ${seed} ปั้นไม่สำเร็จ`);
  const { land, list, mines, at } = made, [x1, z1] = [(nx - 1) / 2 * step, (nz - 1) / 2 * step], zone = (id, n) => { const [x, z] = spotOf(n); return { id, name: T[id][0], th: T[id][1], x, z }; }, rivers = list.slice(1);
  return {
    wild: seed, round, nx, nz, step, x0: -x1, z0: -z1, y: land.y, frame: [-x1 + G.rim, -z1 + G.rim, x1 - G.rim, z1 - G.rim],
    river: wetLine(list[0]), riverFlow: W.flow[1], streams: rivers.map(wetLine), flows: rivers.map((s) => W.flow[s.river ? 1 : 0]), lakes: [],
    roads: at.legs.map((pts) => ({ name: T.road, pts })), zones: [zone('start', at.start), zone('camp', at.camp), ...mines.map((m, k) => zone(`mine${k + 1}`, m.n))], mines: mines.map(({ x, z, y, up, peak }, k) => ({ id: `mine${k + 1}`, x, z, y, up, peak })), start: startOf(at.legs[0][0], at.legs[0][Math.min(5, at.legs[0].length - 1)]),
  };
}
