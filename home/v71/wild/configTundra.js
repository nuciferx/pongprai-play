// configTundra.js — พื้นทุนดราของแผนที่สุ่ม : ดินพีตเข้ม มอส ไม้พุ่มเตี้ยสีสนิม ไลเคนเทา รอยแตกหลายเหลี่ยมจากดินที่แข็งแล้วละลาย แทรกหย่อมหญ้าแห้ง · ระยะเป็นหน่วยเกม
const f = Object.freeze;
export const TUNDRA = f({
  ink: f({ peat: '#3B3027', moss: '#5C5638', rust: '#684834', lichen: '#9A978A', hay: '#8F7C56', stone: '#85807A', crack: '#241D18' }),
  /** ก้อนรอยแตก : cell = กว้างก้อน · wide = กว้างร่อง · deep = ความเข้ม */
  crack: f({ cell: 2.9, wide: 0.075, deep: 0.7 }),
  /** หย่อมหญ้าแห้ง : wave = [ความถี่หย่อมใหญ่, หย่อมเล็ก] · from = [เริ่มมีหญ้า, หญ้าเต็ม] · stray = โอกาสมีกอเดี่ยวนอกหย่อม */
  hay: f({ wave: f([0.3, 0.95]), from: f([0.42, 0.6]), stray: 0.1 }),
});
/** ทรายทับน้อยลงและไม่มีลายคลื่นทราย (ทับ cover ของ DESERT) */
export const TUNDRA_COVER = f({ soil: '#463A2F', soilK: 0.8, fall: 0.2, frost: 0.1, ripple: 0, low: '#4A3F2E', high: '#B09C72' });
