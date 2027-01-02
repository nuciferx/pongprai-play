// configWater.js — ตัวเลขน้ำของแผนที่ใหญ่ (หน่วยจริง : เมตร วินาที) · สูตรอยู่ waterHydro.js · ภาพอยู่ waterShade.js
const f = Object.freeze;
/** ลมเดียวกันทั้งแผนที่ (หญ้าและคลื่น) : dir = ทิศที่ลมพัดไป · speed ม./วิ */
export const WIND = f({ dir: f([0.86, 0.51]), speed: 5 });
/** คลื่นอ่าง : fetch = ระยะน้ำที่ลมพัดผ่าน · count = จำนวนลูกคลื่นที่รวมกัน · spread = กระจายทิศ (เรเดียน) */
export const WAVES = f({ fetch: 380, count: 8, spread: 1.15, seed: 13 });
/** อัตราไหล (ม³/วิ) ของลำธารตามลำดับใน valley_land.json · rough = ความขรุขระท้องน้ำ (Manning n) */
export const STREAM_FLOW = f([7, 1.4, 1.2, 0.5, 0.4, 1.3]);
export const ROUGH = f({ stream: 0.045, river: 0.03 });
/** fall = ชันเกินนี้น้ำหลุดจากพื้นเป็นน้ำตก · loss = พลังงานที่เสียระหว่างตก · rows = แถวต่อหนึ่งน้ำตก · over = ผิวน้ำเลยขอบเข้าไปใต้ตลิ่ง (หน่วยเกม) · white = ตกกี่เมตรจึงขาว · rapid = ฟองสูงสุดของแก่ง · ease = แถวที่ค่อยแคบลงก่อนถึงน้ำตก */
export const FLOW = f({ fall: 1, loss: 0.15, rows: 9, cols: 5, over: f({ stream: 0.5, river: 0.8 }), drop: f({ stream: -0.05, river: 0.12 }), least: 0.0004, white: 3.5, rapid: 0.44, ease: 5 });
/**
 * น้ำล้นเขื่อน (พิกัดโมเดลเขื่อน จาก pp3 damModelMeta / damGeom) : head = น้ำหนาเหนือธรณีประตู · weir = สัมประสิทธิ์ฝาย · keep = ความเร็วที่เหลือหลังเสียดทานราง
 * angle = มุมงอนปลายราง · grain = ความหยาบคอนกรีต (จุดที่น้ำเริ่มขาว) · layers = แผ่นลำพุ่ง [คูณความเร็ว, บวกมุม]
 */
export const SPILL = f({
  bays: 3, pier: 2.4, half: 15, sill: -2.9, crest: 4, slope: 0.75, recess: 2.2, gate: -1.3, apronY: 4.9, apron: 5.5, lift: 0.25,
  head: 0.8, weir: 2.1, keep: 0.7, angle: 33, grain: 0.01, rows: 14, layers: f([f([1, 0]), f([0.93, -5])]), spread: 0.45, boil: 9,
});
export const WATER_LOOK = f({
  deep: '#173F45', bed: '#8C7F57', murk: '#4A6A5C', absorb: f([0.85, 0.34, 0.3]), foam: '#EEF3EF', hill: '#40583A', concrete: '#B9AF9C',
  sky: '#6FA3C7', env: 256, envLift: 1.2, basin: f([1.12, 1.25]), sharp: 420,
});
/** ละอองน้ำ : along = ส่วนที่พุ่งต่อไปตามทางน้ำ · per = เม็ดต่อเมตรของความกว้างจุดตก · touch = สัดส่วนบนจอสัมผัส · mist drop = [ขนาด, อายุ] (หน่วยเกม, วิ) */
export const SPRAY = f({ per: 5, most: 60, touch: 0.5, mist: f([2.1, 3.6]), drop: f([0.13, 1.1]), rise: 0.36, seed: 29, alpha: 0.46, along: 0.55 });
