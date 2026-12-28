// configValley.js — แผนที่ใหญ่ (หุบเขื่อน) ขั้นแรก : พื้นเปล่า + ก้อนเมือง + ม้า · ระยะในไฟล์นี้เป็นหน่วยเกม เว้นที่บอกว่าเมตร
// พื้นดินอบไว้ใน valley_land.json (เมตร · tools/art/valley/bake.py) · ผัง design/bigmap/merged_plan.md
const f = Object.freeze;
export const UNIT = 0.46;                                   // 1 เมตร = 0.46 หน่วยเกม
export const VALLEY_LAND = './valley_land.json';

/** พิกัดเมือง (round5_coords.md) → แผนที่ใหญ่ : บวกค่านี้ */
export const TOWN_AT = f({ x: -50.6, z: 108.1 });
export const VALLEY = f({
  id: 'valley', horseGap: f({ ahead: 1.8, side: 2.1 }), hour: 600,   // hour = เวลาหยุดที่ 10:00 ระหว่างทดลองเดิน
  view: f({ fog: f([55, 165]), shade: 0.95, haze: '#A9B88A', cam: f({ pitch: 0.72, dist: 14, min: 6, max: 30, ahead: 2.5 }) }), far: 230,
});
/** เดินได้ถึงไหน : steep = ความชันสูงสุด (ระยะขึ้นต่อระยะราบ) · probe = ระยะวัดความชัน · slow = [เริ่มช้า, ช้าสุด, ตัวคูณ] · wade = ลุยน้ำลึกได้เท่านี้ */
export const VALLEY_WALK = f({ steep: 1.15, probe: 0.35, slow: f([0.3, 0.9, 0.6]), wade: 0.22, road: 1.4, edge: 2 });
/** จุดเริ่มทดลองจากลิงก์ ?at=<ชื่อ> (เมตร) · ไม่ใส่ = town */
export const VALLEY_STARTS = f({
  town: f({ x: -112, z: 289, yaw: Math.PI / 2, cam: -1.2 }), farm: f({ x: -168, z: 214, yaw: 0, cam: 0 }), hunt: f({ x: -206, z: 382, yaw: 0, cam: 0 }), mill: f({ x: -99, z: 434, yaw: 0, cam: 0 }),
  garage: f({ x: -412, z: 437, yaw: 0, cam: 0 }), pine: f({ x: -318, z: 122, yaw: 0, cam: 0 }), dam: f({ x: -100, z: 130, yaw: Math.PI, cam: 0 }), top: f({ x: -60, z: 71, yaw: 0, cam: Math.PI }),
  shore: f({ x: -286, z: -86, yaw: 0, cam: -1 }), rail: f({ x: 134, z: 424, yaw: 0, cam: 0 }), ridge: f({ x: 428, z: 244, yaw: 0, cam: 0 }), south: f({ x: -23, z: 356, yaw: Math.PI, cam: 0 }),
});

/** ผืนพื้น : cells = ช่อง 2 ม. ต่อแผ่น · detail = [ไกลจากตัวเราไม่เกิน (หน่วยเกม), ช่องละกี่ช่องของตาราง] ละเอียด → หยาบ · skirt = ขอบห้อยกันรอยต่อ · perFrame = แผ่นที่สร้างใหม่ต่อเฟรม */
export const VALLEY_GROUND = f({ cells: 32, detail: f([f([24, 0.5]), f([62, 1]), f([125, 2]), f([Infinity, 4])]), skirt: 1.2, perFrame: 1, hold: 4 });
/** สีพื้น : ชุดหญ้าเดียวกับทุ่งรอยเท้า (huntingGround.js) + หินบนที่ชัน + ดินในเมือง + ตลิ่ง · rock = [เริ่มเป็นหิน, เป็นหินเต็ม] ความชัน */
export const VALLEY_COLOR = f({
  grass: f(['#748A3E', '#B3A850']), meadow: '#5F7A3F', high: '#4C6A3A', highFrom: f([14, 42]), rock: f(['#8C8674', '#6F6B5E']), rockFrom: f([0.62, 1.05]),
  city: '#A28F69', bank: '#CDB381', bed: '#51533C', bankWide: 1.7,
});
/** ทางนอกเมืองกว้างครึ่งละเท่านี้ (เท่าทางในทุ่งรอยเท้า) · span = เก็บระยะทางถึงแค่นี้ */
export const VALLEY_LANE = f({ half: 1.15, span: 3, away: 9, bin: 6 });

/** หญ้ากอเตี้ยแบบทุ่งรอยเท้า ปลูกเฉพาะรอบจุดที่อยู่หน้าตัวเรา lead : plot = แปลงละกี่หน่วย · reach = ไกลสุด · fade = เริ่มเตี้ยลงก่อนสุดระยะ */
export const VALLEY_GRASS = f({
  seed: 37, cell: 0.5, plot: 8, reach: 30, fade: 9, lead: 8, near: 13, blades: 14, perFrame: 2, low: f([0.12, 0.21]), high: f([0.36, 0.54]), patch: 0.7, keep: 0.25, steep: 0.75, bank: 0.7,
});

export const VALLEY_WATER = f({ river: f({ color: '#4F7F86', foam: '#A9C4BC' }), lake: f({ color: '#3F6F7C', foam: '#8FB3B4' }), over: 0.8, drop: 0.12, streamDrop: -0.05 });
/** เขื่อน (เมตร) : โมเดลจุดกำเนิดอยู่กลางสัน · ชุดเดียวกับที่พื้นถูกอบมา */
export const VALLEY_DAM = f({ file: './valleykit/graywall_dam.glb', x: -13.65, y: 44, z: 72.99, turn: -3.51, lift: 0.04, half: 113, crest: 4.6, lean: 0.75 });

/** สะพานไม้ชั่วคราวใต้เมือง (พิกัดเมือง) : แทนช่วงสะพานขาดเพื่อให้ลองเดินข้ามได้ */
export const VALLEY_BRIDGE = f({ x: 40, z0: 39.6, z1: 52.4, half: 1.5, thick: 0.12, plank: 0.42, wood: '#8A6A47', post: '#5F4A35' });
/** อาคารฝั่งท่าน้ำและใต้แม่น้ำที่ยังไม่ได้ปั้น : ก้อนดิน [ชื่อ, x, z, กว้าง, ลึก, สูง, เดินทะลุได้] พิกัดเมือง */
export const VALLEY_CLAY = f([
  ['ประตูรับน้ำ', 66, 10, 3, 1.4, 1.2], ['โรงสี', 63, 21, 5.5, 5, 2.4], ['กังหันยักษ์', 68, 23, 1.2, 5, 4.6], ['หอพักซากเรือ', 68, 31, 4, 8, 2.6], ['เพิงปลา', 62, 37, 5, 3, 1.3],
  ['โป๊ะเหนือ', 71, 36, 7, 1.4, 0.12, true], ['โป๊ะใต้', 70, 38.5, 7, 1.4, 0.12, true], ['คลังพัง', 34, 55, 8, 5, 2], ['บ้านจมตะวันตก', 46, 51.4, 5, 3, 1.3], ['บ้านจมตะวันออก', 52, 52, 4, 3, 1.3], ['เสาวิทยุเก่า', 58, 59, 1.6, 1.6, 7],
].map(f));
export const CLAY = '#A79A86';
/** ทางในเมืองส่วนที่ผังย่อยยังไม่มี [กว้าง, จุด...] พิกัดเมือง */
export const VALLEY_STREETS = f([
  [1.7, [65, 25], [64, 30], [65, 35], [68, 37]], [1.4, [61, 20], [61, 14], [66, 10]], [2, [41, 35], [40, 38], [40, 40]], [1.8, [40, 52], [40, 54], [47, 57], [56, 57]], [3.6, [48, 25], [65, 25]],
].map(f));

/** ป้ายชั่วคราวบอกชื่อที่ : post = สูงเสา · board = [กว้าง, สูง] */
export const VALLEY_SIGN = f({ post: 3.4, board: f([4.2, 1.15]), wood: '#6B5238', paper: '#E9DDBE', ink: '#3A2E22', skip: f(['Ravenmouth']), near: 9 });
export const VALLEY_TEXT = f({ hello: 'แผนที่ใหญ่ขั้นแรก พื้นยังเปล่าอยู่ ม้ารออยู่ข้างหลัง ลองเดินดูได้ทุกทาง', fps: 'ภาพ/วิ', edge: 'สุดแผนที่แล้ว' });
