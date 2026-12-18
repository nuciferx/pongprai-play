// config.js — ค่าคงที่ของที่ 1 สถานีริมห้วย : ของ น้ำหนัก ตารางระลอก จุดสำคัญ ข้อความ (ที่เดียว)
import { SPOT, WOODS } from '../home-plot/config.js';

export const SAVE = 'pongprai-ep1-v1';
export const LIMIT = 17;                      // แบกได้ไม่เกิน (กก.)
export const WALK = 1.75;

/** ของที่หยิบได้ · need = ต้องมีถึงจะจบที่นี้ · keep = วางไม่ได้ */
export const ITEM = Object.freeze({
  lunch: { name: 'กล่องข้าว', kg: 0.5, keep: true },
  radio: { name: 'อะไหล่วิทยุ', kg: 6, need: true },
  battery: { name: 'แบตเตอรี่สำรอง', kg: 5 },
  lamp: { name: 'ตะเกียงน้ำมัน', kg: 3 },
  rope: { name: 'เชือก', kg: 2 },
  aid: { name: 'ชุดปฐมพยาบาล', kg: 2 },
  wrench: { name: 'ประแจ', kg: 1.5 },
  plank: { name: 'ไม้กระดาน', kg: 4 },
  notebook: { name: 'สมุดตรวจน้ำ', kg: 0.3 },
});
const S = SPOT.station;
/** ของบนชั้นที่ร่วงออกมาหน้าประตูตอนแผ่นดินไหว + ไม้กระดานพิงข้างสถานี (วางตั้งแต่ต้น) */
export const SPILL = Object.freeze([
  ['radio', S.x - 0.2, S.z + 2.6], ['battery', S.x + 1.3, S.z + 2.4], ['lamp', S.x - 1.4, S.z + 2.9], ['rope', S.x + 0.6, S.z + 3.6],
  ['aid', S.x - 0.9, S.z + 3.9], ['wrench', S.x + 1.9, S.z + 3.3], ['notebook', S.x + 0.3, S.z + 2.2],
]);
export const PLANKS = Object.freeze([[S.x - S.w / 2 - 0.6, S.z - 0.4], [S.x - S.w / 2 - 0.6, S.z + 0.5]]);

/** จุดในที่ 1 (พิกัดเดียวกับป่าผืนแรก) */
export const EP = Object.freeze({
  start: { x: 5.2, z: -2.4, yaw: Math.PI },              // ทางแยกขึ้นสถานี
  hill: { x: -19.4, z: 1.3, r: 2.2 },                    // เนินฝั่งตะวันตก (ปลายทาง)
  hillRise: 2.4,                                         // เนินสูงกว่าพื้นเดิม (ม.)
  bridge: SPOT.bridge,
  fixedDeck: 0.78,                                       // สะพานที่ซ่อม สูงกว่าน้ำปกติ
  log: { x0: -7.6, x1: -0.4, z: 18, deck: 1.45, half: 0.36 },   // ขอนไม้ล้มทางใต้ (ทางอ้อม)
  lost: 19.4,                                            // ถูกพัดเลยเส้นนี้ = หลุดปลายน้ำ
  waterY: WOODS.waterY,
});

/** ระลอกน้ำ : at = วินาทีหลังแผ่นดินไหว · rise = เป้าเหนือระดับปกติ (ม.) · surge = น้ำก้อนใหญ่ที่ต้นน้ำ (ลบ.ม./วิ) */
export const FLOOD = Object.freeze({
  base: 1.5, kp: 20, qmax: 12, surgeFor: 3, drain: 25, roar: 7, leaves: 3,
  stages: [
    { at: 20, rise: 0.30, surge: 5 },
    { at: 110, rise: 0.65, surge: 12 },
    { at: 200, rise: 0.95, surge: 14 },
    { at: 290, rise: 1.25, surge: 16 },
  ],
  end: { rise: 1.75, surge: 20 },
});
/** ผลต่อตัวละคร (d = ลึก ม., v = เร็ว ม./วิ) */
export const WADE = Object.freeze({ knee: 0.15, waist: 0.45, deep: 0.8, swim: 1.0, stagger: 0.3, swept: 0.6, slow: [1, 0.7, 0.4, 0.3], push: { stagger: 0.35, swept: 0.85 }, bank: 0.45 });

/** เวลาในเกม : นาทีของวันตอนเริ่ม และนาทีต่อวินาทีจริง */
export const CLOCK = Object.freeze({ start: 870, perSec: 0.45 });

export const TEXT = Object.freeze({
  open: 'งานครึ่งวัน : เปลี่ยนชุดจ่ายไฟที่สถานีตรวจน้ำ แล้วกลับให้ทันก่อนมืด',
  goalWork: 'เปลี่ยนชุดจ่ายไฟที่สถานี',
  goalRadio: 'เก็บอะไหล่วิทยุ — ต้องติดต่อลูกให้ได้',
  goalHill: 'ข้ามห้วย ขึ้นเนินฝั่งตะวันตก',
  glass: 'แก้วน้ำบนโต๊ะสั่น…',
  quake: 'แผ่นดินไหว!',
  after: 'เสาอากาศหัก วิทยุส่งไม่ออก · ถนนขากลับฝั่งตะวันออกโดนดินถล่มปิด',
  spill: 'ของบนชั้นร่วงออกมาหน้าประตู · แบกได้ไม่เกิน 17 กก.',
  heavy: (w) => `หนักเกินไป แบกอยู่ ${w}/${LIMIT} กก. — วางของก่อน`,
  bridgeNeed: 'สะพานหักลงน้ำ ต้องใช้ไม้กระดาน 2 แผ่นกับเชือก · หรืออ้อมไปขอนไม้ล้มทางใต้',
  bridgeFixed: 'พาดไม้ผูกเชือกแน่นแล้ว ข้ามได้ — ถ้าน้ำยังไม่ท่วมพื้นสะพาน',
  notebook: 'สมุดตรวจน้ำ หน้าล่าสุด ลายมือคนละคนกับหน้าอื่น : "มีน้ำไหลเข้าร่องเก่าอีกแล้ว ตลิ่งเหนือฝายทรุด แจ้งไปแล้วสองครั้ง"',
  roar: 'เสียงครืนมาจากต้นน้ำ…',
  swept: 'น้ำพัด!',
  lostAt: 'น้ำพัดไปไกล… ตั้งหลักใหม่',
  end1: 'หันกลับไป หลังคาสถานีจมไปครึ่งหนึ่ง',
  end2: 'ถ้ามาช้ากว่านี้อีกนิด…',
});
