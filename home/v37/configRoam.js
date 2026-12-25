// configRoam.js — จุดประจำของสัตว์ (haunts) กับกิจกรรมและจังหวะ รุ่น 7 ขั้น 1 (design/hunting_v7_contract.md) · ไม่ import อะไร
// หน่วยระยะ = หน่วยเกมบนระนาบ x,z · เวลา = วินาทีจำลอง (โค้ดนับเป็น tick 1/60) · ทุกจุดตรวจบนผังจริงด้วย tools/huntingRoamTest.mjs (ยืนได้ มีทางถึงกัน ไม่ทับทาง ของป่า กองไฟ)
// ตัวหนึ่ง/ฝูงหนึ่งมีรายการ spots 3–5 จุด [ชนิดจุด, x, z, ที่หลบ 1, ที่หลบ 2] · loop = ลำดับจุดที่เดินวนตอนช่วงกิน · rest = จุดนอน (−1 = ไม่มี : กระต่ายกับไก่ป่าเข้าที่หลบแทน)
// เพิ่มสัตว์/ฝูง = เพิ่มแถวใน HAUNTS (คีย์ = ชื่อฝูง ไม่มีฝูง = id ตัว) แล้วเพิ่มตัวใน ROSTER ของ configHuntPlay.js · ไม่ใส่แถว = ใช้ลาน (clearing) เดิมจุดเดียว

/** สถานะพื้นฐานของสมอง (สถานะภัยอยู่ configPredators.js) · ใช้ร่วมกับ huntingRoam.js ที่ไม่ import huntingBrain.js กลับ */
export const BSTATE = Object.freeze({ feed: 'feed', suspect: 'suspect', watch: 'watch', flee: 'flee', hide: 'hide', back: 'return', rest: 'restWalk', taken: 'taken' });
/** สถานะย่อยตอนกิน (state feed) = ท่าที่ภาพอ่านเป็น a.act · howl/eat ยังไม่ใช้ในขั้นนี้ (ไว้ให้ขั้นล่า) */
export const SUB = Object.freeze({ graze: 'graze', peek: 'peek', walk: 'walk', guard: 'guard', drink: 'drink', scratch: 'scratch', root: 'root', rest: 'rest', sniff: 'sniff', howl: 'howl', eat: 'eat' });
/** sub ที่ก้มหัวลง (เห็นสั้นลงเท่า SENSE.grazeMul) */
export const HEAD_DOWN = Object.freeze(new Set([SUB.graze, SUB.drink, SUB.scratch, SUB.root, SUB.sniff, SUB.eat]));

export const ROAM = Object.freeze({
  dwell: Object.freeze([40, 90]),            // อยู่จุดหนึ่งนานเท่านี้ (วินาที) แล้วเดินย้ายจุด
  dwellId: 7, dwellMove: 13,                 // วินาที = ต่ำสุด + ((เลขท้าย id × dwellId + ครั้งที่ย้าย × dwellMove) mod ช่วง) · ทวนซ้ำได้ ไม่สุ่ม
  lag: 2.5,                                  // ตัวตามฝูงออกเดินหลังตัวนำ ลำดับที่ × วินาทีนี้ (ตามห่าง ๆ ไม่ทับรอย)
  alt: 0.6,                                  // เดินสลับในจุดเดียวกัน (บวก x)
  hideScale: 0.35,                           // สมาชิกฝูงเยื้องที่หลบเท่านี้ของระยะเยื้องที่ยืน
  arrive: 0.05,                              // ถึงจุดเมื่อห่างไม่เกินเท่านี้
  astar: 1,                                  // วางเส้นทางด้วย A* ได้กี่ครั้งต่อ tick ทั้งทุ่ง (ครั้งละ ~3 ms · เกินงบ = ตัวนั้นรอ tick ถัดไป)
  dur: Object.freeze({ drink: 7, scratch: 3.5, root: 6, sniff: 4, rest: 8 }),   // ท่าที่ไม่ใช่ก้มกิน (วินาที) · rest = หมอบสั้น ๆ กลางเวลากิน (ที่จุดชนิด rest นอนจนต้องย้าย)
  // ท่าก้มกินวนตามรอบ (รอบที่ n ใช้ท่า n mod ความยาว) ตามชนิดสัตว์ × ชนิดจุด · ไม่มีแถว = graze ล้วน
  mix: Object.freeze({
    rabbit: Object.freeze({ graze: Object.freeze(['graze', 'graze', 'rest']) }),
    pheasant: Object.freeze({ graze: Object.freeze(['graze', 'scratch']) }),
    deer: Object.freeze({ drink: Object.freeze(['drink', 'graze']) }),
    boar: Object.freeze({ root: Object.freeze(['root', 'root', 'graze']) }),
    wolf: Object.freeze({ graze: Object.freeze(['sniff']) }),
  }),
});

/** ระยะเยื้องของสมาชิกฝูงจากจุดประจำ ตามช่อง slot ใน ROSTER (0 = ตัวนำอยู่ที่จุดพอดี) · กวางห่าง 2–4 · ไก่ป่าห่าง 4–8 · ไม่เรียงแถว */
export const FORM = Object.freeze({
  D: Object.freeze({ '-1': Object.freeze([2.9, -0.8]), 1: Object.freeze([1.3, 2.6]) }),
  E: Object.freeze({ '-1': Object.freeze([2.9, -0.8]), 1: Object.freeze([1.3, 2.6]) }),
  P: Object.freeze({ '-1': Object.freeze([5, -1.5]), 1: Object.freeze([2, 5.5]) }),
  Q: Object.freeze({ '-1': Object.freeze([5, 1.5]), 1: Object.freeze([2, -5.5]) }),
});

const spot = ([kind, x, z, h1, h2]) => Object.freeze({ kind, x, z, hides: Object.freeze([Object.freeze({ x: h1[0], z: h1[1] }), Object.freeze({ x: h2[0], z: h2[1] })]) });
const roam = (kind, loop, rest, spots) => Object.freeze({ kind, loop: Object.freeze(loop), rest, spots: Object.freeze(spots.map(spot)) });

/** คีย์ = ชื่อฝูง (R ไม่มีฝูง = id ตัว) · จุดแรกของทุกตัวคือจุดเดิมของลาน (รอบสอนของ R1 อยู่ที่จุดนี้จนเก็บซากแรก) */
export const HAUNTS = Object.freeze({
  R1: roam('rabbit', [0, 1, 2], -1, [
    ['graze', -13, -5, [-17, -11], [-9, -10]],
    ['graze', -17, -10, [-25.7, -15], [-10.6, -17.7]],
    ['graze', -19, -3, [-28.8, -4.7], [-19, 7]],
  ]),
  R2: roam('rabbit', [0, 1, 2], -1, [
    ['graze', -6, -16, [-10, -21], [-2, -21]],
    ['graze', -1, -22, [-1, -32], [-10.8, -20.3]],
    ['graze', -10, -24, [-13.4, -33.4], [-18.7, -19]],
  ]),
  R3: roam('rabbit', [0, 1, 2], -1, [
    ['graze', -17, 14, [-21, 18], [-15, 21]],
    ['graze', -24, 9, [-33.4, 12.4], [-19, 17.7]],
    ['graze', -9, 22, [-12.4, 31.4], [-17.7, 17]],
  ]),
  R4: roam('rabbit', [0, 1, 2], -1, [
    ['graze', -28, -30, [-32, -36], [-24, -35]],
    ['graze', -18, -33, [-25.7, -39.4], [-10.3, -39.4]],
    ['graze', -31, -24, [-40.8, -25.7], [-27.6, -33.4]],
  ]),
  R5: roam('rabbit', [0, 1, 2], -1, [
    ['graze', -27, 34, [-31.5, 39.4], [-18.3, 39]],
    ['graze', -19, 30, [-25.4, 37.7], [-10.3, 35]],
    ['graze', -33, 28, [-40.7, 34.4], [-28.4, 31.9]],
  ]),
  P: roam('pheasant', [0, 1, 2, 3], -1, [
    ['graze', -5, 8, [-9, 15], [-2, 15]],
    ['graze', -6, 22, [-9.4, 31.4], [-0.1, 23]],
    ['graze', -15, 24, [-20, 32.7], [-22.7, 17.6]],
    ['graze', -10, 10, [-17.7, 16.4], [-3.1, 15.8]],
  ]),
  Q: roam('pheasant', [0, 1, 2], -1, [
    ['graze', 36, 32, [38, 29], [30, 29]],
    ['graze', 36, 36, [39, 29], [30, 29]],
    ['graze', 29, 38, [36, 38], [21, 36]],
  ]),
  D: roam('deer', [0, 2, 1], 3, [
    ['graze', 12, -9, [8, -17], [17, -16]],
    ['graze', 18, -1, [28, -1], [16.3, -10.8]],
    ['drink', 5, -18, [8.4, -27.4], [13.7, -13]],
    ['rest', 22, -17, [29.7, -23.4], [27, -8.3]],
  ]),
  E: roam('deer', [0, 2, 1], 3, [
    ['graze', 16, -31, [12, -37], [20, -36]],
    ['graze', 22, -26, [28.4, -33.7], [28.4, -18.3]],
    ['drink', 6.5, -36, [15.9, -39.4], [7.5, -30.1]],
    ['rest', 14, -37, [22.9, -38.6], [7.4, -39.4]],
  ]),
  B0: roam('boar', [0, 1, 2, 3], 3, [
    ['root', 16, 12, [12, 20], [20, 19]],
    ['graze', 25, 3, [34.8, 4.7], [25, -7]],
    ['root', 10, 22, [15, 30.7], [17.7, 15.6]],
    ['rest', 22, 19, [29.7, 25.4], [14.3, 25.4]],
  ]),
  B1: roam('boar', [0, 1, 2, 3], 3, [
    ['root', 18, 30, [23, 38.7], [25.7, 23.6]],
    ['graze', 24, 38, [34, 38], [18.1, 39]],
    ['graze', 12, 27, [17, 35.7], [19.7, 20.6]],
    ['rest', 22, 28, [28.4, 35.7], [13.3, 33]],
  ]),
  W0: roam('wolf', [0, 1, 2, 3], 3, [
    ['graze', 30, -30, [26, -36], [34, -35]],
    ['graze', 36, -26, [39.4, -35.4], [39, -20.8]],
    ['graze', 24, -36, [33.4, -39.4], [18.8, -39]],
    ['rest', 33, -36, [39.4, -43.7], [39.4, -28.3]],
  ]),
  W1: roam('wolf', [0, 1, 2, 3], 3, [
    ['graze', 32, 24, [38.4, 31.7], [38.4, 16.3]],
    ['graze', 37, 19, [38.7, 28.8], [39.1, 13.4]],
    ['graze', 34, 29, [38.5, 36.8], [39.4, 24.5]],
    ['rest', 30, 18, [38.7, 23], [23.6, 25.7]],
  ]),
  W2: roam('wolf', [0, 1, 2, 3], 3, [
    ['graze', -8, -36, [-17.4, -39.4], [1.4, -39.4]],
    ['graze', -16, -32, [-17.2, -38.9], [-10, -32]],
    ['graze', -3, -37, [-12.8, -38.7], [0, -31.8]],
    ['rest', -12, -38, [-17.9, -39], [-4.1, -39.4]],
  ]),
});
