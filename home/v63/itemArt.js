// itemArt.js — รูปไอเทมที่ถ่ายจากโมเดลปั้น : ที่อยู่รูปของของแต่ละอย่าง ที่เดียวในเกม · ไม่รู้จัก DOM
// sq = รูปจัตุรัสของเมนู วงล้อ และกองของ · grid = รูปเต็มช่องของตารางในเป้ (สัดส่วนตาม PACK_SHAPE)
// รูปอยู่ใน ui/item/ คู่กับโค้ด (บนเว็บอยู่ในโฟลเดอร์รุ่น) · สร้างด้วย tools/art/items/
const ROOT = new URL('./ui/item/', import.meta.url).href;
/** ของพิเศษเขียนเป็น ชนิด:ชื่อ (wear:jacket · tool:sleepbag) ใช้รูปตามชื่อ */
export const artName = (key) => key.slice(key.indexOf(':') + 1);
export const itemArt = (key) => `${ROOT}sq/${artName(key)}.png`;
export const gridArt = (key) => `${ROOT}grid/${artName(key)}.png`;
