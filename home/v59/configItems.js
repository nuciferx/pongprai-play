// configItems.js — ของเก็บบนพื้นที่ปั้นเป็นโมเดล : ไฟล์ แบบของแต่ละชนิด การไหวตามลม และท่าตอนถูกเก็บ · ภาพอยู่ใน itemLayer.js
const names = (id, n = 3) => Object.freeze(Array.from({ length: n }, (_, i) => `${id}_${'abc'[i]}`));
export const ITEM_FILES = Object.freeze(['./ch1/models/field_plants.glb', './ch1/models/field_props.glb', './gatekit/gate_items.glb', './marketkit/market_items.glb']);
/** โมเดลปั้นเป็นเมตร */
export const ITEM_SCALE = 0.46;
/** nodes = แบบที่สลับกันใช้ · size = ขยายจากขนาดจริงให้มองเห็นในทุ่ง · tint = คูณสีให้พ้นหญ้า · soft = ไหวตามลมและเอนตอนเดินเฉียด (0 = แข็ง) · pull = แรงโยกตอนกำลังเก็บ (เรเดียน) · crumbs = สีเศษที่ร่วงตอนหลุดมือ · clear = เว้นหญ้ารอบของ (หน่วยเกม) */
export const ITEM_LOOK = Object.freeze({
  mushroom: Object.freeze({ nodes: names('mushroom'), size: 1.8, tint: 1.25, soft: 0, pull: 0.22, crumbs: '#6B4A32', clear: 0.3 }),
  herb: Object.freeze({ nodes: names('herb'), size: 1.6, tint: 1.2, soft: 0.16, pull: 0.3, crumbs: '#6E8F45', clear: 0.3 }),
  straw: Object.freeze({ nodes: names('straw'), size: 1.35, tint: 1.6, soft: 0.2, pull: 0.42, crumbs: '#D8BC74', clear: 0.3 }),
  scrap: Object.freeze({ nodes: names('scrap'), size: 1.5, tint: 1, soft: 0, pull: 0.08, crumbs: '#8A4A2C', clear: 0.36 }),
  stick: Object.freeze({ nodes: names('firewood'), size: 1.3, tint: 1.25, soft: 0, pull: 0.08, crumbs: '#6B4A32', clear: 0.42 }),
  planks: Object.freeze({ nodes: names('planks'), size: 1.15, tint: 1.1, soft: 0, pull: 0.08, crumbs: '#8A6B45', clear: 0.45 }),
  tray: Object.freeze({ nodes: Object.freeze(['tray_a', 'tray_b']), size: 1.2, tint: 1.1, soft: 0, pull: 0.1, crumbs: '#5A4030', clear: 0.35 }),
  crate: Object.freeze({ nodes: names('crate', 2), size: 1.35, tint: 1.05, soft: 0, pull: 0.08, crumbs: '#8A6B45', clear: 0.45 }),
  sack: Object.freeze({ nodes: names('sack', 2), size: 1.3, tint: 1.05, soft: 0, pull: 0.08, crumbs: '#A8936A', clear: 0.4 }),
  basket: Object.freeze({ nodes: names('basket', 2), size: 1.4, tint: 1.05, soft: 0, pull: 0.08, crumbs: '#8F7747', clear: 0.4 }),
  twigs: Object.freeze({ nodes: names('twigs'), size: 1.35, tint: 1.15, soft: 0, pull: 0.08, crumbs: '#6B4A32', clear: 0.3 }),
});
export const RESIN_NODES = names('resin', 2);
/** ลม : hz ความเร็ว · brush = ตัวเราเดินเฉียด (รัศมี แรง) */
export const ITEM_WIND = Object.freeze({ hz: 1.7, brush: Object.freeze({ r: 0.75, k: 0.5 }) });
/** ของลอยเข้าเป้หลังหลุดมือ : sec วินาที · up โค้งสูง · bag สูงจากพื้น · small = เหลือขนาดเท่านี้ตอนถึงตัว · hz = จังหวะโยกตอนเก็บ · near = ไกลกว่านี้หายเลยไม่ลอย */
export const ITEM_TAKE = Object.freeze({ sec: 0.55, up: 0.22, bag: 0.5, small: 0.3, hz: 7, near: 2.5, crumbs: 7, crumb: 0.28 });
