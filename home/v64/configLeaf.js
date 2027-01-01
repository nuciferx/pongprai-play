// configLeaf.js — หน้าตาใบไม้ตัดทรงทึบ (low-poly แบบหญ้า) ต่อชนิดต้น · ใช้โดย leafSolid.js
const f = Object.freeze;
/**
 * base mid tip = สีโคน กลาง ปลาย · dark = ความสว่างของใบด้านในสุด · keep = สัดส่วนช่อเดิมที่เก็บ (ช่อด้านในหายก่อน)
 * broad (ใบกว้าง) : per ใบต่อช่อ · long ยาวเทียบช่อเดิม · wide กว้างเทียบยาว · lift เงยออกจากพุ่ม · soft ใต้พุ่มสว่างขึ้น (0–1) · droop ปลายตก · fold พับสันกลาง
 * bough (กิ่งสน) : pairs หนามต่อข้าง · spread กางเทียบกว้างเดิม · sag ข้างลู่ลง
 */
export const LEAVES = f({
  oak: f({ form: 'broad', base: '#33492A', mid: f(['#547A33', '#6A8B3A']), tip: f(['#93AE4B', '#B3BF59']), dark: 0.72, soft: 0.5, keep: 0.6, per: 3, long: 0.6, wide: 0.56, lift: 0.42, droop: 0.22, fold: 0.16 }),
  birch: f({ form: 'broad', base: '#3F5A2C', mid: f(['#6C8F3A', '#7F9C40']), tip: f(['#A9BE55', '#C6CA66']), dark: 0.76, soft: 0.5, keep: 0.7, per: 2, long: 0.85, wide: 0.5, lift: 0.3, droop: 0.4, fold: 0.14 }),
  ash: f({ form: 'broad', base: '#2F4B2E', mid: f(['#4D7638', '#5F8740']), tip: f(['#86A84C', '#A2BA58']), dark: 0.74, soft: 0.55, keep: 0.95, per: 4, long: 0.78, wide: 0.46, lift: 0.36, droop: 0.32, fold: 0.14 }),
  scrub: f({ form: 'broad', base: '#33492A', mid: f(['#557A34', '#688939']), tip: f(['#8CA84A', '#A9B858']), dark: 0.7, soft: 0.5, keep: 1, per: 7, long: 0.4, wide: 0.5, lift: 0.7, droop: 0.12, fold: 0.16 }),
  willow: f({ form: 'broad', base: '#46602E', mid: f(['#7A9A45', '#8CA84C']), tip: f(['#B8C968', '#CBD077']), dark: 0.8, soft: 0.6, keep: 0.75, per: 3, long: 0.8, wide: 0.24, lift: 0.1, droop: 0.75, fold: 0.1 }),
  maple: f({ form: 'broad', base: '#2F4B27', mid: f(['#4E7D31', '#5F8F36']), tip: f(['#86AD45', '#9DBA4C']), dark: 0.72, soft: 0.5, keep: 0.9, per: 3, long: 0.72, wide: 0.72, lift: 0.34, droop: 0.2, fold: 0.1 }),
  hazel: f({ form: 'broad', base: '#2E4426', mid: f(['#4C7130', '#5B8238']), tip: f(['#86A445', '#A3B650']), dark: 0.66, soft: 0.45, keep: 0.8, per: 3, long: 0.66, wide: 0.66, lift: 0.36, droop: 0.25, fold: 0.14 }),
  pine: f({ form: 'bough', base: '#1C3A2C', mid: f(['#2C5A3C', '#356544']), tip: f(['#5C8C55', '#6E9A5C']), dark: 0.62, keep: 0.8, pairs: 3, spread: 0.72, sag: 0.1 }),
});
