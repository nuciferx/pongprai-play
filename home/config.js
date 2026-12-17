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

export const ITEM = Object.freeze({ wood: 'ไม้', stone: 'หิน', fiber: 'หญ้าแห้ง', bean: 'ถั่ว', tuber: 'มัน', orange: 'ส้ม', beanSeed: 'เมล็ดถั่ว', tuberSeed: 'หัวพันธุ์มัน' });
export const CROP = Object.freeze({ bean: { seed: 'beanSeed', model: 'crop_beans', yield: 3 }, tuber: { seed: 'tuberSeed', model: 'crop_tubers', yield: 2 } });
export const RULE = Object.freeze({ reach: 1.25, cutReach: 0.95, canFull: 8, ripe: 4, growPerNight: 2, houseWood: 8, houseStone: 5, weedsGoal: 15, plantGoal: 6, walk: 1.75, weedSlow: 0.72, dayMinPerSec: 2.6, dawn: 360, late: 1320, save: 'pongprai-home-v1' });
