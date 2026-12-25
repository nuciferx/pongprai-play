// configRing.js — วงเวลาของงานยาว : งานแบบไหนขึ้นวง ตำแหน่งบนจอ และข้อความ · กติกาอยู่ใน ringRules.js
/** ท่านานตั้งแต่เท่านี้ (ms) ขึ้นวงเอง · สั้นกว่านี้ใส่ ring: true ใน offer · ไม่อยากให้ขึ้น ring: false */
export const RING_FROM = 3000;
/** ปกติอยู่เหนือหัว : up = จุดยึดเหนือเท้าตัวเรา (หน่วยเกม) gap = ห่างหัว (px) · ตัวเราอยู่สูงกว่าสัดส่วน high ของจอ (ใกล้แถบคำพูด) = ย้ายไปข้างขวา side (px) · edge = ห่างขอบจออย่างน้อย (px) · round = ปัดเวลาทีละกี่นาที */
export const RING_VIEW = Object.freeze({ id: 'work-ring', up: 0.62, gap: 14, high: 0.55, side: 78, edge: 12, round: 5 });
export const RING_TEXT = Object.freeze({ until: (time) => `ถึงราว ${time}` });
