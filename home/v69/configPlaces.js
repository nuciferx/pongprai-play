// configPlaces.js — ที่ตั้งสถานที่ร้างและจุดเด่นบนแผนที่ใหญ่ · ระยะเป็นเมตรทั้งไฟล์ (คูณ UNIT ตอนใช้) · แบบใน design/valley_ruins/README.md
const f = Object.freeze;
export const PLACE_FILES = f(['./valleykit/landmarks.glb', './valleykit/places.glb']);
/**
 * แต่ละชิ้น : yaw = หัน (หน้าหลักคือ +Z) · ความสูงฐาน = พื้นตรงกลาง เว้นแต่ y กำหนดเอง · low = ใช้พื้นต่ำสุดใต้ชิ้น (ที่ลาด)
 * wet = อยู่ในน้ำ ฐานคือผิวน้ำ · dip = ยกหรือกดจากฐาน · run = ชิ้นยาวที่เอียงตามพื้นสองปลาย (ครึ่งยาว) · bare = วงที่หญ้าไม่ขึ้น [x, z, รัศมี] ในกรอบชิ้น · clear = รัศมีที่ไม่มีต้นไม้
 */
export const PLACES = f([
  // Graywall : หอควบคุมริมสันเขื่อนฝั่งน้ำ ทางเดินบนสันยังโล่ง
  f({ id: 'tower', node: 'graywall_tower', x: -53.1, z: 63.1, yaw: -0.061, y: 44 }),
  // Crow Ridge : เสาสัญญาณบนยอดสุด เพิงอยู่ข้างเสา
  f({ id: 'mast', node: 'ridge_mast', x: 462, z: 195, yaw: 0.3, low: true, clear: 27 }), f({ id: 'hut', node: 'ridge_hut', x: 471, z: 203, yaw: -0.5 }),
  // Drowned Mile : หมู่บ้านครึ่งจม
  f({ id: 'belfry', node: 'drowned_belfry', x: -203, z: -117, yaw: 0.5, wet: true }), f({ id: 'house', node: 'drowned_house', x: -215.5, z: -97, yaw: 0, wet: true, dip: -0.9 }), f({ id: 'roof', node: 'drowned_roof', x: -198, z: -91, yaw: 0.9, wet: true, dip: -0.6 }),
  // Hollowstead : โรงนา ซี่โครงไม้ รั้วล้อมลาน
  f({ id: 'barn', node: 'farm_barn', x: -158, z: 199, yaw: -0.7, clear: 11, bare: f([f([0, 0, 4.2])]) }), f({ id: 'ribs', node: 'farm_ribs', x: -150.5, z: 192.5, yaw: -0.7 }),
  f({ id: 'fence1', node: 'farm_fence', x: -157, z: 211, yaw: 0.1, run: 1.6 }), f({ id: 'fence2', node: 'farm_fence', x: -153.6, z: 210.4, yaw: 0.25, run: 1.6 }), f({ id: 'fence3', node: 'farm_fence', x: -150.5, z: 209.1, yaw: 0.5, run: 1.6 }), f({ id: 'fence4', node: 'farm_fence', x: -146.2, z: 204.6, yaw: 1.1, run: 1.6 }), f({ id: 'fence5', node: 'farm_fence', x: -145, z: 201.5, yaw: 1.3, run: 1.6 }),
  // Husk Mill : โรงสีริมลำน้ำ กงล้อแตะน้ำ
  f({ id: 'mill', node: 'mill_house', x: -71, z: 449, yaw: 0, clear: 15, bare: f([f([0, 0, 3.6])]) }), f({ id: 'wheel', node: 'mill_wheel', x: -64.6, z: 446.5, yaw: 0, y: 3.6 }), f({ id: 'post', node: 'mill_post', x: -62.5, z: 446.5, yaw: 0, y: 0.4 }),
  // Ashen Strip : อู่ ลิฟต์ยกซากรถ เศษตึก
  f({ id: 'shop', node: 'garage_shop', x: -402, z: 415, yaw: 0, clear: 13, bare: f([f([-3.4, 0, 3.8]), f([3.4, 0, 3.8])]) }), f({ id: 'lift', node: 'garage_lift', x: -412.8, z: 422, yaw: 0.15 }), f({ id: 'ruin', node: 'garage_ruin', x: -440, z: 420, yaw: 0.6 }),
  // Rustyard : ลานรถไฟร้าง รางตรงกับตู้ตกราง
  ...[0, 1, 2, 3, 4].map((i) => f({ id: `track${i}`, node: 'rail_track', x: 76 + i * 6, z: 441, yaw: 0, run: 3, bare: f([f([-1.5, 0, 1.9]), f([1.5, 0, 1.9])]) })),
  f({ id: 'box', node: 'rail_box', x: 91, z: 447.5, yaw: 0.22, clear: 16 }), f({ id: 'tank', node: 'rail_tank', x: 79, z: 434.5, yaw: -0.12 }), f({ id: 'signal', node: 'rail_signal', x: 102.5, z: 444.6, yaw: 0.4 }),
  // สะพานใต้เมืองที่ขาด : ข้างสะพานไม้ที่เดินข้ามได้
  f({ id: 'head_n', node: 'bridge_head', x: -36, z: 320.5, yaw: 0, y: 0.9 }), f({ id: 'head_s', node: 'bridge_head', x: -36, z: 345.2, yaw: Math.PI, y: 0.6 }), f({ id: 'fallen', node: 'bridge_fallen', x: -36.4, z: 334, yaw: 0.25, wet: true }), f({ id: 'logs', node: 'bridge_logs', x: -40.4, z: 333, yaw: 0.8, wet: true }),
]);
/** ฐานคอนกรีตใต้หอเขื่อนที่ยื่นพ้นสัน [กว้าง, ลึก, สูง] */
export const TOWER_FOOT = f({ id: 'tower', box: f([14, 8.6, 7]), ink: '#8E8B80' });
/** ทางไม้ออกจากฝั่ง (เมตร) : ท่อนยาว long ตามแกน x จาก from เริ่มที่ฝั่ง ท่อนแรกลาดขึ้น · deck = ผิวไม้เหนือน้ำ · half = ครึ่งกว้างที่เดินได้ */
export const PIER = f({ node: 'walk_pier', from: -240.2, z: -97, long: 6, count: 3, deck: 1.02, shore: 0.1, half: 0.98 });
/** ระยะ (หน่วยเกม) : far = ไกลกว่านี้ใช้รูปหยาบ _far · hide = ชิ้นที่ไม่มีรูปหยาบหายไปเมื่อไกลกว่านี้ · see = รัศมีที่โปร่งเมื่อบังตัวเรา · hold = กันสลับไปมา */
export const PLACE_VIEW = f({ far: 48, hide: 170, see: 1.1, hold: 4 });
