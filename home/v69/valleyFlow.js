// valleyFlow.js — แผ่นน้ำไหลทั้งแผนที่รวมเป็นรูปเดียว (วาดครั้งเดียว) : ลำธาร น้ำตก แม่น้ำ รางน้ำล้น ลำพุ่งจากเขื่อน · ตัวเลขจาก waterHydro.js
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { UNIT, VALLEY_DAM as DAM } from './configValley.js';
import { FLOW, ROUGH, SPILL as S, STREAM_FLOW } from './configWater.js';
import { LAKES, RIVER, STREAMS, WILD_FLOW, landY } from './valleyLand.js';
import { chuteSpeed, jet, route, weir, whiteFrom } from './waterHydro.js';

const metres = (p) => ({ x: p.x / UNIT, z: p.z / UNIT, y: p.y / UNIT, half: p.half / UNIT }), COLS = FLOW.cols;
const across = Array.from({ length: COLS }, (_, i) => -1 + 2 * i / (COLS - 1));

/** ต่อแถว rows = [{ at(side) → [x, y, z] หน่วยเกม, wide ม., tau, white, hole, d }] ลงรูปรวม · aFlow = [ขวาง ม., เวลาเดินทาง, ฟอง, ขาด] · aBody = [ขวาง −1..1, ลึก ม.] */
function strip(out, rows) {
  rows.forEach((r, i) => {
    const first = out.pos.length / 3;
    for (const s of across) { out.pos.push(...r.at(s)); out.flow.push(s * r.wide, r.tau, r.white, r.hole ?? 0); out.body.push(s, r.d); }
    if (i) for (let k = 0; k < COLS - 1; k++) { const a = first - COLS + k, b = first + k; out.idx.push(a, a + 1, b, a + 1, b + 1, b); }
  });
}
/** ลำน้ำสายหนึ่ง : ผิวน้ำไม่จมใต้ท้องร่อง ส่วนน้ำตกกว้างเท่าลำจริง */
function run(out, points, Q, rough, kind) {
  const rows = route(points.map(metres), Q, rough, FLOW), falls = [];
  const wet = (p) => p && (p.falling || p.foot > 0), calm = (i) => { for (let k = 0; k < FLOW.ease; k++) if (wet(rows[i - k]) || wet(rows[i + k])) return k / FLOW.ease; return 1; };   // เลยขอบน้อยลงเมื่อใกล้น้ำตก
  strip(out, rows.map((p, i) => {
    const a = rows[Math.max(0, i - 1)], b = rows[Math.min(rows.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
    const wide = p.half + FLOW.over[kind] / UNIT * calm(i), y = p.y * UNIT - FLOW.drop[kind];
    if (p.foot > 1.5) falls.push({ x: p.x * UNIT, y, z: p.z * UNIT, wide: 2 * p.half, tall: p.foot, v: p.v, nx, nz });
    return { wide, tau: p.tau, white: p.white, d: p.falling ? 0.3 : p.d, hole: p.falling ? 0.22 : 0, at(s) {
      const x = (p.x + nx * wide * s) * UNIT, z = (p.z + nz * wide * s) * UNIT;
      return [x, kind === 'stream' && Math.abs(s) <= 0.5 ? Math.max(y, landY(x, z) + 0.05) : y, z];
    } };
  }));
  return falls;
}
const turn = DAM.turn * Math.PI / 180, cosT = Math.cos(turn), sinT = Math.sin(turn);
/** พิกัดโมเดลเขื่อน (เมตร) → หน่วยเกม */
const fromDam = (x, y, z) => [(DAM.x + x * cosT + z * sinT) * UNIT, (DAM.y + y) * UNIT, (DAM.z - x * sinT + z * cosT) * UNIT];

/** รางน้ำล้นหนึ่งช่อง + ลำพุ่ง → จุดตก */
function bay(out, x0, x1) {
  const q = weir(S.weir, S.head), mid = (x0 + x1) / 2, half = (x1 - x0) / 2, toeY = S.apronY - DAM.y, zOf = (y) => S.crest - S.slope * y - S.recess, sin = 1 / Math.hypot(1, S.slope), white0 = whiteFrom(q, sin, S.grain);
  const path = [[S.gate, S.sill], [zOf(S.sill), S.sill]];
  for (let i = 1; i <= S.rows; i++) { const y = S.sill + (toeY - S.sill) * i / S.rows; path.push([zOf(y), y]); }
  path.push([zOf(toeY) + S.apron, toeY]);
  let tau = 0, run = 0, v = 0;
  const rows = path.map(([z, y], i) => {
    const ds = i ? Math.hypot(z - path[i - 1][0], y - path[i - 1][1]) : 0, before = v;
    run += ds; v = Math.max(2, chuteSpeed(S.sill + S.head - y, S.keep)); if (i) tau += ds / ((v + before) / 2);
    return { wide: half, tau, white: 0.18 + 0.72 * (1 - Math.exp(-Math.max(0, run - white0 * 0.5) / white0)), d: q / v, at: (s) => fromDam(mid + half * s, y + S.lift, z + S.lift * 0.6) };
  });
  strip(out, rows);
  const lip = zOf(toeY) + S.apron, pool = LAKES[1].y / UNIT - DAM.y; let end = null;
  for (const [k, more] of S.layers) {
    const arc = jet(v * k, S.angle + more, toeY - pool, S.rows);
    strip(out, arc.map((p) => ({ wide: half * (1 + S.spread * p.k), tau: tau + p.t, white: 0.85 + 0.15 * p.k, hole: 0.1 + 0.42 * p.k * p.k, d: 0.4, at: (s) => fromDam(mid + half * (1 + S.spread * p.k) * s, toeY + S.lift + p.y * (1 - 0.06 * s * s), lip + p.out) })));
    end ??= { z: lip + arc.at(-1).out, v: v * k };
  }
  const [x, y, z] = fromDam(mid, pool, end.z);
  return { x, y, z, wide: 2 * half, tall: 14, v: end.v, nx: cosT, nz: -sinT, dam: true };
}
/** → { geometry, falls จุดตกทุกแห่ง, boil กลางจุดตกของเขื่อน, Q อัตราไหลเขื่อน } */
export function valleyFlow() {
  const out = { pos: [], flow: [], body: [], idx: [] }, clear = (2 * S.half - (S.bays + 1) * S.pier) / S.bays, Q = weir(S.weir, S.head) * clear * S.bays;
  const falls = STREAMS.flatMap((points, i) => run(out, points, (WILD_FLOW?.streams ?? STREAM_FLOW)[i], ROUGH.stream, 'stream'));
  run(out, RIVER, WILD_FLOW?.river ?? Q, ROUGH.river, 'river');
  const jets = Array.from({ length: WILD_FLOW ? 0 : S.bays }, (_, i) => { const x = -S.half + S.pier + i * (clear + S.pier); return bay(out, x, x + clear); });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(out.pos, 3)); geometry.setAttribute('aFlow', new Float32BufferAttribute(out.flow, 4)); geometry.setAttribute('aBody', new Float32BufferAttribute(out.body, 2));
  geometry.setIndex(out.idx); geometry.computeVertexNormals();
  return { geometry, falls: [...falls, ...jets], boil: jets[1], Q };
}
