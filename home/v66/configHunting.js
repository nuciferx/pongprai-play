// configHunting.js — ค่าคงที่ของทุ่งรอยเท้า : ผัง พิกัด ของป่า บ่วง กระต่าย สูตรย่าง และข้อความ (ที่เดียว · สเปก design/hunting_v2_spec.md)
// ไฟล์นี้ไม่ import อะไร เพื่อให้ config.js และ rules.js เรียกใช้ได้โดยไม่วนกลับ · หน่วยเกม 1 ม. = 0.46 · +x ตะวันออก −z เหนือ
const at = (x, z) => Object.freeze({ x, z });
const line = (...points) => Object.freeze(points.map((p) => Object.freeze(p)));

/**
 * ผังพื้น (รุ่น 5 = 4 เท่าของพื้นที่) : half = ครึ่งพื้นที่วาด · limit = จุดกลางตัวเราเดินได้ถึง (กรอบ 96×96) · core = ครึ่งกรอบเดินได้ของแผนที่เดิม (48×48) ที่พิกัดทุกจุดคงเดิม · coreHalf = ครึ่งพื้นที่วาดของแผนที่เดิม
 * n/side/rounds = ตารางสุ่มของ S.grid (ทุ่งไม่ใช้วาด · คงรุ่นเดิม) · horse = จุดผูกม้า (หันตะวันออก) · post = หลักผูกม้าที่ชนได้ r
 */
export const HUNT = Object.freeze({
  id: 'hunting', seed: 37, half: 52, n: 26, side: 2, rounds: 30, waterY: -0.30, limit: 48, core: 24, coreHalf: 26,
  start: Object.freeze({ x: -44, z: 0, yaw: Math.PI / 2, cam: -1.0 }),
  exit: Object.freeze({ x: -47, z: 0, r: 1 }),
  horse: Object.freeze({ x: -41, z: 2.6, yaw: Math.PI / 2 }),
  post: Object.freeze({ x: -39.8, z: 2.6, r: 0.14, clear: 0.7 }),
  /** กองไฟข้างสะพาน : clear = ไม่มีหญ้า · dirt = ลานดิน · r = กันเดินทับไฟ · seat = ขอนนั่ง (ระยะจากไฟ · yaw ให้ด้านยาวหันเข้าไฟ · r = ครึ่งความยาว · top = ผิวขอนสูงจากพื้น) */
  camp: Object.freeze({ x: -2.5, z: -2.8, r: 0.36, clear: 1.5, dirt: 1.05, seat: Object.freeze({ x: 0.35, z: -0.85, yaw: -0.39, r: 0.42, top: 0.179 }) }),
  yard: 3, horseClear: 1.2,                                            // ลานโล่งรอบจุดเกิด · ไร้หญ้ารอบม้า
  stream: Object.freeze({ x: 4, bank: 2, water: 1, bed: 0.6, deep: -0.55, straight: 3, swing: 1.45 }),
  /** สองตัวแรกคือของเดิม (ลำดับห้ามสลับ) · สองตัวท้ายคือสะพานของทางวงรอบนอก (กว้างพอควบม้า) */
  bridges: Object.freeze([[0, 4], [18, 4], [-42, 5], [42, 5]].map(([z, d]) => Object.freeze({ x: 4, z, w: 4, d }))),
  hill: Object.freeze({ x: 16, z: 12, r: 9, h: 1.35 }),
  /** เนินของวงนอก (ห่างกันและห่างทางวง ความสูงต่อเนื่องแบบ smoothstep เดียวกับเนินเดิม) */
  hills: Object.freeze([{ x: -14, z: -31, r: 6.5, h: 1.5 }, { x: 20, z: 31, r: 6.5, h: 1.7 }].map((h) => Object.freeze(h))),
  signs: Object.freeze({ exit: at(-22.6, -2.4), bridge: at(2, 4) }),
  view: Object.freeze({ fog: [24, 44], shade: 0.88, haze: '#A9B88A', cam: Object.freeze({ pitch: 0.74, dist: 13, min: 6, max: 22, ahead: 2.5, low: 0.1, clear: 0.5, gaze: 2.4 }) }),
});
/** ทางย่อง : ทางหลักต่อไปขอบตะวันตก (ปลายนอกแผนที่) · ทางข้ามสะพานที่สอง */
export const HUNT_TRAILS = Object.freeze([line([-50, 0], [12, 0]), line([-4, 18], [8, 18])]);
export const HUNT_TRAIL_HALF = 1.4;                                      // หญ้าเว้นจากกลางทางเท่านี้
/** ทางวงรอบนอก (ปิดเป็นวง ตัดมุมเฉียง · ข้ามลำธารที่สะพาน z=±42) : half = หญ้าเว้นจากกลางทาง · lane = ครึ่งกว้างดินที่เห็น */
export const HUNT_RING = Object.freeze({ half: 2.1, lane: 1.6, pts: line([-38, -37], [-33, -42], [37, -42], [42, -37], [42, 37], [37, 42], [-33, 42], [-38, 37], [-38, -37]) });
/** ลายพื้น : tile = ขนาดแผ่นพื้นที่กล้องตัดทิ้งได้ · far = ขอบผืนพื้นไกลสุด · pixels = ลายซ้ำหนึ่งแผ่น · lane = ครึ่งกว้างดินที่เห็น · yard = รัศมีลานเกิดที่เป็นดิน · horse = รัศมีดินรอบม้า */
export const HUNT_GROUND = Object.freeze({ tile: 13, far: 100, pixels: 512, lane: 1.15, yard: 2.3, horse: 1.1, dirt: '#8A6540', dust: '#C79F68', deep: '#1F6E78', shallow: '#6FC0AC' });
/** แถบพงนอกขอบแผนที่ : rim = จำนวนกอ · band = ความกว้างแถบ · tall = [เตี้ยสุด, ช่วงสุ่ม] · parts = ส่วนตามทิศ */
export const HUNT_FAR = Object.freeze({ blades: 14, rim: 14000, band: 18, parts: 48, tall: Object.freeze([0.3, 0.32]) });
/**
 * ของประดับไม่กีดขวาง : จำนวนกลุ่มหินริมน้ำ กรวดข้างทาง หินบนเนิน (ชุดเดิม ใช้พื้นที่เดิม) · logs = [x, z, หัน, ยาว]
 * outer = ของวงนอก : bank/ring/hill ต่อชุด · yards = ลานหิน [x, z, รัศมี, จำนวนก้อน] · logs2 = ท่อนไม้ล้มวงนอก
 */
export const HUNT_DECOR = Object.freeze({
  bank: 46, road: 60, hill: 24, logs: line([-19, -9.2, 0.7, 1.5], [6.6, -10.6, 1.9, 1.3], [-11.9, 5.4, 2.4, 1.2], [19.6, 15.6, 0.4, 1.7]),
  outer: Object.freeze({ bank: 110, ring: 120, hill: 20 }),
  yards: line([-3, -31, 3.2, 44], [37, 30, 2.4, 22]),
  logs2: line([-44, 12, 0.5, 1.6], [-30, -9.5, 2.7, 1.3], [-2, 27, 1.2, 1.7], [-3.2, 32.5, 0.3, 1.5], [10, 38, 2.0, 1.4], [14, 27.5, 0.9, 1.6], [34, -21, 1.6, 1.5], [26, 15, 0.2, 1.4]),
});

export const HUNT_GRASS = Object.freeze({
  cell: 0.5, mode: '3d', slow: 0.8, find: 0.55, trunk: 0.15, path: 1, hide: 1.25,
  low: Object.freeze([0.12, 0.21]), high: Object.freeze([0.41, 0.60]), patches: 52, patchesOuter: 156,
  lod: Object.freeze({ near: 15, blades: 14 }),   // แปลงที่ห่างกล้องเกิน near ใช้กอใบ blades ใบ (ใบกว้างขึ้นให้แน่นใกล้เดิม)
});
export const HUNT_TREES = Object.freeze({
  salt: 900,
  birch_s: line([-20,-8], [-13,-12], [-13,6], [-11,18]),
  spruce: line([1,12], [7,-12], [15,-4], [20,-11], [13,7], [21,15]),
  /** ต้นของวงนอก (ปลูกต่อท้ายชุดเดิม ใช้ตัวสุ่มคนละชุดเพื่อไม่ให้ต้นเดิมเปลี่ยนรูป) : เบิร์ชเรียงข้างทางตะวันตก · แนวสนตะวันออก */
  outer: Object.freeze({
    salt: 1900,
    birch_s: line([-33,-5.5], [-33,5.5], [-30,-7.5], [-30,7.5], [-27,-5.5], [-27,5.5], [-46,-8], [-45,9], [-43,-11], [9,34], [11.5,36], [8,30.5]),
    spruce: line([29,-10], [33,-12], [36,-7], [30,-4], [34,-1], [36.5,3], [29,3], [32,7], [36,10.5], [30,11.5], [34,14], [28,-14.5], [28,33], [30.5,36]),
  }),
});

function clearing(id, kind, c, a, b, h1, h2) {
  const paths = Object.freeze([line(...a), line(...b)]), hides = Object.freeze([at(...h1), at(...h2)]);
  return Object.freeze({ id, kind, c: at(...c), r: 2.5, paths, hides });
}
/** ลานวงนอก : รูปเดียวกับของ R1 เลื่อนไปที่ (x, z) */
function outerClearing(id, kind, x, z) {
  return clearing(id, kind, [x, z], [[x - 6, z + 2], [x - 4, z], [x - 3.5, z]], [[x + 6, z + 2], [x + 5, z], [x + 3.5, z]], [x - 4, z - 6], [x + 4, z - 5]);
}
export const HUNT_CLEARINGS = Object.freeze([
  clearing('R1', 'rabbit', [-13,-5], [[-19,-3],[-17,-5],[-16.5,-5]], [[-7,-3],[-8,-5],[-9.5,-5]], [-17,-11], [-9,-10]),
  clearing('R2', 'rabbit', [-6,-16], [[-14,-15],[-11,-16],[-9.5,-16]], [[1,-12],[-1,-16],[-2.5,-16]], [-10,-21], [-2,-21]),
  clearing('R3', 'rabbit', [-17,14], [[-21,6],[-17,8],[-17,10.5]], [[-10,10],[-12,14],[-13.5,14]], [-21,18], [-15,21]),
  clearing('P', 'pheasant', [-5,8], [[-12,3],[-10,8],[-8.5,8]], [[1,3],[0,8],[-1.5,8]], [-9,15], [-2,15]),
  clearing('D', 'deer', [12,-9], [[7,-3],[8,-6],[8.5,-9]], [[20,-3],[17,-7],[15.5,-9]], [8,-17], [17,-16]),
  clearing('B', 'boar', [16,12], [[8,5],[10,12],[12.5,12]], [[22,5],[21,12],[19.5,12]], [12,20], [20,19]),
  // วงนอก (รูปเดียวกับ R1 : ทางเข้าซ้ายขวา ที่หลบสองจุดทางเหนือของลาน)
  outerClearing('R4', 'rabbit', -28, -30), outerClearing('R5', 'rabbit', -27, 34), outerClearing('P2', 'pheasant', -12, 34),
  outerClearing('D2', 'deer', 16, -31), outerClearing('W1', 'predator', 30, -30),
]);

/* ---------- ของป่า ---------- */
/** item = ได้อะไร · nights = ผ่านกี่คืนถึงกลับมา (null = ครั้งเดียว) */
export const HUNT_KIND = Object.freeze({
  stick: Object.freeze({ item: 'wood', label: 'เก็บกิ่งไม้', nights: 2 }),
  herb: Object.freeze({ item: 'herb', label: 'เก็บผักป่า', nights: 1 }),
  mushroom: Object.freeze({ item: 'mushroom', label: 'เก็บเห็ด', nights: 1 }),
  scrap: Object.freeze({ item: 'scrap', label: 'เก็บเศษเหล็ก', nights: null }),
});
export const HUNT_FIND = Object.freeze({ n: 1, r: 0.35, anim: 'gather', ms: 900 });
/** ลำดับนี้เป็นดัชนีถาวรในเซฟ (s.got[i]) : ห้ามสลับหรือลบ เพิ่มได้ที่ท้ายรายการเท่านั้น */
export const HUNT_SPOTS = Object.freeze([
  ['stick', -18, 3], ['stick', -21, -5],
  ['herb', -14, -9], ['herb', -7, 3], ['herb', -5, 13], ['herb', -3, -8],
  ['stick', -16, -18], ['stick', -7, 19],
  ['herb', 1, -19], ['herb', 1, -6], ['herb', 1, 10], ['herb', 7, 9], ['herb', 7, 18],
  ['mushroom', 10, -4], ['mushroom', 12, -14], ['mushroom', 15, -20],
  ['mushroom', 20, -17], ['mushroom', 22, -8], ['mushroom', 22, -4],
  ['stick', 8, -21], ['stick', 21, -21],
  ['scrap', 9, 16], ['scrap', 17, 17], ['scrap', 16, 21],
  // วงนอก (รุ่น 5 · ต่อท้ายเท่านั้น) : ตะวันตกเฉียงเหนือ → เหนือ → ตะวันออก → ใต้ → ตะวันตก
  ['stick', -44, -14], ['mushroom', -32, -14], ['herb', -42, -27], ['herb', -30, -22], ['scrap', -45, -35],
  ['stick', -23, -25], ['herb', -6, -26], ['mushroom', 10, -26], ['stick', 27, -24], ['herb', 24, -38],
  ['scrap', 36, -22], ['stick', 33, -17], ['herb', 38, -8], ['mushroom', 26, -3], ['stick', 27, 6],
  ['herb', 37, 17], ['scrap', 27, 20], ['mushroom', 36, 27], ['stick', 26, 28], ['herb', 33, 36],
  ['scrap', 8, 29], ['herb', 10, 34], ['stick', -4, 36], ['mushroom', -20, 38], ['herb', -30, 28],
  ['stick', -24.5, 38.5], ['mushroom', -36, 22], ['herb', -45, 24], ['scrap', -45, 40],
].map((s) => Object.freeze(s)));
/** สัญญาณของที่ยังเก็บได้ : ในระยะ range กอไหวนาน on วินาที ทุก every วินาที · ประกายสูงกว่ายอดพงรอบ ๆ rise */
export const HUNT_SIGNAL = Object.freeze({ range: 5, on: 0.35, every: 2.4, shift: 0.618, rise: 0.12, around: 0.9, tuft: 0.3, back: 0.3, lean: 0.3, spark: '#FFD27A', size: 0.05 });

/** ภาพและมือตอนล่า : stride = ระยะต่อหนึ่งรอบคลิป (จาก GLB) · tap = รัศมีแตะตัวสัตว์ (px) · ahead = ภาพเลื่อนไปข้างหน้าตอนเดิน · close = กล้องเข้าใกล้ตอนตกปลา/ง้าง · mark = สีป้าย ! ตามสถานะ */
export const WILD = Object.freeze({
  fade: 0.18, tap: 30, ahead: 2.5, close: Object.freeze({ fish: 0.55, draw: 0.85 }), puff: '#F6CD8E', soil: '#7A5334',
  // ระยะก้าวต่อรอบคลิป (ใช้เมื่อไฟล์ไม่มี extras <คลิป>Stride) · ค่าจาก GAIT ใน tools/art/blender/wild_moves.py
  stride: Object.freeze({ rabbit: Object.freeze({ walk: 0.145, run: 0.47 }), pheasant: Object.freeze({ walk: 0.18, run: 0.34 }), deer: Object.freeze({ walk: 0.54, run: 1 }) }),
  mark: Object.freeze({ suspect: '#FFD34A', watch: '#FF6A3C', target: '#FFF4CB' }),
});
/* ---------- กระต่ายกับบ่วง ---------- */
/** a = รอยเท้า (จุดวางบ่วง) · b = ที่หลบ · c = จุดกินหญ้า */
export const RABBIT_ROUTES = Object.freeze([
  Object.freeze({ a: at(-13, -3), b: at(-13, -6), c: at(-10, -3) }),
  Object.freeze({ a: at(-5, -12), b: at(-5, -16), c: at(-2, -12) }),
  Object.freeze({ a: at(-5, 7), b: at(-8, 7), c: at(-5, 10) }),
]);
export const RABBIT = Object.freeze({
  walk: 0.65, flee: 3.2, home: 1.5,      // ความเร็ว (หน่วย/วินาที) : เดินเล่น · วิ่งหลบ · กลับรอยเท้าตอนยังไม่มีบ่วง
  scare: 3.5, graze: 2,                  // ผู้เล่นใกล้ตัวเท่านี้แล้วหนี · หยุดกินหญ้ากี่วินาที
  hop: 0.55, lift: 0.10, land: 0.8,      // ก้าวละ · ยกสูงสุด · ตกถึงพื้นเมื่อหยุด (หน่วย/วินาที)
  length: 0.43, height: 0.46,
  color: Object.freeze({ coat: '#8A7763', back: '#6F604F', belly: '#E9DDC4', tail: '#F6F1E6', tip: '#3B322B', eye: '#1B1714' }),
});
export const SNARE_STATE = Object.freeze({ idle: 'idle', armed: 'armed', caught: 'caught', spent: 'spent' });
/** clear = ต้องห่างรอยเท้าเท่านี้ · wait = ห่างครบกี่วินาทีกระต่ายเริ่มวิ่งกลับ · run = วิ่งกลับกี่วินาที (ติดบ่วงที่ wait + run) */
export const SNARE = Object.freeze({
  r: 0.55, clear: 5, wait: 5, run: 2, item: 'meat', n: 1,
  lay: Object.freeze({ label: 'วางบ่วง', anim: 'gather', ms: 1000 }),
  hold: Object.freeze({ label: 'ถอยออกจากบ่วง' }),
  take: Object.freeze({ label: 'เก็บเนื้อ', anim: 'gather', ms: 800 }),
  color: Object.freeze({ print: '#5E422B', rope: '#C9A56B', peg: '#7B5A3A', bag: '#B99C6C', flag: '#FFC93A' }),
});
export const HUNT_SAY = Object.freeze({
  hello: 'ย่องในหญ้าสูงเข้าหากระต่าย หรือไปตกปลาที่ลำธาร',
  back: 'ถอยให้ห่างอย่างน้อย 5 ก้าว',
  caught: 'บ่วงติดแล้ว',
});

/* ---------- กองไฟที่บ้าน ---------- */
/** from = เนื้อที่ย่างได้ (ใช้อย่างแรกที่มี) : id → ป้ายปุ่มกับข้อความ · herb = ผักที่ใช้คู่ · get = ได้อะไร */
export const GRILL = Object.freeze({
  r: 0.65, herb: 'herb', get: 'ration',
  from: Object.freeze({
    meat: Object.freeze({ label: 'ย่างเนื้อห่อเสบียง', done: 'ย่างเนื้อกับผักป่า ได้ห่อเสบียง 1 ห่อ' }),
    fish: Object.freeze({ label: 'ย่างปลาห่อเสบียง', done: 'ย่างปลากับผักป่า ได้ห่อเสบียง 1 ห่อ' }),
  }),
  anim: 'gather', ms: 1600,
  need: 'ต้องใช้ผักป่าอีก 1 ชิ้น',
});
