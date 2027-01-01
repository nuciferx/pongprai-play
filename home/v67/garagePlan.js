// garagePlan.js — ผังปั๊มน้ำมันเก่าริมทางหลวง : ค่าคงที่ของแผนที่ (ที่เดียว) ความสูง ถนน ลาน ของที่ค้นได้ เครื่องปั่นไฟ · ไม่รู้จักภาพ
// เขียนเป็นเมตรจริงใน MET แล้วคูณ M = 0.46 (หน่วยเกมต่อเมตร คน 1.75 ม. = 0.805 หน่วย) · ขนาดอาคารต้องตรงกับ tools/art/blender/garage_layout.py
import { ramp, soft } from 'quad/relief.js';
import { garageBlocks } from './garageBlocks.js';

export const M = 0.46;
const KEEP = new Set(['yaw', 'color', 'key', 's']);
/** คูณทุกตัวเลขใน o ด้วย M (ยกเว้นคีย์มุม/สี/ขนาดต้นไม้) */
const sc = (o, k = '') => (typeof o === 'number' ? (KEEP.has(k) ? o : o * M) : typeof o !== 'object' ? o : Array.isArray(o) ? Object.freeze(o.map((v) => sc(v))) : Object.freeze(Object.fromEntries(Object.entries(o).map(([key, v]) => [key, sc(v, key)]))));

/* ---------- ผังเป็นเมตร (−x = ทางกลับฟาร์ม · +z = ฝั่งถนน) ---------- */
const MET = {
  lot: { west: -30, east: 28, north: -24, south: 19 },
  /** ทางหลวงสองเลนกว้าง 7 ม. โค้งนิด ๆ · เส้นประยาว 3 เว้น 9 */
  road: { z: 11, half: 3.5, bend: 0.8, dash: 3, gap: 9, line: 0.12 },
  pad: { x0: -22, x1: 24, z0: -14, z1: 6.5, slab: 4 },
  /** หลังคาปั๊มบนเสา 4 ต้น (เสาเทียบกลางหลังคา) */
  canopy: { x: 0, z: -1, w: 12, d: 8, h: 4.5, posts: [[-4.2, -2.2], [4.2, -2.2], [-4.2, 2.2], [4.2, 2.2]] },
  islands: [{ x: -1.8, z: -1.3 }, { x: 1.8, z: -1.3 }],
  island: { w: 1.2, d: 3.4 },
  /** อู่ 2 ช่อง หน้าหัน +z · ช่องขวาประตูม้วนปิด */
  garage: { x: 12.5, z: -9, w: 9.6, d: 7.4, wall: 0.25, bays: [-2.35, 2.35], bayW: 3.2 },
  lift: { x: 10.15, z: -9.3, rise: 0.7, len: 4.2, w: 1.75 },
  /** ร้านค้า : ประตูกระจกคู่ช่วง door (เทียบกลางร้าน) หน้าต่างแตกซ้าย */
  shop: { x: -12.5, z: -8.5, w: 6.4, d: 5, wall: 0.2, door: [0.7, 2.5], shelfD: 0.45 },
  sign: { x: -8, z: 6.2 },
  light: { x: 5, z: 7.2 },
  wrecks: [{ key: 'sedan_wreck', x: -19, z: 1.5, yaw: 0.4, len: 4.2, w: 1.75 }, { key: 'pickup_wreck', x: 19.5, z: 1, yaw: -1.25, len: 5, w: 1.85 }],
  tires: { x: 20.5, z: -3.5, r: 0.95 },
  drums: { x: 19, z: -10.5 },
  drumDown: { x: 5.8, z: -11.5, yaw: 0.5 },
  rack: { x: 6.4, z: -5.6, yaw: 0 },
  air: { x: -8.2, z: -5.2, yaw: 0 },
  barriers: [{ x: 24.6, z: 3.8, yaw: 1.57 }, { x: 24.4, z: 1.5, yaw: 1.4 }, { x: -22.6, z: 4.4, yaw: 1.75 }],
  /** เครื่องปั่นไฟใต้ชายหลังคา ห่างเสาหน้าขวา GEN_TO_POST (1.8, −1.4) ม. */
  gen: { x: 2.4, z: 2.6, yaw: 0, r: 0.75, w: 1.6, d: 0.9 },
  start: { x: -4, z: 8.6 },
};
export const LOT = sc(MET.lot), ROAD = sc(MET.road), PAD = sc(MET.pad), CANOPY = sc(MET.canopy), ISLANDS = sc(MET.islands), ISLAND = sc(MET.island);
export const GARAGE = sc(MET.garage), LIFT = sc(MET.lift), SHOP = sc(MET.shop), SIGN = sc(MET.sign), LIGHT = sc(MET.light), WRECKS = sc(MET.wrecks);
export const TIRES = sc(MET.tires), DRUMS = sc(MET.drums), DRUM_DOWN = sc(MET.drumDown), RACK = sc(MET.rack), AIR = sc(MET.air), BARRIERS = sc(MET.barriers), GEN = sc(MET.gen);
/** ต้นไม้ที่ขึ้นรอบ ๆ : [x, z (เมตร→หน่วย), ขนาด s] */
export const TREES = Object.freeze([
  [-26, -18, 1.3], [-20, -19.5, 1.1], [-26, -10, 1.4], [-9, -19, 1.2], [3, -18.5, 1.35], [10, -18, 1], [25, -17, 1.4], [26, -5, 1.1],
  [-27.5, -2, 1.2], [-27, 5, 1], [-24, 16.5, 1.2], [-10, 17, 1.1], [6, 17.5, 1.3], [17, 16.5, 1.1], [25, 16, 1], [-2, -16.5, 0.8], [22.5, -14.5, 0.9], [-18, -15, 0.9],
].map(([x, z, s]) => Object.freeze([x * M, z * M, s])));

/** กลางถนนที่ x */
export const roadZ = (x) => ROAD.z + ROAD.bend * Math.sin(x * 0.24);
/** ระยะออกนอกกรอบสี่เหลี่ยม (ติดลบ = อยู่ใน) */
const outBox = (x, z, b) => Math.max(b.x0 - x, x - b.x1, b.z0 - z, z - b.z1);
export const onRoad = (x, z) => Math.abs(z - roadZ(x)) - ROAD.half;
export const onPad = (x, z) => outBox(x, z, PAD);
/** จุดบนรถ : lx ไปข้าง lz ไปหน้ารถ (หน่วยเกม) */
export function onCar(c, lx, lz) {
  const co = Math.cos(c.yaw), s = Math.sin(c.yaw);
  return { x: c.x + lx * co + lz * s, z: c.z - lx * s + lz * co };
}

/** ความสูงพื้น : ถนนกับลานราบ หญ้ารอบ ๆ เป็นลอนนิด ๆ ขอบแผนที่เป็นคันดินทึบ (เว้นทางถนน) */
export function height(x, z) {
  const flat = Math.max(ramp(0.6, 0, onRoad(x, z)), ramp(0.5, 0, onPad(x, z)));
  const edge = Math.max(ramp(LOT.north + 2.5, LOT.north - 1, z), ramp(LOT.south - 2.5, LOT.south + 1, z), ramp(LOT.east - 2, LOT.east + 2, x), ramp(LOT.west + 2, LOT.west - 2, x));
  const keep = ramp(0.4, 1.6, onRoad(x, z));
  return (1 - flat) * (0.06 + 0.2 * soft(x * 0.3, z * 0.3, 4)) + edge * keep * 1.6 - 0.03 * ramp(0.3, -0.4, onRoad(x, z));
}

/** ของที่ค้นได้ (เก็บได้ครั้งเดียว) · look = ภาพที่ garageSite วาด (ชิ้นใน bl_garage) · ระยะเป็นหน่วยเกม */
function findList() {
  const [A, B] = WRECKS, I = ISLANDS[0], S = SHOP, m = (v) => v * M;
  return [
    { item: 'valve', n: 1, x: S.x + m(0.3), z: S.z - S.d / 2 + m(1.0), r: m(0.35), label: 'ค้นชั้นในร้าน', anim: 'gather', tool: null, ms: 1600, look: 'valve', say: 'เจอวาล์วน้ำในลังอะไหล่หน้าชั้น เอาไปใส่เครื่องสูบน้ำที่ฟาร์มได้' },
    { item: 'alternator', n: 1, x: LIFT.x + m(0.3), z: LIFT.z + LIFT.len / 2 + m(0.55), r: m(0.4), label: 'ถอดไดชาร์จ', anim: 'hammer', tool: 'tool_crowbar', ms: 2400, crowbar: true, look: 'alternator', say: 'ไดชาร์จรถยังดีอยู่ หมุนแรง ๆ มันก็คือเครื่องปั่นไฟดี ๆ ตัวหนึ่ง' },
    { item: 'rubber', n: 2, x: TIRES.x - m(0.3), z: TIRES.z + m(1.0), r: m(0.5), label: 'ตัดยางใน', anim: 'craft', tool: null, ms: 1500, look: 'tube' },
    { item: 'scrap', n: 2, ...onCar(A, -m(1.25), m(0.1)), r: m(0.4), label: 'งัดแผ่นเหล็กจากซากรถ', anim: 'pull', tool: null, ms: 1400, look: 'panel', yaw: A.yaw },
    { item: 'scrap', n: 2, x: I.x - m(0.95), z: I.z + m(0.1), r: m(0.4), label: 'แกะฝาตู้จ่ายน้ำมัน', anim: 'pull', tool: null, ms: 1400, look: 'cover' },
    { item: 'copper_wire', n: 1, ...onCar(A, 0, A.len / 2 + m(0.2)), r: m(0.4), label: 'แกะสายไฟ', anim: 'craft', tool: null, ms: 1500, look: 'wire', yaw: A.yaw },
    { item: 'copper_wire', n: 1, ...onCar(B, 0, B.len / 2 + m(0.2)), r: m(0.4), label: 'แกะสายไฟ', anim: 'craft', tool: null, ms: 1500, look: 'wire', yaw: B.yaw },
  ];
}

/** ผัง S ตามข้อตกลงของ siteMain.js · ตอนมาถึงยืนริมถนนข้างป้าย กล้องหันเข้าหลังคาปั๊ม */
export function makeGarage() {
  const ex = LOT.west + 1;
  return {
    id: 'garage', height,
    start: { x: MET.start.x * M, z: MET.start.z * M, yaw: 2.74, cam: -0.4 },
    exit: { x: ex, z: roadZ(ex), r: 1.1 },
    finds: findList(),
    machines: { generator: { x: GEN.x, z: GEN.z, yaw: GEN.yaw, r: GEN.r, scale: 1 } },
    blocks: (radius) => garageBlocks(radius, { LOT, CANOPY, ISLANDS, ISLAND, GARAGE, LIFT, SHOP, SIGN, LIGHT, WRECKS, TIRES, DRUMS, DRUM_DOWN, RACK, AIR, BARRIERS, GEN, TREES, onCar, M }),
  };
}
