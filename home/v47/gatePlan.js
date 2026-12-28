// ผังลานหน้าประตูตะวันตกของ Ravenmouth (แผนที่ A) · พิกัดเมืองจาก design/town/round5_coords.md (หน่วยเกมอยู่แล้ว)
// การเล่นตาม design/town/mapA_play.md
// พิกัดแผนที่ = พิกัดเมือง − ORIGIN · +x ตะวันออก (เข้าเมือง) · +z ใต้ · โมเดลหันหน้า +z ฐาน y=0 วางด้วย scale 1
import { RULE } from './config.js';
import { isChapter } from './ch1/mode.js';
import { dressTrees, gateField } from './gateGreen.js';
import { repel } from './townGround.js';

const ORIGIN = Object.freeze({ x: 18, z: 25 });
export const at = (X, Z) => ({ x: X - ORIGIN.x, z: Z - ORIGIN.z });
const HALF = Math.PI / 2;

export const GATE = Object.freeze({
  id: 'gate', bounds: Object.freeze({ x0: -18, x1: 18, z0: -16, z1: 16.4 }),
  start: { ...at(3.5, 25), yaw: HALF, cam: -1.35 },
  exit: { ...at(1, 25), r: 1 },
  view: { fog: [18, 40], shade: 1, haze: '#b7c4b4' },
  cam: { pitch: 0.6, dist: 13 },
});

/** ขนาดในพิกัดของโมเดล [กว้าง x, ลึก z, สูง] และสีกล่องแทนตอนยังไม่มีโมเดลใน art.bl_gate */
export const MODEL = Object.freeze({
  gate_pump: [5, 3, 1.5, '#9c6b52'], gate_nursery: [9, 6, 1.9, '#9fbfb4'], gate_seed_bed: [2.4, 1.2, 0.14, '#6e4c34'],
  gate_rail_broken: [3, 0.25, 0.3, '#8a6a55'], gate_rail_fixed: [3, 0.25, 0.3, '#8c8f8c'], gate_pen: [7, 6, 0.55, '#8d6f4a'],
  gate_ox: [0.6, 1.3, 0.75, '#6b4a36'], gate_cart: [1, 2, 0.55, '#8f6b43'], gate_tally: [6, 3, 1.5, '#a07f57'],
  gate_logs: [6, 3, 0.8, '#7d5737'], gate_saw: [7, 4, 1.8, '#8b6148'], gate_tower: [3, 3, 4.2, '#8a5140'],
  gate_wall: [4, 1.4, 1.9, '#77625a'], gate_door: [4, 1.4, 1.8, '#4f4038'], gate_wicket: [1.6, 0.5, 1.1, '#5d4a39'],
  gate_planks_broken: [3.6, 6, 0.04, '#8a6a47'], gate_planks_fixed: [3.6, 6, 0.06, '#b08a5c'], gate_sign: [0.8, 0.2, 0.9, '#c0a272'],
  gate_find_planks: [0.55, 0.3, 0.14, '#c39a63'], gate_find_scrap: [0.4, 0.4, 0.2, '#7a7f82'], gate_find_tray: [0.45, 0.3, 0.1, '#5c7a44'],
});

const prop = (key, X, Z, yaw = 0, solid = true) => ({ key, ...at(X, Z), yaw, solid });
/** ของที่เครื่องซ่อมวาดเอง (gateRigs.js) : ยังกันชนตามเดิม แต่ไม่อบรวมกับของประกอบ */
const rigged = (o) => ({ ...o, rig: true });
const BEDS = [0, 1].flatMap(i => [0, 1, 2].map(j => prop('gate_seed_bed', 26.7 + i * 2.6, 13.2 + j * 1.8)));
/** อาคารสูง : ใช้วัสดุโปร่งเมื่อบังตัวเรา */
export const BUILDINGS = Object.freeze([
  prop('gate_pump', 4, 21), prop('gate_nursery', 21, 18), prop('gate_tower', 32, 21, -HALF),
  prop('gate_saw', 22, 30.5, Math.PI), prop('gate_tally', 16, 38.5, Math.PI),
]);
/** บานประตูตะวันตก (gate_door) : แยกจากอาคารเพราะหมุนเปิดได้ (gateDoor.js) · hinge = บานพับ (ปลายใต้ของช่อง) บานยาว len วางกลางช่องตอนปิด */
export const DOOR = Object.freeze({ key: 'gate_door', ...at(32, 25), yaw: -HALF, hinge: at(32, 27), len: 4, swing: 1.35 });
export const PROPS = Object.freeze([
  prop('gate_pen', 11, 32, Math.PI),
  prop('gate_logs', 23, 38.5), prop('gate_wicket', 32, 18, -HALF, false), rigged(prop('gate_rail_broken', 15.6, 19, HALF)),
  rigged(prop('gate_planks_broken', 10, 24.7, HALF, false)), prop('gate_sign', 29.5, 23, -HALF), ...BEDS,
]);
/** ต้นกล้าส้มในแปลง (โมเดล art.crops.orange_*) · สามต้นต่อแปลง */
export const SAPLINGS = Object.freeze(BEDS.flatMap((b, k) => [-0.7, 0, 0.7].map((dx, i) => ({
  x: b.x + dx, z: b.z, y: MODEL.gate_seed_bed[2], stage: (k + i) % 3 ? 5 : 6, size: 0.34, yaw: k + i * 2.1,
}))));

/** สัตว์ใหญ่ (animals3d.js createHerd) : วัวสองตัวในคอก gate_pen · ม้าสองตัวผูกที่โล่งใต้คอก (ห่างเพิงชั่ง) · pen = กรอบรั้ว (ตัวเดินเล่นหดเข้าเองตาม ANIMALS.wander.margin) */
const room = (c, w, d) => ({ x0: c.x - w / 2, x1: c.x + w / 2, z0: c.z - d / 2, z1: c.z + d / 2 });
const PEN_ROOM = room(at(11, 32), MODEL.gate_pen[0] - 0.4, MODEL.gate_pen[1] - 0.4);
const tether = (X, Z) => room(at(X, Z), 3.4, 2.8);
export const HERD = Object.freeze([
  { kind: 'cow', coat: 'b', ...at(9.5, 33.4), yaw: 3.8, act: 'idle', pen: PEN_ROOM, seed: 7 },
  { kind: 'horse', coat: 'a', ...at(6.5, 37.4), yaw: 1.2, act: 'idle', pen: tether(6.5, 37.4), seed: 3 },
]);

/** เส้นทาง [จุด..., กว้าง] ใช้ระบายพื้น : ถนนหลัก วงรถวัว ทางเกวียนโคลน */
const line = (width, points) => ({ width, points: points.map(([X, Z]) => at(X, Z)) });
export const ROADS = Object.freeze({
  main: line(3.6, [[-12, 25], [48, 25]]),
  mud: line(3.6, [[7.4, 24.7], [12.6, 24.7]]),   // ยาวเท่าแผ่นไม้ gate_planks (6 หน่วย)
  loop: line(2.4, [[0, 25.6], [8, 25.6], [13, 24.6], [18, 26], [16, 29], [16, 32], [19, 35], [24, 35],
    [28, 32], [28, 28], [25, 24], [22, 23.8], [18, 24], [13, 23.4], [8, 24.4], [0, 24.4]]),
});

/** กำแพงซากเหล็ก (เหนือ → ใต้ z เพิ่มตลอด) · openings = ช่วง z ของประตูรั้วสวนและประตูตะวันตก */
export const WALL = Object.freeze({
  points: [[38, 9], [33, 14], [32, 18], [32, 23], [32, 27], [32, 33], [31, 38], [28, 43]].map(([X, Z]) => at(X, Z)),
  openings: [[17.2, 18.8], [23, 27]].map(([a, b]) => [a - ORIGIN.z, b - ORIGIN.z]),
  half: 0.7, piece: 4,
  dike: { h: 0.22, foot: 1.4, road: 2, ramp: 1.5 },
});
export function wallX(z) {
  const pts = WALL.points, i = Math.max(1, pts.findIndex(p => p.z >= z));
  const a = pts[i - 1], b = z > pts.at(-1).z ? a : pts[i];
  const t = b.z === a.z ? 0 : Math.min(1, Math.max(0, (z - a.z) / (b.z - a.z)));
  return a.x + (b.x - a.x) * t;
}

/** ประตูตะวันตกเปิดให้เดินเข้าเมืองได้หลังซ่อมทางเกวียนแล้ว (ก่อนนั้นกำแพงกันไว้) · บทที่ 1 เริ่มในเมือง ประตูเปิดอยู่แล้ว */
export const gateOpen = g => isChapter(g) || !!g.mach?.gate_road?.on;
/** ประตูข้ามแผนที่ (doorRules.js) · opened = ข้อความตอนเปิดครั้งแรก (design/town/mapB_play.md ข้อ 8) */
export const DOORS = Object.freeze([{
  to: 'market', ...at(32.4, 25), r: 1.1, label: 'เข้าตลาด Ravenmouth', caption: 'เดินผ่านประตูตะวันตกเข้าตลาด Ravenmouth…', when: gateOpen,
  opened: '«คนในเมืองได้ยินเสียงตอกไม้ซ่อมทางเกวียนจึงปลดโซ่เปิดประตูตะวันตกให้ — บานเหล็กแง้มออกพอให้เดินเข้าไปที่ตลาด Bell Cross ได้แล้ว»',
}]);
/** จุดเกิดเมื่อเดินกลับมาจากตลาด : ด้านในประตู หันเข้าลาน */
export const ARRIVE = Object.freeze({ market: Object.freeze({ ...at(30.6, 25), yaw: -HALF, cam: 1.35 }) });

/** ของที่แตะแล้วได้แค่ข้อความ */
const look = (X, Z, r, label, say) => ({ ...at(X, Z), r, label, say });
export const LOOKS = Object.freeze([
  { ...look(32, 25, 0.6, 'ตรวจประตูตะวันตก', 'บานเหล็กคล้องโซ่จากด้านใน เสียงลมลอดช่องประตู — เมืองยังไม่เปิดให้เข้าไปตอนนี้'), when: g => !gateOpen(g) },
  look(32, 21, 1.5, 'ดูหอยาม', 'หอยามเหล็กสนิมเขรอะ ไม่มีคนเฝ้า แต่ยังมีตะเกียงแขวนค้างอยู่ข้างบน'),
  look(29.5, 23, 0.5, 'อ่านป้าย', '«Ravenmouth — เกวียนซุงวนลานใต้ · รับถาดกล้าที่ช่องเหนือ · นอกเวลาปิดประตู»'),
  look(32, 18, 0.6, 'ลองผลักรั้วสวน', 'ประตูรั้วเล็กไปไร่ในกำแพงถูกล็อกไม้ขัดจากด้านใน'),
]);

const find = (X, Z, item, n, label, o) => ({ item, n, label, anim: 'gather', tool: null, ms: 1100, r: 0.4, yaw: 0, ...at(X, Z), ...o });
export const FINDS = Object.freeze([
  find(7.2, 21.2, 'scrap', 2, 'เก็บเศษเหล็ก', { look: 'gate_find_scrap' }),
  find(11.5, 16.5, 'resin', 2, 'กรีดยางสน', { anim: 'chop', ms: 1600 }),
  find(15.2, 18, 'fiber', 3, 'เก็บหญ้าแห้ง', { anim: 'pick' }),
  find(22, 22, 'beanSeed', 3, 'ค้นถาดเพาะชำ', { look: 'gate_find_tray', say: 'เมล็ดถั่วในถาดยังแห้งดี เอาไปปลูกที่ฟาร์มได้' }),
  find(27.5, 18.8, 'orange', 2, 'เก็บส้มจากถาด', { anim: 'pick', look: 'gate_find_tray', say: 'ส้มลูกเล็กแต่ยังกินรองท้องได้' }),
  find(24.5, 33.4, 'plank', 2, 'เก็บไม้กระดาน', { look: 'gate_find_planks', yaw: 0.5, say: 'ไม้กระดานไสเรียบแล้ว น่าจะเอาไปปูทางโคลนได้' }),
  find(23.5, 36.2, 'wood', 2, 'ขนท่อนไม้', { look: 'gate_find_planks', yaw: 1.4 }),
  find(17.5, 36.2, 'scrap', 1, 'งัดเหล็กตาชั่ง', { anim: 'hammer', tool: 'tool_hammer', ms: 1400, look: 'gate_find_scrap' }),
  find(11, 35.8, 'fiber', 3, 'เก็บฟางแห้ง', { anim: 'pick' }),
]);

/** จุดซ่อม (MACHINE ใน config.js) · ตำแหน่งตรงกับโมเดล rigged ใน PROPS */
export const MACHINES = Object.freeze({
  gate_road: Object.freeze({ ...at(10, 24.7), yaw: HALF, r: 1 }),
  gate_rail: Object.freeze({ ...at(15.6, 19), yaw: HALF, r: 0.8 }),
});
/** ทางโคลนช่วง x 7–19 : ล้อและเท้าจม หน่วงความเร็วจนกว่าจะปูไม้ (หน่วงจากพื้นเท่านั้น) */
const MUD = Object.freeze({ x0: at(7, 0).x, x1: at(13, 0).x, z: at(0, 24.7).z, half: 1.8 });
export function slow(x, z, g) {
  const stuck = !g.mach.gate_road.on && x >= MUD.x0 && x <= MUD.x1 && Math.abs(z - MUD.z) <= MUD.half;
  return stuck ? RULE.weedSlow : 1;
}

const clamp01 = v => Math.min(1, Math.max(0, v));
/** พื้นราบในลาน เนินอ่อนนอกขอบ และคันดินใต้แนวกำแพง */
export function height(x, z) {
  const { x0, z0, z1 } = GATE.bounds, D = WALL.dike;
  const out = Math.min(6, Math.max(0, x0 - x, z0 - z, z - z1));
  const hill = out * out * 0.035 * (1 + 0.25 * Math.sin(x * 0.5 + z * 0.3));
  const across = clamp01(1 - (Math.abs(x - wallX(z)) - WALL.half) / D.foot);
  return hill + D.h * across * clamp01((Math.abs(z) - D.road) / D.ramp);
}

/** กล่องกันชนในแกนโลก */
export function box(o) {
  const [w, d] = MODEL[o.key], c = Math.abs(Math.cos(o.yaw)), s = Math.abs(Math.sin(o.yaw));
  return { x: o.x, z: o.z, w: w * c + d * s, d: w * s + d * c };
}
/** คอกวัว : รั้วรอบหนา PEN.t เว้นช่องเปิดกว้าง PEN.gap ด้านตะวันออก (แกนโลก) */
const PEN = Object.freeze({ t: 0.2, gap: 2 });
function fence(o) {
  const { x, z, w, d } = box(o), { t, gap } = PEN, side = (d - gap) / 2, east = x + (w - t) / 2;
  return [
    { x, z: z - (d - t) / 2, w, d: t }, { x, z: z + (d - t) / 2, w, d: t }, { x: x - (w - t) / 2, z, w: t, d },
    { x: east, z: z - (d - side) / 2, w: t, d: side }, { x: east, z: z + (d - side) / 2, w: t, d: side },
  ];
}
export const solids = () => [...BUILDINGS, ...PROPS].filter(o => o.solid)
  .flatMap(o => (o.key === 'gate_pen' ? fence(o) : [box(o)]));

const noise = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
/** ต้นสนได้เฉพาะรอบนอกลาน (ฝั่งนอกกำแพง) ไม่ทับถนน */
function wild(x, z) {
  const { x0, z0, z1 } = GATE.bounds;
  if (x > wallX(z) - 3 || Math.abs(z) < (x < x0 + 6 ? 7 : 4)) return false;   // ปากทางตะวันตกเปิดกว้าง ไม่ให้สนบังกล้อง
  return x < x0 + 2.5 || z < z0 + 2.5 || z > z1 - 1;
}
function pines() {
  // ต้นที่มียางให้กรีดยืนตรงจุดเก็บ เหมือนแผนที่โรงสี
  const trees = FINDS.filter(f => f.item === 'resin').map(({ x, z }) => ({ x, z, size: 4.6 })), list = solids();
  const near = (x, z) => list.some(b => Math.abs(x - b.x) < b.w / 2 + 1.2 && Math.abs(z - b.z) < b.d / 2 + 1.2);
  for (let i = 0; i < 700; i++) {
    const x = noise(i, 5) * 56 - 30, z = noise(9, i) * 56 - 28;
    if (!wild(x, z) || near(x, z) || trees.some(t => Math.hypot(x - t.x, z - t.z) < 1.7)) continue;
    trees.push({ x, z, size: 3.2 + 2 * noise(i, 1) });
  }
  return dressTrees(trees);
}
export function make(g) {
  const trees = pines(), { x0, x1, z0, z1 } = GATE.bounds, [gapA, gapB] = WALL.openings[1];
  const walls = [...solids(), ...trees.map(t => ({ ...t, w: 0.36, d: 0.36 }))];
  const blocks = r => (p, from) => {
    for (const b of walls) repel(p, b, r);
    p.z = Math.max(z0 + r, Math.min(z1 - r, p.z));
    p.x = Math.max(x0 + r, Math.min(x1 - r, p.x));
    const line = wallX(p.z) - WALL.half - r;
    if (p.x <= line) return;
    if (!g || !gateOpen(g)) { p.x = line; return; }
    // ประตูเปิด : ช่องกว้าง z gapA–gapB ผ่านกำแพงได้ · อยู่ในช่องแล้วออกข้างไม่ได้
    if (from?.x > line || (p.z > gapA + r && p.z < gapB - r)) p.z = Math.min(gapB - r, Math.max(gapA + r, p.z));
    else p.x = line;
  };
  const field = gateField({ roads: ROADS, solids: solids(), pens: HERD.map((h) => h.pen), trees, height, wallX, mapId: GATE.id });
  return { id: GATE.id, field, start: GATE.start, exit: GATE.exit, doors: DOORS, arrive: ARRIVE, machines: MACHINES, finds: FINDS, looks: LOOKS, height, slow, trees, blocks, bounds: GATE.bounds, roads: ROADS, keep: HERD.map((h) => h.pen) };   // bounds roads keep = เขต ทาง และที่สัตว์เดิน (วางของไม่ได้ : ch1/placeRules.js)
}
