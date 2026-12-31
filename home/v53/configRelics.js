// configRelics.js — ซากโลกเก่าบนแผนที่ใหญ่ : ที่ตั้ง ขนาด และหน้าตา · ระยะเป็นเมตรทั้งไฟล์ (คูณ UNIT ตอนใช้) · แบบและสีตาม design/relics/STYLE.md
const f = Object.freeze;
export const RELIC_FILES = f({ kit: './valleykit/relics.glb', car: './ch1/models/car_wreck.glb', carParts: f(['wreck_base', 'wreck_full']) });
/** ของแต่ละชิ้น : yaw = หัน · lean = [เอียงกี่องศา, เอียงไปทิศไหน (เรเดียน เท่าทิศเข็ม yaw)] */
export const RELICS = f([
  f({ id: 'pole_a', node: 'pole', x: -87, z: 283.6, yaw: 1.57, lean: f([3.5, 2.6]) }),
  f({ id: 'pole_b', node: 'pole', x: -124, z: 283.8, yaw: 1.5, lean: f([9, -1.1]) }),
  f({ id: 'pole_c', node: 'pole_snapped', x: -155, z: 285.2, yaw: 2.5, lean: f([5, 2.2]) }),
  f({ id: 'sign', node: 'sign_road', x: -119, z: 293.6, yaw: 0.5, lean: f([7, 2.5]) }),
  f({ id: 'car', node: 'car', x: -136.6, z: 291.6, yaw: -1.95, lean: f([0, 0]) }),
]);
/** วงกันชนต่อชนิด [x, z, รัศมี] ในกรอบของชิ้น (เมตร ก่อนหมุน) */
export const RELIC_SOLID = f({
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
  ends: f([f([-1.05, 7.77, 0.14]), f([0, 7.77, 0.14]), f([1.05, 7.77, 0.14])]), span: f([f(['pole_a', 'pole_b', 0, 1.5]), f(['pole_a', 'pole_b', 2, 2.3])]),
  cut: f([f(['pole_a', 1, 1.9, 2.6]), f(['pole_b', 1, -1.2, 5]), f(['pole_b', 2, -1.75, 3.2])]), thick: 0.028, steps: 22, ink: '#2E2B28', sway: 0.16,
});
export const RELIC_CLEAR = f({ tree: 2.6, road: 1.2 });   // ต้นไม้ห่างของ / ห่างขอบถนนเก่า
