// icons.js — ไอคอน SVG ลายเส้น (viewBox 24 · เส้น 1.6 · currentColor) · คีย์ = id ใน gameDb (ทรัพยากร อาชีพ นโยบาย ช่วงวัน)
// คีย์ 'food' ใช้ร่วมกันระหว่างทรัพยากรกับนโยบาย · สีกำหนดที่ CSS (color ของ .i-<คีย์>) · ไม่มีค่าสมดุลในไฟล์นี้
const SVG_NS = 'http://www.w3.org/2000/svg';
const FILL = 'fill="currentColor" fill-opacity=".28"';
const SUN = 'M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5';

export const ICONS = Object.freeze({
  // ---------- ทรัพยากรและน้ำ ----------
  tools: `<path ${FILL} d="M5 4h9l3 3-2 2H5z"/><path d="M9 9v12h3V9"/>`,
  clothes: `<path ${FILL} d="M8 4l-4 3-2 9 3.5 1L7 12l-1 9h12l-1-9 1.5 5 3.5-1-2-9-4-3z"/><path d="M7 5l5 5 5-5M12 10v11M7 18h10"/>`,
  water: `<path ${FILL} d="M12 2C10 6 5 10.5 5 14a7 7 0 0 0 14 0c0-3.5-5-8-7-12Z"/><path d="M8.5 14a3.5 3.5 0 0 0 3.5 3.5"/>`,
  wood: `<circle ${FILL} cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12h.01M12 3.5v2M20.5 12h-2"/>`,
  clay: `<path ${FILL} d="M3 19c0-5 4-10 9-10s9 5 9 10z"/><path d="M8 15c1.5-1 3-1 4 0s2.5 1 4 0M12 5V3"/>`,
  stone: `<path ${FILL} d="M4 18l2-8 5-5 7 3 2 10z"/><path d="M6 10l6 3 6-5M12 13v5"/>`,
  food: '<path d="M12 21V8M12 8c-3 0-4-2-4-4 3 0 4 2 4 4zM12 8c3 0 4-2 4-4-3 0-4 2-4 4zM12 14c-3 0-5-2-5-4.5 3 0 5 2 5 4.5zM12 14c3 0 5-2 5-4.5-3 0-5 2-5 4.5zM12 20c-2.5 0-4-1.5-4-3.5 2.5 0 4 1.5 4 3.5zM12 20c2.5 0 4-1.5 4-3.5-2.5 0-4 1.5-4 3.5z"/>',
  herb: `<path d="M12 21c0-6 1-10 6-14"/><path ${FILL} d="M18 7c-.5 6-4 8-9 7 0-5 3-8 9-7z"/><path d="M12 18c-3 .5-5-.5-6-2.5 3-.5 5 .5 6 2.5z"/>`,
  pottery: `<path d="M9 4h6M10 4v2C6.5 7 5 10 5 13.5S7 20 12 20s7-3 7-6.5S17.5 7 14 6V4"/><path d="M6 12h12"/>`,
  hide: `<path ${FILL} d="M5 5l4 1.5h6L19 5l2 5-3 2 1 5-4 1-1 3h-4l-1-3-4-1 1-5-3-2z"/>`,
  salt: `<path ${FILL} d="M12 3l7 3.5v8L12 18l-7-3.5v-8z"/><path d="M5 6.5l7 3.5 7-3.5M12 10v8M8 20.5h8"/>`,
  copper_ore: `<circle ${FILL} cx="8" cy="15.5" r="4"/><circle ${FILL} cx="16" cy="15.5" r="4"/><circle ${FILL} cx="12" cy="8.5" r="4"/><path d="M7 14.5h.01M15 14.5h.01M11 7.5h.01"/>`,
  tin_ore: `<path ${FILL} d="M12 3l8 7-8 11-8-11z"/><path d="M4 10h16M9 10l3 11 3-11M9 10l3-7 3 7"/>`,
  bronze: `<path ${FILL} d="M3 16l3-7h12l3 7z"/><path d="M3 16v3.5h18V16M9 12.5h6"/>`,
  spear_wood: '<path d="M4 20.5L18.5 6"/><path d="M18.5 6l1.5-3.5L21.5 4zM8 16.5l-2-.5M11 13.5l-2-.5"/>',
  spear_brz: `<path d="M3.5 20.5L14 10"/><path ${FILL} d="M14 10c-.5-4 2-7 7-7.5.5 5-2.5 7.5-7 7.5z"/><path d="M10.5 13.5l2.5 2.5M8 16l2 2"/>`,

  // ---------- อาชีพ (11) ----------
  carrier: '<path d="M4 10h16l-2 10H6z"/><path d="M8 10c0-4 1.8-6 4-6s4 2 4 6M9 14h6"/>',
  builder: `<path d="M13 11L4.5 19.5"/><path ${FILL} d="M11.2 4.4L19.6 12.8L16.8 15.6L8.4 7.2z"/>`,
  forager: `<path d="M15 9L5 19"/><path ${FILL} d="M11 8c1-3 4-5 9-4 1 5-1 8-4 9z"/>`,
  potter: '<path d="M4 8h16c0 5-3 8-8 8s-8-3-8-8z"/><path d="M12 16v3M8 21h8M8 11.5h8"/>',
  farmer: `<path d="M12 21v-9"/><path ${FILL} d="M12 12c0-4-3-6-7-6 0 4 3 6 7 6zM12 14c0-3 2-5 6-5 0 3-2 5-6 5z"/>`,
  herder: '<path d="M10 21V8.5a4.5 4.5 0 1 1 9 0V10"/><path d="M7 21h6"/>',
  healer: '<path d="M4 11h16c0 5-3 8-8 8s-8-3-8-8z"/><path d="M14 11l5.5-7M9 21h6"/>',
  scout: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  smith: `<path ${FILL} d="M3 7h18l-3 4h-5v4h3v3H8v-3h3v-4H8C5 11 4 9 3 7z"/>`,
  hauler: `<circle cx="12" cy="4.5" r="2"/><path d="M12 7v8M9.5 21L12 15l2.5 6"/><path d="M2.5 9.5L21.5 8"/><path d="M4.5 9.4V13M19.5 8.1v3.6"/><path ${FILL} d="M2 13h5a2.5 2.5 0 0 1-5 0zM17 11.7h5a2.5 2.5 0 0 1-5 0z"/>`,
  warrior: `<path ${FILL} d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/><path d="M12 7v10M8 11h8"/>`,

  // ---------- นโยบาย (5 · food ใช้ร่วมกับทรัพยากร) ----------
  balanced: '<path d="M12 4v16M8 20h8M4 7h16M4 7l-2.5 6h5zM20 7l-2.5 6h5z"/>',
  build: '<path d="M3 11l9-7 9 7M5 9.5V20h14V9.5M10 20v-5h4v5"/>',
  craft: `<path ${FILL} d="M4 20v-6a8 8 0 0 1 16 0v6z"/><path d="M9 20v-3.5a3 3 0 0 1 6 0V20M2 20h20"/>`,
  defense: '<path d="M5 21V8h3V5h2v3h4V5h2v3h3v13z"/><path d="M10 21v-5a2 2 0 0 1 4 0v5"/>',

  // ---------- อากาศ (ซ้อนบนนาฬิกา) และพงศาวดาร ----------
  rain: `<path ${FILL} d="M7 14.5a4 4 0 0 1-.4-8A5.5 5.5 0 0 1 17 7.5a3.5 3.5 0 0 1 .5 7z"/><path d="M8 17.5L7 20.5M12 17.5L11 20.5M16 17.5L15 20.5"/>`,
  snow: `<path ${FILL} d="M7 14.5a4 4 0 0 1-.4-8A5.5 5.5 0 0 1 17 7.5a3.5 3.5 0 0 1 .5 7z"/><path d="M8 18v.01M12 19.5v.01M16 18v.01M10 21v.01M14 21v.01"/>`,
  chronicle: `<path ${FILL} d="M6 4h12v16H6z"/><path d="M9 8h6M9 12h6M9 16h4M4 4v16M20 4v16"/>`,

  // ---------- ช่วงวัน (6 · gameDb มี wake morning midday afternoon evening night) ----------
  wake: '<path d="M2 18h20M7 18a5 5 0 0 1 10 0M12 6v3M4.5 10.5l2 2M19.5 10.5l-2 2"/>',
  morning: `<circle cx="12" cy="12" r="4"/><path d="${SUN}"/>`,
  midday: `<circle ${FILL} cx="12" cy="7" r="3"/><path d="M12 1.2v1.3M5.2 7h1.3M17.5 7h1.3M7.2 2.2l.9.9M16.8 2.2l-.9.9M7.2 11.8l.9-.9M16.8 11.8l-.9-.9"/><circle cx="12" cy="16.3" r="1.6"/><path d="M12 18v3M8 21.5h8"/>`,
  afternoon: '<circle cx="16" cy="8" r="3"/><path d="M16 2v1M21 8h1M20 4l.7-.7M3 21l6-8 4 5 3-3 5 6z"/>',
  evening: `<path ${FILL} d="M12 3c1 4 5 6 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-9z"/><path d="M5 21l14-3M5 18l14 3"/>`,
  night: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/><path d="M17 3v3M15.5 4.5h3"/>',
});

/** คีย์ที่มีไอคอนพิกเซล (assets/icons/px/r_<คีย์>.png · สร้างด้วย tools/art/icons.mjs) = ทรัพยากรทุกชนิด · คีย์ 'food' ของนโยบายใช้รูปเดียวกัน */
const PIXEL = Object.freeze(['wood', 'clay', 'stone', 'food', 'herb', 'pottery', 'hide', 'salt', 'copper_ore', 'tin_ore', 'bronze', 'charcoal', 'leather', 'clothes', 'spear_wood', 'spear_brz', 'citrus']);
const PX_DIR = new URL('./px/', import.meta.url);
/** ของจากซาก (ต้นแบบเมือง) : ใช้ไฟล์ใน assets/icons/items/ */
const ITEM_FILE = Object.freeze({ scrap: 'scrap', seed: 'mystery_seed', pump: 'water_pump', dryer: 'dryer' });
const ITEM_DIR = new URL('./items/', import.meta.url);
/** ที่อยู่ไอคอนพิกเซลของอาคาร (b_<id>.png) */
export const buildingIconUrl = (id) => new URL(`b_${id}.png`, PX_DIR).href;

function pixelIcon(key, size) {
  const img = document.createElement('img');
  img.src = (ITEM_FILE[key] ? new URL(`${ITEM_FILE[key]}.png`, ITEM_DIR) : new URL(`r_${key}.png`, PX_DIR)).href;
  img.className = `ico px i-${key}`;
  img.alt = '';
  if (size) { img.width = size; img.height = size; }
  return img;
}

/** icon(key, size?) → ไอคอนพิกเซล <img class="ico px"> ถ้าคีย์อยู่ใน PIXEL · นอกนั้น <svg class="ico i-<key>"> ลายเส้น (สีตาม CSS color) · key ที่ไม่มี = svg ว่าง */
export function icon(key, size) {
  if (PIXEL.includes(key) || ITEM_FILE[key]) return pixelIcon(key, size);
  const s = document.createElementNS(SVG_NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', `ico i-${key}`);
  s.setAttribute('aria-hidden', 'true');
  if (size) { s.setAttribute('width', size); s.setAttribute('height', size); }
  s.innerHTML = ICONS[key] || '';
  return s;
}
