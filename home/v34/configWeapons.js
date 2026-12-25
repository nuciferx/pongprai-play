// configWeapons.js — อาวุธสามชนิดของทุ่งรอยเท้า (หอก ขวาน เคียว) : ระยะ มุม ท่า เสียง ข้อความ และท่าทางในมือ · ไม่ import อะไร
// เพิ่มอาวุธ = เพิ่มแถวใน WEAPONS + ใส่ id ใน WEAPON_IDS (โค้ดไม่ผูกกับชนิด)
// ระยะวัดจากศูนย์กลางตัวเราถึงศูนย์กลางตัวสัตว์ (หน่วยเกมบนระนาบ x,z) · arc = มุมรวมหน้าตัวเราที่โดนได้ (องศา)

/** สามชนิดของเกมเดิม · หิน (stone) ใช้เฉพาะบทที่ 1 รายการที่ถือได้จริงอยู่ที่ ch1/huntRules.js */
export const WEAPON_IDS = Object.freeze(['spear', 'axe', 'sickle']);
export const WEAPON_DEFAULT = 'spear';

/**
 * label = ชื่อบนปุ่มเลือก · act = ป้ายปุ่มทำงาน · key = คีย์ลัด · range = ระยะโดน (หอก = ระยะแทง ไกลกว่านี้พุ่งเหมือนเดิม) · lead = เผื่อระยะตอนกดใส่ตัวที่กำลังพุ่งเข้ามา (ท่าใช้เวลาก่อนถึงจังหวะโดน) · arc = มุมโดน
 * clip = คลิปของตัวเรา (hero_act2/3.json) · sound = เสียงตอนถึงจังหวะ hit [id, ความดัง] · spearStays = หอกปักคาซาก (ที่เหลือหอกอยู่กับตัว) · power = แรงต่อครั้งต่อ hp ของสัตว์ (พุ่งหอกใช้ power ของหอก) · สัตว์ไม่มี hp = ล้มทันที · thrown = พุ่ง/ปาได้ (range 0 = ปาอย่างเดียว)
 */
export const WEAPONS = Object.freeze({
  spear: Object.freeze({ id: 'spear', label: 'หอก', act: 'แทงหอก', key: 'Digit1', range: 1.5, lead: 1.4, arc: 70, clip: 'thrust', sound: Object.freeze(['cut', 1]), spearStays: true, power: 1, thrown: true }),
  axe: Object.freeze({ id: 'axe', label: 'ขวาน', act: 'ฟันขวาน', key: 'Digit2', range: 1.2, lead: 1.4, arc: 70, clip: 'chop', sound: Object.freeze(['log', 1]), spearStays: false, power: 1.5 }),
  sickle: Object.freeze({ id: 'sickle', label: 'เคียว', act: 'ตวัดเคียว', key: 'Digit3', range: 1.15, lead: 1, arc: 120, clip: 'slash', sound: Object.freeze(['splash', 1.6]), spearStays: false, power: 0.5 }),
  stone: Object.freeze({ id: 'stone', label: 'หิน', act: 'ปาหิน', key: 'Digit4', range: 0, lead: 0, arc: 0, clip: null, sound: Object.freeze(['cut', 0.6]), spearStays: false, power: 1, thrown: true }),
});

/** กติกาตีระยะประชิด : slack = เผื่อระยะตอนถึงจังหวะ hit (สัตว์ขยับระหว่างท่า) · puff = จำนวนควันตอนโดน (พลาดไม่มี) · grip = ชื่อเครื่องมือที่ส่งให้ hero.act (ให้มือกำ ไม่ใช่ชื่อชิ้นใน skin.tools จึงไม่ซ้อนกับชิ้นของ hero) */
export const MELEE = Object.freeze({ slack: 0.15, puff: 12, grip: 'weapon' });

/** ปุ่มเลือกอาวุธบน HUD (DOM) : mount = id ของกล่องที่ต่อท้าย · css ใส่ครั้งเดียว */
export const WEAPON_HUD = Object.freeze({
  mount: 'acts', id: 'weapons',
  css: '#weapons{display:flex;gap:6px;justify-content:flex-end;pointer-events:auto}'
    + '#weapons button{position:relative;min-width:58px;min-height:48px;padding:0 10px;border-radius:14px;font-size:15px;font-weight:700;touch-action:none;'
    + 'color:var(--ink,#412e21);background:var(--paper,#fff3d3);border:2px solid var(--rim,#623f28);box-shadow:var(--lift,0 3px #623f28)}'
    + '#weapons button.on{background-color:var(--sun,#ffc455);box-shadow:inset 0 3px #a96532}'
    + '#weapons button.off{opacity:.5}'
    + '#weapons kbd{display:none;position:absolute;left:6px;top:1px;font:inherit;font-size:10px;font-weight:400;opacity:.7}'
    + '@media (hover:hover) and (pointer:fine){#weapons kbd{display:block}#weapons button{padding-top:9px}}',
});

/** ท่าทางในมือ (ติดกับที่จับมือขวา hero.spearGrip) : metres = ด้านยาวเป็นเมตร (คูณ world) · rot = หมุนเป็นองศา xyz · pos = เลื่อนในกรอบที่จับ (เมตร) */
export const WEAPON_VIEW = Object.freeze({
  world: 0.46,
  axe: Object.freeze({ file: './treegen/tool_axe.glb', scale: 1.25, rot: Object.freeze([0, 0, 0]), pos: Object.freeze([0, 0, 0]) }),
  sickle: Object.freeze({ art: 'tool_sickle', metres: 0.8, rot: Object.freeze([0, 0, 0]), pos: Object.freeze([0, 0, 0]) }),
});

export const WEAPON_TEXT = Object.freeze({
  hello: 'หอกพุ่งจากไกล · ขวานกับเคียวต้องย่องในหญ้าสูงเข้าข้างหลัง',
  select: (label) => `ถือ${label}`,
  busy: 'รอท่าจบก่อนเปลี่ยนอาวุธ',
  tutorNear: (act) => `ใกล้พอแล้ว กด "${act}"`,
  tutorGetNear: (label) => `ย่องเข้าไปใกล้อีกนิด แล้ว${label}`,
});
