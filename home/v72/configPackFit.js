// configPackFit.js — เป้ทาบหลังและสายบ่าแนบตัว : ตัวเลขทั้งหมด (เมตร พื้นที่ตัวละครท่ายืนพัก หน้า = +z ซ้ายของตัวเรา = +x)

/** ชื่อโหนดใต้กระดูกหลังที่เป้และของข้างเป้เกาะ : พิกัดข้างใน = พื้นที่ตัวละครท่ายืนพัก */
export const PACK_SEAT = 'pack_seat';
/** ผิวแผ่นหลังของเป้ในโมเดล (BASE BACK TILT ใน tools/art/blender/hero_recon.py) */
export const PACK_BACK = Object.freeze({ base: 0.965, back: -0.158, tilt: 0.03 });
/** จุดบนหลังที่ใช้วัดแนว : rows สูง · cols ข้าง · sink = เป้กดผ้าลงได้ลึกสุด · lean = เอนได้มากสุด (สัดส่วน) · pivot = สูงของจุดที่สายดึงไว้ */
export const BACK_FIT = Object.freeze({ rows: [1.06, 1.12, 1.18, 1.24, 1.3, 1.36], cols: [-0.07, 0, 0.07], sink: 0.014, lean: 0.5, pivot: 1.36 });
/** กระดูกที่ผิวของมันไม่ใช่ลำตัว (สายไม่เกาะแขนและหัว) */
export const NOT_TORSO = /Arm|Hand|Head/;

/** แนวสาย : ribs = [มุมจากกลางหลัง องศา, สูง] ลอดใต้แขน · chest = [ข้าง, สูง] ขึ้นอก · over = องศาข้ามบ่าจากหน้าไปหลัง รอบแกน axis */
export const STRAP_PATH = Object.freeze({
  ribs: [[48, 1.02], [68, 1.04], [90, 1.07], [112, 1.105], [132, 1.145]], ribAxis: [0, -0.02],
  chest: [[0.140, 1.2], [0.138, 1.25], [0.136, 1.3], [0.134, 1.35]], chestOut: 0.12,
  over: [25, 50, 75, 100, 122], axis: [0.138, 1.35, -0.03],
  low: [0.12, 1, -0.177], high: [0.101, 1.4, -0.168],                    // ปลายสายที่เย็บกับเป้
  step: 0.035, reach: 0.6, probe: 0.12, tilt: 0.9, bend: 0.012, gap: 0.003, padFrom: 1.13, blend: 0.35,
});
/** ชั้นของสาย (กว้าง หนา ยกจากผิวเสื้อ) : web ช่วงล่าง · pad บุฟองน้ำ · line แถบเย็บบน pad · buckle หัวปรับ */
export const STRAP_SIZE = Object.freeze({ web: [0.022, 0.004, 0], pad: [0.056, 0.013, 0], line: [0.02, 0.003, 0.013], buckle: [0.034, 0.009, 0.004] });
export const STRAP_WEB = Object.freeze(['#26282A', '#484A4B']);
