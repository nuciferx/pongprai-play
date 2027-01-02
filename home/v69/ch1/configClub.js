// configClub.js — ไม้ท่อน (กิ่งไม้พันผ้า) : ชื่อ ชิ้นบนตัว ที่ห้อยข้างเอวซ้าย และท่า · ตอนนี้ได้จากลิงก์ ?fight=1 เท่านั้น ยังไม่มีสูตรทำ
export const CLUB = 'club';
/** ชิ้นใน g.gearOff เมื่อถอดไว้ · ชื่อใน offer.tool = ไม้ท่อนอยู่ในมือตลอดท่า */
export const CLUB_GEAR = 'belt_club', CLUB_TOOL = 'tool_club';
/** ท่าในชุด hero_fight4.json : ยืนการ์ด หวดสองทางสลับกัน ยกไม้รับ */
export const CLUB_CLIP = Object.freeze({ stand: 'swordStand', cuts: Object.freeze(['swordRight', 'swordLeft']), guard: 'swordGuard' });
/** at turn = ตำแหน่งห่วงหนังในพื้นที่ตัวละครท่าพัก (หน่วยเกม เรเดียน) ก้นด้ามเฉียงไปหน้า ปลายเฉียงลงหลัง */
export const CLUB_VIEW = Object.freeze({
  held: 'club', edge: -Math.PI / 2,
  file: './models/club.glb', root: 'club', sheath: 'club_sheath', name: 'ไม้ท่อน', warn: 'โหลดไม้ท่อนไม่ได้ เล่นต่อโดยไม่เห็นไม้ท่อน',
  bone: 'Hips', at: Object.freeze([0.095, 0.47, 0.045]), turn: Object.freeze([Math.PI + 0.5, 0, 0.1]),
});
