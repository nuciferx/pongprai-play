// configValleySpots.js — ของเก็บได้บนแผนที่ใหญ่ตั้งแต่ประตูเมืองถึงทุ่ง · ตารางเดียวของทุกชนิด (configStone Tinder Bush Pole Junk และ valleyLife.js อ่านจากที่นี่)
// m(x, z) = เมตรบนแผนที่ใหญ่ · yard(x, z) = พิกัดของแผนที่ลานหน้าประตู · เพิ่มจุด = ต่อท้ายรายการเท่านั้น (ลำดับคือช่องในเซฟ)
import { TOWN_AT, UNIT } from '../configValley.js';

const f = Object.freeze, m = (x, z, o) => f({ x: x * UNIT, z: z * UNIT, ...o });
const YARD = f({ x: TOWN_AT.x + 18, z: TOWN_AT.z + 25 });   // จุดศูนย์ของแผนที่ลาน (พิกัดเมือง 18, 25)
const yard = (x, z, o) => f({ x: x + YARD.x, z: z + YARD.z, ...o });

// เรียงจากลาน ผ่านชายป่าริมทาง ไปทุ่งและทางไปอู่ แล้วจึงแยกไปฟาร์ม
export const VALLEY_STONES = f([
  yard(-12.4, 2.7), yard(-5.5, -3.3), yard(5.5, 2.9),
  m(-119, 304), m(-143, 317), m(-164, 350), m(-181, 367), m(-197, 372), m(-200, 373),
  m(-214, 389), m(-218, 391), m(-237, 385), m(-169, 219), m(-165, 220),
]);
/** item = wood กิ่งไม้ | fiber หญ้าแห้ง · มีใหม่ทุกเช้า */
const wood = (x, z) => m(x, z, { item: 'wood' }), fiber = (x, z) => m(x, z, { item: 'fiber' });
export const VALLEY_TINDER = f([
  yard(-8.6, 3.1, { item: 'wood' }), yard(-8.2, -3.2, { item: 'fiber' }),
  wood(-131, 300), wood(-134, 303), wood(-141, 315), wood(-137, 324), wood(-158, 332), wood(-173, 358), wood(-191, 365),
  wood(-194, 366), wood(-207, 371), wood(-211, 373), wood(-223, 397), wood(-225, 395), wood(-174, 216),
  fiber(-124, 297), fiber(-128, 301), fiber(-148, 334), fiber(-151, 336), fiber(-165, 339),
  fiber(-180, 353), fiber(-185, 370), fiber(-191, 378), fiber(-194, 382), fiber(-199, 388),
  fiber(-205, 391), fiber(-208, 390), fiber(-218, 379), fiber(-242, 399), fiber(-161, 214),
]);
export const VALLEY_BUSHES = f([
  m(-129, 299), m(-137, 312), m(-135, 328), m(-140, 333), m(-160, 331), m(-176, 360), m(-194, 363),
  m(-203, 368), m(-211, 370), m(-227, 397), m(-240, 401), m(-251, 388), m(-175, 219), m(-158, 216),
]);
export const VALLEY_POLES = f([
  yard(-13.6, 6.6), yard(-4.6, -9.4),
  m(-136, 301), m(-143, 312), m(-139, 330), m(-205, 370), m(-229, 395),
]);
/** kind = mushroom | herb · งอกใหม่ตามจำนวนคืนใน HUNT_KIND */
const mushroom = (x, z) => m(x, z, { kind: 'mushroom' }), herb = (x, z) => m(x, z, { kind: 'herb' });
export const VALLEY_FOOD = f([
  mushroom(-131, 298), mushroom(-132, 303), mushroom(-139, 311), mushroom(-134, 325), mushroom(-141, 329), mushroom(-208, 368), mushroom(-228, 399),
  herb(-144, 331), herb(-162, 338), herb(-179, 350), herb(-196, 387), herb(-209, 393), herb(-228, 401), herb(-164, 212),
]);
/** กองของเก่า : ตำแหน่งอย่างเดียว ของในกองอยู่ใน configJunk.js · car = ซากรถข้างทาง heap = กองของทิ้งกลางทาง */
export const VALLEY_PILES = f({
  yard: yard(10.8, 9.8, { yaw: -0.5 }),
  car: m(-155, 342, { yaw: -0.68 }),
  heap: m(-184, 375, { yaw: 0.35 }),
});
