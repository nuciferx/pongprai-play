// configRelics.js — ซากโลกเก่าบนแผนที่ใหญ่ : ที่ตั้ง ขนาด และหน้าตา · ระยะเป็นเมตรทั้งไฟล์ (คูณ UNIT ตอนใช้) · แบบและสีตาม design/relics/STYLE.md
const f = Object.freeze;
export const RELIC_FILES = f({ kit: './valleykit/relics.glb', signs: './valleykit/signs.glb', car: './ch1/models/car_wreck.glb', carParts: f(['wreck_base', 'wreck_full']) });
/** ของแต่ละชิ้น : yaw = หัน · lean = [เอียงกี่องศา, เอียงไปทิศไหน (เรเดียน เท่าทิศเข็ม yaw)] */
export const RELICS = f([
  f({ id: 'pole_a', node: 'pole', x: -87, z: 283.6, yaw: 1.57, lean: f([3.5, 2.6]) }),
  f({ id: 'pole_b', node: 'pole', x: -124, z: 283.8, yaw: 1.5, lean: f([9, -1.1]) }),
  f({ id: 'pole_c', node: 'pole_snapped', x: -155, z: 285.2, yaw: 2.5, lean: f([5, 2.2]) }),
  f({ id: 'sign', node: 'sign_road', x: -119, z: 293.6, yaw: 0.5, lean: f([7, 2.5]) }),
  f({ id: 'car', node: 'car', x: -136.6, z: 291.6, yaw: -1.95, lean: f([0, 0]) }),
  // แนวเสาไฟเก่าตามทางไปทุ่ง Hare Run
  f({ id: 'pole_d', node: 'pole', x: -127, z: 314.5, yaw: -0.8, lean: f([5, 0.4]) }),
  f({ id: 'pole_e', node: 'pole', x: -148.5, z: 336.8, yaw: -0.74, lean: f([8, -2.2]) }),
  f({ id: 'pole_f', node: 'pole', x: -177.5, z: 366.8, yaw: -0.85, lean: f([4, 1.9]) }),
  // ป้ายชื่อที่ : ปักข้างทางขาไปจากเมือง ก่อนถึงที่นั้น (โมเดล tools/art/blender/valley_signs.py)
  f({ id: 'at_farm', node: 'sign_hollowstead', x: -151.7, z: 221.6, yaw: 1.07, lean: f([5, 2.4]) }),
  f({ id: 'at_hunt', node: 'sign_hare_run', x: -188.5, z: 361.7, yaw: 2.58, lean: f([7, -0.6]) }),
  f({ id: 'at_mill', node: 'sign_husk_mill', x: -107.9, z: 419.9, yaw: -2.77, lean: f([4, 0.8]) }),
  f({ id: 'at_garage', node: 'sign_ashen_strip', x: -401.5, z: 431, yaw: 2.01, lean: f([8, -1.6]) }),
  f({ id: 'at_pine', node: 'sign_blackpine', x: -323.8, z: 138.3, yaw: -0.24, lean: f([4, 3]) }),
  f({ id: 'at_dam', node: 'sign_graywall_dam', x: -75.2, z: 104.1, yaw: -0.55, lean: f([6, 2.7]) }),
  f({ id: 'at_shore', node: 'sign_drowned_mile', x: -284.2, z: -68.4, yaw: 0.03, lean: f([9, 1.2]) }),
  f({ id: 'at_rail', node: 'sign_rustyard', x: 111.3, z: 424.2, yaw: -1.65, lean: f([5, 0.3]) }),
  f({ id: 'at_ridge', node: 'sign_crow_ridge', x: 428.2, z: 266.8, yaw: -0.1, lean: f([6, -2.6]) }),
]);
const legs = (half) => f([f([-half, 0, 0.16]), f([half, 0, 0.16])]);
/** วงกันชนต่อชนิด [x, z, รัศมี] ในกรอบของชิ้น (เมตร ก่อนหมุน) */
export const RELIC_SOLID = f({
  sign_hollowstead: legs(1.06), sign_hare_run: legs(0.83), sign_husk_mill: legs(0.9), sign_ashen_strip: legs(1.02), sign_blackpine: legs(0.9),
  sign_graywall_dam: legs(1.12), sign_drowned_mile: legs(1.12), sign_rustyard: legs(0.86), sign_crow_ridge: legs(0.96),
  pole: f([f([0, 0, 0.3])]), sign_road: f([f([-0.8, 0, 0.15]), f([0.8, 0, 0.15])]),
  pole_snapped: f([f([0, 0, 0.3]), ...[1, 1.8, 2.6, 3.4, 4.2, 5, 5.8, 6.6].map((x) => f([x, 0.5, 0.3]))]),
  car: f([-1.25, -0.42, 0.42, 1.25].map((z) => f([0, z, 0.9]))),
});
/**
 * ทางหลวงเก่า : ผืนยางผืนเดียวตาม x ที่ z แล้วกรีดรอย (มติประชุม : ไม่แบ่งแผ่น ไม่เอียงทีละชิ้น) · half = ครึ่งกว้าง · step = จุดขอบห่างกัน · worn = ขอบกร่อน [ปกติ, จุดที่เว้าลึก]
 * crack = รอยขวาง : every ห่างกัน · wide กว้าง · bays จุดหยักข้ามถนน · zig หยักไปมา · stop โอกาสไปไม่สุด · hair = เส้นบาง : wheel ร่องล้อห่างกลาง · each เส้นต่อรอยขวาง
 * hole = หลุมตื้น : n จำนวน · r รัศมี · fade = ปลายสองข้างจมหายยาวกี่เมตร · open = รอยที่ปลายกว้างเพิ่มถึง · lift = ผิวเหนือพื้น [ปกติ, ปลายสุด] · dash = เส้นกลาง [ยาว, เว้น, กว้าง] · px = จุดภาพต่อเมตรของลาย
 */
export const RELIC_ROAD = f({
  seed: 91, z: 289, x0: -158, x1: -72, half: 3.2, step: 0.8, worn: f([0.4, 1.15]),
  crack: f({ every: f([6, 12]), wide: f([0.15, 0.5]), bays: 8, zig: 0.7, slant: 1.1, stop: 0.3 }), hair: f({ wheel: 1.55, each: 3, long: f([1.2, 4.5]) }), hole: f({ n: 5, r: f([0.45, 1]) }),
  fade: f([30, 12]), open: 2.6, lift: f([0.04, -0.07]), dash: f([3, 3.5, 0.17]), px: 44,
  ink: f(['#74736D', '#585854']), wheel: '#7D7B74', rim: '#3A3A37', line: '#D8C282', dust: '#9A8463',
});
/** หญ้าในรอยและหลุม : crack = กอต่อเมตรของรอยกว้างสุด · hole = กอต่อหลุม · edge = โอกาสต่อจุดขอบที่เว้า · tall = สูง (หน่วยเกม) · fade = [ใกล้ ใกล้ เริ่มหาย หาย] */
export const RELIC_TUFT = f({ crack: 2, hole: 6, edge: 0.45, tall: f([0.08, 0.24]), wide: 0.6, fade: f([-2, -1, 46, 62]), look: 'plain' });
/** สายไฟ : ends = จุดผูกบนหัวเสา [x, y, z] เมตร · span = [เสา, เสา, เส้น, หย่อน] · cut = [เสา, เส้น, ทิศที่ทอด, ยาวบนพื้น] · thick = รัศมีเส้น */
export const RELIC_WIRE = f({
  ends: f([f([-1.05, 7.77, 0.14]), f([0, 7.77, 0.14]), f([1.05, 7.77, 0.14])]), span: f([f(['pole_a', 'pole_b', 0, 1.5]), f(['pole_a', 'pole_b', 2, 2.3]), f(['pole_d', 'pole_e', 0, 1.7]), f(['pole_d', 'pole_e', 2, 2.6]), f(['pole_e', 'pole_f', 0, 2.1]), f(['pole_e', 'pole_f', 1, 1.4])]),
  cut: f([f(['pole_a', 1, 1.9, 2.6]), f(['pole_b', 1, -1.2, 5]), f(['pole_b', 2, -1.75, 3.2]), f(['pole_d', 1, 2.4, 3.6]), f(['pole_f', 2, 0.7, 4.2])]), thick: 0.02, steps: 22, ink: '#4A4C4C', sway: 0.16,
});
/**
 * แนวเสาไฟเก่าตามถนนสายอื่น (ระยะเป็นเมตร) : gap ห่างกัน · off ห่างกลางถนน · lean เอียงน้อยสุด-มากสุด (องศา) · snap ต้นหัก · lost ต้นหาย · cut สายที่ยังอยู่ขาดลงพื้น · sag สายหย่อน
 * lines = [ชื่อถนน, ข้าง (-1 ซ้าย 1 ขวา), เริ่มกี่ส่วนของถนน, จบ] · away = เว้นจากซากที่วางมือ · steep = ชันกว่านี้ไม่ปัก · dry = ห่างน้ำ · find = ห่างของที่เก็บได้ [เสาตั้งและหิน, ต้นหัก]
 */
export const RELIC_POWER = f({
  seed: 58, gap: f([31, 39]), off: f([4.6, 6]), lean: f([2, 9]), snap: 0.13, lost: 0.12, cut: 0.3, sag: f([1.2, 2.7]), away: 9, steep: 0.55, dry: 3, find: f([1.8, 8.5]), fall: f([2.4, 5]),
  lines: f([f(['เมือง-ฟาร์ม', -1, 0.42, 1]), f(['เมือง-โรงสี', -1, 0.36, 0.97]), f(['ทุ่ง-อู่', -1, 0.12, 0.97]), f(['ฟาร์ม-ป่าสน', 1, 0.08, 0.7]), f(['สะพานใต้-ลานรถไฟ', -1, 0.12, 0.92]), f(['ถนนเขื่อนตะวันออก', 1, 0.06, 0.86]), f(['ลานรถไฟ-สันเขา', -1, 0.08, 0.95])]),
});
/** หินริมทาง (เมตร) : gap ห่างระหว่างกลุ่ม · off ห่างกลางถนน · group จำนวนต่อกลุ่ม · size รัศมี · near กระจายในกลุ่ม · flat ความแบน · sink จมดินกี่ส่วน */
export const RELIC_ROCK = f({ seed: 73, gap: f([16, 44]), off: f([3.4, 6.4]), group: f([1, 3]), size: f([0.22, 0.62]), near: 1.5, flat: f([0.55, 0.8]), sink: 0.3, ink: f(['#8F8B7C', '#77756C', '#7C8F4A']) });
export const SIGN_LIGHT = 2.4;   // ป้ายชื่อที่สว่างขึ้นกี่เท่า : หันหลังให้แดดแล้วยังเห็นเป็นป้ายเขียว
export const RELIC_CLEAR = f({ tree: 3.8, rock: 0.5, road: 1.2 });   // ต้นไม้ห่างของ / ห่างขอบถนนเก่า
