// configWound.js — บาดแผล : เสียชีวิตเท่าไร เลือดออกนานแค่ไหน พันแผล พักฟื้น และหน้าตาของเลือด · กติกาอยู่ใน woundRules.js · ภาพอยู่ใน woundView.js
import { tuned } from '../tune.js';

/** ลิงก์ทดสอบ ?fight=1 : เปิดระบบบาดแผล สัตว์ร้ายออกแม้ยังไม่มีบ้าน ใช้เซฟแยกจากเกมที่เล่นอยู่ */
export const FIGHT = Object.freeze({ param: 'fight', tag: 'fight', bag: Object.freeze({ cloth: 3, ammo_pistol: 16 }), tools: Object.freeze(['spear', 'knife', 'club', 'pistol']), kit: 3 });   // kit = รุ่นของชุดเริ่ม : เซฟทดสอบเก่าได้ของใหม่เติมหนึ่งครั้ง

export const WOUND = tuned('WOUND', {
  life: 100,
  /** ต่อการโดนหนึ่งครั้ง : life ชีวิตที่เสียทันที · level 0 ช้ำ ไม่มีเลือด 1 แผลตื้น 2 แผลลึก · immune วินาทีที่ไม่โดนซ้ำ (หมูป่าชนล้มจึงนานกว่า ให้ลุกทัน) */
  hit: { wolf: { life: 22, level: 1, immune: 1.5 }, boar: { life: 30, level: 2, immune: 3.2 }, club: { life: 18, level: 0, immune: 0.5 }, shove: { life: 0, level: 0, immune: 0.3 } },
  bleed: { secs: 15, rate: [0, 1, 2] },      // ไม่ทำอะไรเลือดหยุดเองใน secs วินาที · rate = ชีวิตที่เสียต่อวินาทีตามระดับแผล
  cap: { open: [100, 75, 55], bound: [100, 100, 80] },   // เพดานแรงตามระดับแผล : ยังเปิดอยู่ / พันแล้ว
  bind: { ms: 3000, cloth: 1 }, press: { ms: 5000 },     // พันด้วยผ้า · ไม่มีผ้า = กดแผลห้ามเลือด (แผลยังเปิด)
  weak: 35, limp: 0.5,                       // ชีวิตต่ำกว่า weak : วิ่งไม่ไหว เดินกะเผลกเร็วเหลือ limp
  night: { bound: 40, open: 20 },            // หลับยาวหนึ่งครั้งฟื้นชีวิตเท่าไร
});
export const WOUND_ACT = Object.freeze({ bind: 'woundBind', press: 'woundPress' });
/** รูปร่างของแผลที่ยอมรับจากเซฟ */
export const LEVELS = 2;

/** ท่า (hero_wound4.json) · ไม่มีไฟล์ = ท่าเดิมในเกมแทน */
export const WOUND_CLIP = Object.freeze({
  idle: 'woundIdle', walk: 'woundWalk', left: 'hitLeft', right: 'hitRight', down: 'beastDown', up: 'getUp', bind: 'bandage', bled: 'deathKnees', struck: 'deathBack',
});
export const WOUND_VIEW = Object.freeze({
  blood: '#3F0A0C', wet: '#4A0C0F', cloth: '#B9AE97', splash: 7, size: 0.5,
  drop: Object.freeze({ max: 90, every: Object.freeze([0, 0.55, 0.3]), r: 0.022, spread: 0.07, secs: 90 }),   // หยดบนพื้น : ทุกกี่วินาทีตามระดับแผล · อยู่ได้นานแค่ไหน
  pool: Object.freeze({ r: 0.26, secs: 5, bone: 'Spine1' }),                                                      // กองเลือดใต้ตัวตอนตาย
  /** คราบบนเสื้อผ้า : กระดูกที่เป็นศูนย์กลาง เลื่อนไปทางกระดูกลูก k ส่วน · r รัศมี (หน่วยเกม) */
  stain: Object.freeze([['LeftForeArm', 'LeftHand', 0.45, 0.062], ['LeftUpLeg', 'LeftLeg', 0.35, 0.085]].map(Object.freeze)),
  grow: 0.35, band: 0.036,
  flash: '120,12,12', edge: Object.freeze({ spread: 190, color: '30,4,4', max: 0.85 }),
  gasp: 1.7,                                 // ชีวิตต่ำ : หอบทุกกี่วินาที
  hold: 1.1,                                 // ท่าตายจบแล้วนิ่งอีกกี่วินาทีก่อนจอมืด
  dark: 1600,                                // จอมืดค้างกี่มิลลิวินาทีก่อนย้อนกลับ
});
export const WOUND_TEXT = Object.freeze({
  bind: 'พันแผล', press: 'กดแผลห้ามเลือด', stop: 'หยุดมือ แผลยังไม่เรียบร้อย',
  firstMouse: 'เลือดออก กด B พันแผล', firstTouch: 'เลือดออก กดวงล้อ เลือกท่าทาง แล้วพันแผล',
  bound: 'พันแผลแล้ว เลือดหยุด', pressed: 'เลือดหยุดแล้ว แต่แผลยังเปิด ต้องหาผ้ามาพัน', none: 'ไม่มีแผลให้พัน',
  weak: 'เจ็บจนวิ่งไม่ไหว', died: 'ไม่รอด…', back: 'ย้อนกลับมาก่อนออกไป ครั้งนี้ต้องระวังกว่าเดิม',
});
