// configKnife.js — มีดบนตัว : ไฟล์โมเดล ท่าเหน็บเข็มขัด และประกาย · โมเดลเป็นหน่วยเกมแล้ว (ปลายใบ +y คม +x ห่วงปลอก -z)
/** ชิ้นใน g.gearOff เมื่อผู้เล่นถอดไว้ */
export const KNIFE_GEAR = 'belt_knife';
/** ใส่ใน offer.tool = มีดออกจากเข็มขัดมาอยู่ในมือตลอดท่านั้น */
export const KNIFE_TOOL = 'tool_knife';
/** มีดเป็นของในมือช่องที่ 5 ในทุ่ง : ถือไว้ = เก็บก้อนหิน ไม่มีปุ่มปา · ไม่ใช่อาวุธ */
export const KNIFE_HAND = Object.freeze({ label: 'มีด' });
export const KNIFE_VIEW = Object.freeze({
  held: 'knife', edge: -Math.PI / 2,   // ค่าถือใน HELD · หมุนรอบด้ามให้คมหันลงตอนแขนห้อย
  file: './models/knife.glb', root: 'knife', sheath: 'knife_sheath', name: 'มีดที่เข็มขัด', warn: 'โหลดมีดไม่ได้ เล่นต่อโดยไม่เห็นมีด',
  bone: 'Hips', at: Object.freeze([-0.05, 0.425, -0.071]), turn: Object.freeze([Math.PI, 0, -1.05]),   // ตำแหน่งในพื้นที่ตัวละครท่ายืนพัก : เหน็บเฉียงหลังเอวใต้เป้ (ข้างเอวโดนแขนกับกระเป๋าเข็มขัดบัง)
  spark: '#FFD98A', sparks: 14, sparkY: 0.45,
});
