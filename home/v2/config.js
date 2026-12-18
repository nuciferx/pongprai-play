// config.js — ค่าคงที่ของที่ดินผืนแรก : ขนาด ของ ข้อความ ตัวเลข (ที่เดียว)
export const LAND = Object.freeze({ seed: 7, n: 17, side: 2, half: 17, plot: 12, waterY: -0.3 });
export const PLACE = Object.freeze({
  house: { x: -4.6, z: -5.4, w: 2.9, d: 2.9, yaw: 0 },
  pump: { x: -0.6, z: -8.2 },
  shed: { x: -9.4, z: -0.6, w: 2, d: 2.2, yaw: Math.PI / 2 },
  fire: { x: -3.4, z: -0.9 },
  car: { x: 8.2, z: -1.4 },
  pond: { x: 7.4, z: 7.2, r: 3.4 },
  gate: { x: 12, z: 1.6 },
  bed: { x: 3.6, z: -4.6, w: 5.2, d: 4.4 },
  start: { x: -3.2, z: -2.6 },
});
/** ทางเดินจากหน้าบ้านถึงประตูรั้ว และต่อออกไปนอกที่ดิน */
export const PATH = Object.freeze([[-4.6, -3.2], [-3.6, -0.2], [0, 1.4], [4, 1.1], [8, 1.5], [12, 1.6], [17, 1.1]]);
/** ร่องน้ำจากปั๊มไปแปลงผัก (แห้งจนกว่าจะซ่อมปั๊ม) */
export const DITCH = Object.freeze([[-0.6, -7.8], [0.2, -6.8], [0.9, -5.6], [1.2, -4.4]]);
export const TREES = Object.freeze([[-8.6, 5.6], [-6, 7.4], [-9.4, 8.8], [-5.4, 4.4]]);

export const ITEM = Object.freeze({ wood: 'ไม้', stone: 'หิน', fiber: 'หญ้าแห้ง', bean: 'ถั่ว', tuber: 'มัน', orange: 'ส้ม', beanSeed: 'เมล็ดถั่ว', tuberSeed: 'หัวพันธุ์มัน', mushroom: 'เห็ด', herb: 'ผักป่า', scrap: 'เศษเหล็ก', piston: 'ลูกสูบ' });
export const CROP = Object.freeze({ bean: { seed: 'beanSeed', model: 'crop_beans', yield: 3 }, tuber: { seed: 'tuberSeed', model: 'crop_tubers', yield: 2 } });
export const RULE = Object.freeze({ reach: 1.25, cutReach: 0.95, canFull: 8, ripe: 4, growPerNight: 2, houseWood: 8, houseStone: 5, weedsGoal: 15, plantGoal: 6, walk: 1.75, weedSlow: 0.72, dayMinPerSec: 2.6, dawn: 360, late: 1320, save: 'pongprai-home-v1', pumpFix: 2600 });

/* ---------- ป่าผืนแรก (ช่องทางตะวันออกของที่ดิน) ---------- */
export const WOODS = Object.freeze({ seed: 11, n: 21, side: 2, half: 21, waterY: -0.38, east: 15.6 });
export const SPOT = Object.freeze({
  enter: { x: -18.2, z: 1.3 },                         // ทางกลับบ้าน (ขอบตะวันตก)
  deep: { x: 16.6, z: 1.9 },                           // ต้นไม้ล้มขวางทางไปป่าลึก
  station: { x: 8.6, z: -10.6, w: 4.2, d: 3.4 },       // สถานีร้าง ประตูหัน +z
  bridge: { x: -4, z: -0.9, len: 3.8, y: 0.16 },       // ขอนไม้ข้ามลำธาร วางตามแกน x
  grove: { x: -11, z: -9, r: 3.4 },                    // ดงเห็ดรอบต้นไม้ใหญ่
  meadow: { x: 2.2, z: 9, r: 4.4 },                    // ลานผักป่ากลางแดด
});
export const TRAIL = Object.freeze([[-23, 1.2], [-14, 2.4], [-8, 0.2], [-4, -0.9], [0, -1.8], [5, -1], [9, 2], [14, 1.6], [23, 2]]);
export const SPUR = Object.freeze([[5, -1], [7, -4.6], [8.6, -8.6]]);
export const STREAM = Object.freeze([[-6.5, -23], [-5, -13], [-3.2, -6], [-4, -0.9], [-5.2, 5], [-3, 12], [-4.6, 23]]);
/** ของในป่า : จำนวน · ได้อะไร · งอกใหม่ทุกเช้าไหม */
export const FIND = Object.freeze({
  mushroom: { n: 9, get: 'mushroom', give: 1, regrow: true },
  herb: { n: 7, get: 'herb', give: 1, regrow: true },
  stick: { n: 10, get: 'wood', give: 1, regrow: true },
  scrap: { n: 4, get: 'scrap', give: 1, regrow: false },
});
