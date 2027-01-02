// valleyPlan.js — ผังแผนที่ใหญ่ขั้นแรก : จุดเกิด ม้า สิ่งกีดขวางของเมือง น้ำ ที่ชัน และทาง · ตรรกะล้วน
import { TOWN_AT, UNIT, VALLEY, VALLEY_DAM as DAM, VALLEY_BRIDGE as B, VALLEY_CLAY, VALLEY_LANE as LANE, VALLEY_STARTS, VALLEY_STREETS, VALLEY_WALK as WALK } from './configValley.js';
import * as gate from './gatePlan.js';
import { MARKET_DECOR, MARKET_DECOR_BOX } from './configMarketYard.js';
import * as market from './marketPlan.js';
import { repel } from './townGround.js';
import { FRAME, LAKES, RIVER, STREAMS, TRACKS, WILD, WILD_START, landY, lineIndex, shoreIndex, tilt } from './valleyLand.js';
import { onPier, pierY } from './valleyPlaces.js';
import { RELIC_SOLIDS } from './valleyRelics.js';

const ZERO = gate.at(0, 0), MZERO = market.at(0, 0);
/** จุดของผังลานหน้าประตู / ตลาด → แผนที่ใหญ่ */
export const fromGate = (o) => ({ ...o, x: o.x - ZERO.x + TOWN_AT.x, z: o.z - ZERO.z + TOWN_AT.z });
export const fromMarket = (o) => ({ ...o, x: o.x - MZERO.x + TOWN_AT.x, z: o.z - MZERO.z + TOWN_AT.z });
export const fromTown = (X, Z) => ({ x: X + TOWN_AT.x, z: Z + TOWN_AT.z });
export const toMarket = (x, z) => [x - TOWN_AT.x + MZERO.x, z - TOWN_AT.z + MZERO.z];

/* ---------- ทาง ---------- */
const street = (move) => (r) => ({ half: r.width / 2, points: r.points.map(move) });
const tracks = TRACKS.map((t) => ({ half: LANE.half, points: t.points }));
export const LANES = WILD ? tracks : [
  ...tracks,
  ...[gate.ROADS.main, gate.ROADS.loop].map(street(fromGate)), ...Object.values(market.ROADS).map(street(fromMarket)),
  ...VALLEY_STREETS.map(([w, ...pts]) => ({ half: w / 2, points: pts.map(([X, Z]) => fromTown(X, Z)) })),
];
export const laneAt = lineIndex(LANES, LANE.span, LANE.bin);
export const waterAt = lineIndex([{ points: RIVER }, ...STREAMS.map((points) => ({ points }))], LANE.span, LANE.bin);

/* ---------- สะพานและความสูง ---------- */
const deck = (() => { const a = fromTown(B.x, B.z0), b = fromTown(B.x, B.z1); return { x: a.x, z0: a.z, z1: b.z, y0: landY(a.x, a.z), y1: landY(b.x, b.z) }; })();
export const DECK = Object.freeze(deck);
const onBridge = (x, z) => !WILD && Math.abs(x - deck.x) <= B.half && z >= deck.z0 && z <= deck.z1;
/** บนสะพานไม้หรือทางไม้ในอ่าง */
export const onDeck = (x, z) => onBridge(x, z) || onPier(x, z);
export const deckY = (z) => deck.y0 + (deck.y1 - deck.y0) * (z - deck.z0) / (deck.z1 - deck.z0) + B.thick;
export const height = (x, z) => (onPier(x, z) ? pierY(x) : onBridge(x, z) ? Math.max(deckY(z), landY(x, z)) : landY(x, z));

/* ---------- สิ่งกีดขวางของเมือง ---------- */
const WALL_STEP = 1.2;
function wallBoxes() {
  return market.WALL_LINES.flatMap((line) => line.slice(1).flatMap((c, i) => {
    const a = line[i], n = Math.max(1, Math.round(Math.hypot(c.x - a.x, c.z - a.z) / WALL_STEP));
    return Array.from({ length: n }, (_, k) => fromMarket({ x: a.x + (c.x - a.x) * (k + 0.5) / n, z: a.z + (c.z - a.z) * (k + 0.5) / n, w: market.WALL.thick, d: market.WALL.thick }));
  }));
}
function decorBoxes() {
  return MARKET_DECOR.map(([node, x, z, , yaw, size]) => {
    const [w, d] = MARKET_DECOR_BOX[node], c = Math.abs(Math.cos(yaw)) * size, s = Math.abs(Math.sin(yaw)) * size;
    return fromMarket({ x, z, w: w * c + d * s, d: w * s + d * c });
  });
}
export const BOXES = WILD ? [] : [
  ...gate.solids().map(fromGate), ...market.solids().map(fromMarket), ...wallBoxes(), ...decorBoxes(),
  ...VALLEY_CLAY.filter((c) => !c[6]).map(([, X, Z, w, d]) => ({ ...fromTown(X, Z), w, d })),
];
const CELL = 8;
/** กล่องแบ่งตามช่อง : แต่ละก้าวตรวจเฉพาะช่องที่ตัวเรายืน */
function boxIndex(boxes, margin) {
  const bins = new Map(), of = (v) => Math.floor(v / CELL);
  for (const b of boxes) for (let i = of(b.x - b.w / 2 - margin); i <= of(b.x + b.w / 2 + margin); i++) for (let j = of(b.z - b.d / 2 - margin); j <= of(b.z + b.d / 2 + margin); j++) {
    const id = `${i},${j}`; if (!bins.has(id)) bins.set(id, []);
    bins.get(id).push(b);
  }
  return (p) => bins.get(`${of(p.x)},${of(p.z)}`) ?? [];
}
const nearBoxes = boxIndex(BOXES, 1);
let nearTrees = () => [];
/** ในรอยอาคารไหม (หญ้าไม่ขึ้น) */
const nearFloors = boxIndex(WILD ? [] : [...BOXES, ...market.BUILDINGS.map(market.box).map(fromMarket)], 1);   // ร้านเจฟชนเฉพาะผนัง แต่พื้นร้านไม่มีหญ้า
export const built = (x, z) => nearFloors({ x, z }).some((b) => Math.abs(x - b.x) < b.w / 2 + 0.1 && Math.abs(z - b.z) < b.d / 2 + 0.1);

const turn = -DAM.turn * Math.PI / 180, cosT = Math.cos(turn), sinT = Math.sin(turn);
/** บนคอนกรีตของเขื่อนไหม : สันกว้าง crest หน้าท้ายน้ำลาดลงตาม lean */
export function onDam(x, z) {
  if (WILD) return false;
  const dx = x / UNIT - DAM.x, dz = z / UNIT - DAM.z, along = dx * cosT + dz * sinT, down = dz * cosT - dx * sinT;
  return Math.abs(along) < DAM.half && down > -DAM.crest && down < DAM.crest + DAM.lean * Math.max(0, DAM.y - landY(x, z) / UNIT);
}

/* ---------- เดินได้ไหม ---------- */
const lakeBox = LAKES.map((l) => ({ l, inside: shoreIndex(l.pts), x0: Math.min(...l.pts.map((p) => p.x)), x1: Math.max(...l.pts.map((p) => p.x)), z0: Math.min(...l.pts.map((p) => p.z)), z1: Math.max(...l.pts.map((p) => p.z)) }));
/** ระดับผิวน้ำตรงจุดนี้ · ไม่มีน้ำ = -Infinity */
export function waterY(x, z) {
  const lake = lakeBox.find((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.inside(x, z));
  if (lake) return lake.l.y;
  const w = waterAt(x, z); return w && w.edge < 0 ? w.y : -Infinity;
}
const deep = (x, z) => !onDeck(x, z) && waterY(x, z) - landY(x, z) > WALK.wade;
const onRoad = (x, z) => { const l = laneAt(x, z); return !!l && l.edge < WALK.road; };
/** ชันเกินปีน : วัดตามทิศที่ก้าวไป เฉพาะขาขึ้น · บนทางเดินได้เสมอ */
function cliff(from, x, z) {
  const dx = x - from.x, dz = z - from.z, l = Math.hypot(dx, dz);
  if (l < 1e-6 || onRoad(x, z)) return false;
  const k = WALK.probe / l;
  return height(from.x + dx * k, from.z + dz * k) - height(from.x, from.z) > WALK.steep * WALK.probe;
}
export const shut = (from, x, z) => (deep(x, z) && !deep(from.x, from.z)) || cliff(from, x, z);
/** ดันตัวเราออกจากลำต้นทรงกลม */
function trunk(p, t, r) {
  const dx = p.x - t.x, dz = p.z - t.z, d = Math.hypot(dx, dz), gap = t.r + r;
  if (d < gap) { p.x = t.x + dx / (d || 1) * gap; p.z = t.z + (d ? dz / d : 1) * gap; }
}
function blocks(r) {
  const e = WALK.edge, keep = (v, a, b) => Math.max(a + e, Math.min(b - e, v));
  return (p, from) => {
    for (const b of nearBoxes(p)) repel(p, b, r);
    for (const t of nearTrees(p)) trunk(p, t, r);
    p.x = keep(p.x, FRAME.x0, FRAME.x1); p.z = keep(p.z, FRAME.z0, FRAME.z1);
    if (!from || !shut(from, p.x, p.z)) return;
    if (!shut(from, p.x, from.z)) p.z = from.z;             // ไถลไปตามขอบ
    else if (!shut(from, from.x, p.z)) p.x = from.x;
    else { p.x = from.x; p.z = from.z; }
  };
}
/** ขึ้นหรือลงที่ชันเดินช้าลง */
function slow(x, z) {
  if (onDeck(x, z)) return 1;
  const [a, b, k] = WALK.slow, [gx, gz] = tilt(x, z), t = Math.max(0, Math.min(1, (Math.hypot(gx, gz) - a) / (b - a)));
  return 1 - (1 - k) * t;
}
/** จุดเริ่มจากลิงก์ ?at= */
function startAt() {
  const id = new URLSearchParams(globalThis.location?.search ?? '').get('at'), s = WILD_START ?? VALLEY_STARTS[id] ?? VALLEY_STARTS.town;
  return { ...s, x: s.x * UNIT, z: s.z * UNIT };
}
/** ม้ายืนเฉียงหน้าตัวเรา ให้เห็นในจอตั้งแต่เปิด */
function horseAt({ x, z, cam, yaw }) {
  const { ahead, side } = VALLEY.horseGap, s = Math.sin(cam), c = Math.cos(cam);
  return { x: x - s * ahead + c * side, z: z - c * ahead - s * side, yaw };
}
/** woods = ต้นไม้จาก valleyWoods.js (growWoods) */
export function make(woods = []) {
  nearTrees = boxIndex([...woods.filter((t) => t.r), ...RELIC_SOLIDS].map((t) => ({ ...t, w: Math.max(1, t.r * 2), d: Math.max(1, t.r * 2) })), 0.5);
  const start = startAt(), standAt = (p) => (p && p.x > FRAME.x0 && p.x < FRAME.x1 && p.z > FRAME.z0 && p.z < FRAME.z1 && !deep(p.x, p.z) ? p : start);
  return { id: VALLEY.id, start, height, slow, standAt, blocks, finds: [], machines: {}, trees: [], woods, horse: horseAt(start), planks: onDeck, wade: (x, z) => !onDeck(x, z) && waterY(x, z) > landY(x, z), grassy: (x, z) => !onRoad(x, z) };   // planks wade grassy = พื้นใต้เท้าสำหรับเสียงก้าว (sounds/stepRules.js)
}
