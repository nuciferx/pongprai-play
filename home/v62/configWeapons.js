// configWeapons.js — อาวุธสามชนิดของทุ่งรอยเท้า (หอก ขวาน เคียว) : ระยะ มุม ท่า เสียง ข้อความ และท่าทางในมือ · import แค่ชื่อท่าไม้ท่อน
// เพิ่มอาวุธ = เพิ่มแถวใน WEAPONS + ใส่ id ใน WEAPON_IDS (โค้ดไม่ผูกกับชนิด)
// ระยะวัดจากศูนย์กลางตัวเราถึงศูนย์กลางตัวสัตว์ (หน่วยเกมบนระนาบ x,z) · arc = มุมรวมหน้าตัวเราที่โดนได้ (องศา)
import { CLUB_CLIP, CLUB_TOOL } from './ch1/configClub.js';

/** สามชนิดของเกมเดิม · หิน (stone) ใช้เฉพาะบทที่ 1 รายการที่ถือได้จริงอยู่ที่ ch1/huntRules.js */
export const WEAPON_IDS = Object.freeze(['spear', 'axe', 'sickle']);
export const WEAPON_DEFAULT = 'spear';

/**
 * label = ชื่อบนปุ่มเลือก · act = ป้ายปุ่มทำงาน · key = คีย์ลัด · range = ระยะโดน (หอก = ระยะแทง ไกลกว่านี้พุ่งเหมือนเดิม) · lead = เผื่อระยะตอนกดใส่ตัวที่กำลังพุ่งเข้ามา (ท่าใช้เวลาก่อนถึงจังหวะโดน) · arc = มุมโดน
 * clip = คลิปของตัวเรา (hero_act2/3.json) · sound = เสียงตอนถึงจังหวะ hit [id, ความดัง] · spearStays = หอกปักคาซาก (ที่เหลือหอกอยู่กับตัว) · power = แรงต่อครั้งต่อ hp ของสัตว์ (พุ่งหอกใช้ power ของหอก) · สัตว์ไม่มี hp = ล้มทันที · cuts = ท่าที่ออกสลับกัน · tool = ชื่อใน offer.tool ของชิ้นที่อยู่ในมือระหว่างท่า · thrown = พุ่ง/ปาได้ (range 0 = ปาอย่างเดียว)
 */
export const WEAPONS = Object.freeze({
  spear: Object.freeze({ id: 'spear', label: 'หอก', act: 'แทงหอก', range: 1.5, lead: 1.4, arc: 70, clip: 'thrust', sound: Object.freeze(['cut', 1]), spearStays: true, power: 1, thrown: true }),
  axe: Object.freeze({ id: 'axe', label: 'ขวาน', act: 'ฟันขวาน', range: 1.2, lead: 1.4, arc: 70, clip: 'chop', sound: Object.freeze(['log', 1]), spearStays: false, power: 1.5 }),
  sickle: Object.freeze({ id: 'sickle', label: 'เคียว', act: 'ตวัดเคียว', range: 1.15, lead: 1, arc: 120, clip: 'slash', sound: Object.freeze(['splash', 1.6]), spearStays: false, power: 0.5 }),
  club: Object.freeze({ id: 'club', label: 'ไม้ท่อน', act: 'หวดไม้', range: 1.25, lead: 1.2, arc: 110, clip: CLUB_CLIP.cuts[0], cuts: CLUB_CLIP.cuts, tool: CLUB_TOOL, sound: Object.freeze(['whoosh', 0.9]), spearStays: false, power: 1 }),   // บทที่ 1 (ch1/configClub.js)
  stone: Object.freeze({ id: 'stone', label: 'หิน', act: 'ปาหิน', range: 0, lead: 0, arc: 0, clip: null, sound: Object.freeze(['cut', 0.6]), spearStays: false, power: 1, thrown: true }),
});

/** กติกาตีระยะประชิด : slack = เผื่อระยะตอนถึงจังหวะ hit (สัตว์ขยับระหว่างท่า) · puff = จำนวนควันตอนโดน (พลาดไม่มี) · grip = ชื่อเครื่องมือที่ส่งให้ hero.act (ให้มือกำ ไม่ใช่ชื่อชิ้นใน skin.tools จึงไม่ซ้อนกับชิ้นของ hero) */
export const MELEE = Object.freeze({ slack: 0.15, puff: 12, grip: 'weapon' });

/** ท่าทางในมือ (ติดกับที่จับมือขวา hero.spearGrip) : metres = ด้านยาวเป็นเมตร (คูณ world) · rot = หมุนเป็นองศา xyz · pos = เลื่อนในกรอบที่จับ (เมตร) */
export const WEAPON_VIEW = Object.freeze({
  world: 0.46,
  axe: Object.freeze({ file: './treegen/tool_axe.glb', scale: 1.05, rot: Object.freeze([0, 0, 0]), pos: Object.freeze([0, 0, 0]) }),
  sickle: Object.freeze({ art: 'tool_sickle', metres: 0.52, rot: Object.freeze([0, 0, 0]), pos: Object.freeze([0, 0, 0]) }),
});

export const WEAPON_TEXT = Object.freeze({
  hello: 'หอกพุ่งจากไกล · ขวานกับเคียวต้องย่องในหญ้าสูงเข้าข้างหลัง',
  select: (label) => `ถือ${label}`,
  busy: 'รอท่าจบก่อนเปลี่ยนอาวุธ',
  tutorNear: (act) => `ใกล้พอแล้ว กด "${act}"`,
  tutorGetNear: (label) => `ย่องเข้าไปใกล้อีกนิด แล้ว${label}`,
});
