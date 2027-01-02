// valleyPower.js — ผังแนวเสาไฟเก่าตามถนนนอกเมือง : ปักเสาเป็นช่วง เอียง หัก หายไปบ้าง และสายระหว่างต้น + หินริมทาง · ตรรกะล้วน หน่วยเมตร (ภาพอยู่ใน valleyRelicsView.js)
import { makeRng } from 'quad/grid.js';
import { UNIT, VALLEY_LANE as LANE, VALLEY_TREES } from './configValley.js';
import { RELICS, RELIC_POWER as P, RELIC_ROAD as ROAD, RELIC_ROCK as R } from './configRelics.js';
import * as spots from './ch1/configValleySpots.js';
import { LAKES, RIVER, SHIFT, STREAMS, TRACKS, WILD, lineIndex, shoreIndex, tilt } from './valleyLand.js';

const span = ([a, b], k) => a + (b - a) * k;
const lane = lineIndex(TRACKS.map((t) => ({ half: LANE.half, points: t.points })), LANE.span, LANE.bin);
const water = lineIndex([{ points: RIVER }, ...STREAMS.map((points) => ({ points }))], LANE.span, LANE.bin), lakes = LAKES.map((l) => shoreIndex(l.pts));

/** ของที่เก็บได้ทุกจุด (เมตร) : ซากกับหินต้องไม่ทับ */
const FINDS = Object.values(spots).flatMap((list) => (Array.isArray(list) ? list : Object.values(list))).filter((o) => Number.isFinite(o?.x)).map((o) => ({ x: o.x / UNIT, z: o.z / UNIT }));
const onFind = (x, z, gap) => FINDS.some((o) => Math.hypot(o.x - x, o.z - z) < gap);
/** จุดบนถนนที่ระยะ s เมตร พร้อมทิศทาง */
function along(points) {
  const at = [0]; for (let i = 1; i < points.length; i++) at.push(at[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z) / UNIT);
  return { long: at.at(-1), spot(s) {
    let i = 1; while (i < at.length - 1 && at[i] < s) i++;
    const a = points[i - 1], b = points[i], l = at[i] - at[i - 1] || 1, t = (s - at[i - 1]) / l;
    return { x: (a.x + (b.x - a.x) * t) / UNIT, z: (a.z + (b.z - a.z) * t) / UNIT, dx: (b.x - a.x) / UNIT / l, dz: (b.z - a.z) / UNIT / l };
  } };
}
/** ปักตรงนี้ได้ไหม : พ้นทางทุกสาย พ้นน้ำ ไม่ชัน ไม่ชิดซากที่วางมือ */
function fits(x, z) {
  const ux = x * UNIT, uz = z * UNIT, way = lane(ux, uz), wet = water(ux, uz);
  if ((way && way.edge < 0.5) || (wet && wet.edge < P.dry * UNIT) || Math.hypot(...tilt(ux, uz)) > P.steep || (!WILD && onFind(x, z, P.find[0]))) return false;
  return !lakes.some((inside) => inside(ux, uz)) && (WILD || !RELICS.some((o) => Math.hypot(o.x - x, o.z - z) < P.away));
}
/** เสาทั้งแนวของถนนสายหนึ่ง (ต้นหักล้มออกนอกทางเสมอ) : ต้นที่หายหรือปักไม่ได้ = null เพื่อให้สายไม่โยงข้าม */
function row([name, side, from, to], n) {
  const rng = makeRng(P.seed + n * 17), road = along(TRACKS.find((t) => t.name === name).points), out = [];
  for (let s = road.long * from, i = 0; s < road.long * to; s += span(P.gap, rng()), i++) {
    const p = road.spot(s), off = span(P.off, rng()), x = p.x - p.dz * side * off, z = p.z + p.dx * side * off, snap = rng() < P.snap, lost = rng() < P.lost, yaw = Math.atan2(-p.dx, -p.dz) + (rng() - 0.5) * 0.3 + (side < 0 ? Math.PI : 0), lean = [span(P.lean, rng() ** 1.6), rng() * Math.PI * 2];
    out.push(lost || !fits(x, z) ? null : { id: `line${n}_${i}`, node: snap && !onFind(x, z, P.find[1]) ? 'pole_snapped' : 'pole', x, z, yaw, lean });
  }
  return out;
}
/** สายของแนวหนึ่ง : คู่ที่ยืนอยู่ทั้งสองต้นยังมีสายหนึ่งหรือสองเส้น บางต้นสายขาดห้อยลงพื้น */
function strings(poles, n) {
  const rng = makeRng(P.seed + 400 + n), hung = [], cut = [], stands = (o) => o?.node === 'pole';
  poles.forEach((o, i) => {
    const next = poles[i + 1], a = Math.floor(rng() * 3), b = (a + 1 + Math.floor(rng() * 2)) % 3, two = rng() < 0.55, sag = [span(P.sag, rng()), span(P.sag, rng())], broken = rng() < P.cut, way = rng() * 6.28, run = span(P.fall, rng());
    if (!stands(o)) return;
    if (stands(next)) { hung.push([o.id, next.id, a, sag[0]]); if (two) hung.push([o.id, next.id, b, sag[1]]); }
    if (broken) cut.push([o.id, 3 - a - b, way, run]);
  });
  return { hung, cut };
}
const rows = WILD ? [] : P.lines.map(row), lines = rows.map(strings);
const [TX0, TZ0, TX1, TZ1] = VALLEY_TREES.town;
/** ในเขตเมืองหรือบนทางหลวงเก่า */
const crowded = (x, z) => !WILD && ((x > TX0 && x < TX1 && z > TZ0 && z < TZ1) || (x > ROAD.x0 && x < ROAD.x1 && Math.abs(z - ROAD.z) < ROAD.half + 1));
/** หินริมทางเป็นกลุ่มเล็ก สองข้างทุกสาย */
function rocks() {
  const rng = makeRng(R.seed + SHIFT), out = [];
  for (const { points } of TRACKS) {
    const road = along(points);
    for (let s = span(R.gap, rng()); s < road.long - 6; s += span(R.gap, rng())) {
      const p = road.spot(s), side = rng() < 0.5 ? -1 : 1, off = span(R.off, rng()), many = Math.round(span(R.group, rng()));
      for (let k = 0; k < many; k++) {
        const a = rng() * 6.28, d = k ? R.near * (0.5 + 0.5 * rng()) : 0, x = p.x - p.dz * side * off + Math.cos(a) * d, z = p.z + p.dx * side * off + Math.sin(a) * d, one = { x, z, r: span(R.size, rng() ** 1.5) / (k ? 1.5 : 1), yaw: rng() * 6.28, flat: span(R.flat, rng()), shade: rng() };
        if (fits(x, z) && !crowded(x, z)) out.push(one);
      }
    }
  }
  return out;
}
export const ROCKS = rocks();
export const POWER_POLES = rows.flat().filter(Boolean);
export const POWER_WIRES = { hung: lines.flatMap((l) => l.hung), cut: lines.flatMap((l) => l.cut) };
