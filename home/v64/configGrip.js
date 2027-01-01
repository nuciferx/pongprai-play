// configGrip.js — การถือของและการนั่งของตัวเรา : จุดกำมือ แรงกำ มุมเอียงของแต่ละชิ้น · ระยะในมือเป็นเมตร (คูณ GRIP.world)
/** จุดกำ = กลางโคนนิ้วทั้งสี่ เลื่อนเข้าฝ่ามือ palm และลงหาข้อมือ heel · tiltSpeed = ความเร็วที่ข้อมือปรับเอียง · thumb = ทิศของนิ้วโป้งสามข้อตอนกำ (กรอบมือขวา) */
export const GRIP = Object.freeze({ world: 0.46, palm: 0.028, heel: 0.018, tiltSpeed: 9,
  thumb: Object.freeze([[1, 2.9, -2.8], [1.6, 3, -1.4], [0.5, 0.3, 0.8]]) });
/** fist = กำแน่นแค่ไหน (0 แบ · 1 กำสุด) · tilt = กดปลายของลงตอนถือเดินเฉย ๆ (องศา · ระหว่างทำท่า = 0) */
export const HELD = Object.freeze({
  stone: Object.freeze({ fist: 0.55, tilt: 0 }),
  knife: Object.freeze({ fist: 0.95, tilt: 22 }),
  machete: Object.freeze({ fist: 0.92, tilt: 30 }),
  club: Object.freeze({ fist: 0.94, tilt: 26 }),
  axe: Object.freeze({ fist: 0.88, tilt: 28 }),
  sickle: Object.freeze({ fist: 0.88, tilt: 24 }),
  torch: Object.freeze({ fist: 0.9, tilt: 0 }),
});
/** นั่ง : sink = ผ้ายุบลงในที่นั่ง (หน่วยเกม) · settle = ความเร็วที่ตัวทิ้งน้ำหนักลง */
export const BENCH = Object.freeze({ sink: 0.004, settle: 7 });
